import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  applyFeedbackStatus,
  averageRatings,
  commentsError,
  feedbackEmptyCopy,
  feedbackErrorMessage,
  feedbackListQuery,
  feedbackSenderLine,
  feedbackUpdateErrorMessage,
  formatAverage,
  formatFeedbackWhen,
  moveFeedback,
  ratingError,
  reviewToggleStatus,
  unarchiveStatus,
  validateFeedback,
} from "./feedback.js";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

function valid(overrides = {}) {
  return {
    overall_rating: 5,
    likely_to_use: 4,
    likely_to_share: 3,
    comments: "More room for batch notes",
    ...overrides,
  };
}

describe("validateFeedback", () => {
  it("requires three ratings and leaves company, user, and date off the body", () => {
    const missing = validateFeedback({ comments: "hello" });
    assert.equal(missing.ok, false);
    assert.equal(missing.errors.overall_rating, "Choose a rating.");
    assert.equal(missing.errors.likely_to_use, "Choose a rating.");
    assert.equal(missing.errors.likely_to_share, "Choose a rating.");
    assert.equal(missing.body, null);

    const result = validateFeedback({
      ...valid(),
      comments: "  More room for batch notes  ",
      company_name: "Soap Co",
      user_name: "Ada",
      user_email: "ada@soap.test",
      client_id: 4,
      user_id: 9,
      created_at: "2026-12-08T00:00:00.000Z",
    });
    assert.equal(result.ok, true);
    assert.deepEqual(result.body, {
      overall_rating: 5,
      likely_to_use: 4,
      likely_to_share: 3,
      comments: "More room for batch notes",
    });
    assert.equal(Object.hasOwn(result.body, "company_name"), false);
    assert.equal(Object.hasOwn(result.body, "user_name"), false);
    assert.equal(Object.hasOwn(result.body, "user_email"), false);
    assert.equal(Object.hasOwn(result.body, "created_at"), false);
  });

  it("omits a blank note and rejects ratings outside 1 to 5", () => {
    const blank = validateFeedback(valid({ comments: "   " }));
    assert.equal(blank.ok, true);
    assert.equal(Object.hasOwn(blank.body, "comments"), false);

    for (const value of [0, 6, 1.5, "5", true, -1]) {
      assert.equal(ratingError(value), "Choose a number from 1 to 5.");
      const result = validateFeedback(valid({ overall_rating: value }));
      assert.equal(result.ok, false);
      assert.equal(result.body, null);
    }
    assert.equal(ratingError(1), null);
    assert.equal(ratingError(5), null);
  });

  it("rejects a note longer than 5000 characters", () => {
    const over = "a".repeat(5001);
    assert.match(commentsError(over), /5,000 characters/);
    const result = validateFeedback(valid({ comments: over }));
    assert.equal(result.ok, false);
    assert.match(result.errors.comments, /5,000 characters/);
    assert.equal(validateFeedback(valid({ comments: "a".repeat(5000) })).ok, true);
    assert.equal(commentsError(null), null);
    assert.equal(commentsError(""), null);
  });
});

describe("feedback copy and query", () => {
  it("names the signed-in person and shop, and maps server errors", () => {
    assert.equal(
      feedbackSenderLine({ name: "Ada Lovelace", company: "Soap Co" }),
      "Sending as Ada Lovelace at Soap Co"
    );
    assert.equal(feedbackSenderLine({}), "Sending as you at your shop");
    assert.match(feedbackErrorMessage({ status: 429 }), /wait a little while/);
    assert.equal(feedbackErrorMessage({ status: 400, message: "Rating is required" }), "Rating is required");
    assert.equal(feedbackUpdateErrorMessage({ status: 404 }), "That note is no longer here.");
    assert.match(feedbackEmptyCopy("new"), /No new feedback/);
    assert.match(feedbackEmptyCopy("archived"), /Nothing is archived/);
  });

  it("builds the admin status query and leaves the default unfiltered", () => {
    assert.equal(feedbackListQuery("new"), "status=new");
    assert.equal(feedbackListQuery("reviewed"), "status=reviewed");
    assert.equal(feedbackListQuery("archived"), "status=archived");
    assert.equal(feedbackListQuery("all"), "status=all");
    assert.equal(feedbackListQuery(""), "");
    assert.equal(feedbackListQuery(undefined), "");
    assert.equal(feedbackListQuery("published"), "");
  });

  it("formats the admin date in America/Denver", () => {
    assert.equal(formatFeedbackWhen(""), "—");
    assert.equal(formatFeedbackWhen("not-a-date"), "—");
    assert.equal(formatFeedbackWhen("2026-12-08T19:45:00.000Z"), "Dec 8, 2026, 12:45 PM");
  });
});

describe("admin feedback actions", () => {
  const now = "2026-12-08T19:45:00.000Z";

  function row(overrides) {
    return {
      id: 7,
      company_name: "Soap Co",
      user_name: "Ada",
      user_email: "ada@soap.test",
      overall_rating: 5,
      likely_to_use: 4,
      likely_to_share: 2,
      comments: "Batch notes",
      status: "new",
      reviewed_at: null,
      archived_at: null,
      created_at: "2026-12-08T18:00:00.000Z",
      ...overrides,
    };
  }

  it("marks a new note reviewed and toggles it back to new", () => {
    assert.equal(reviewToggleStatus(row()), "reviewed");
    const reviewed = moveFeedback(
      { feedback: [row()], counts: { new: 2, reviewed: 1, archived: 0 }, filter: "new" },
      7,
      "reviewed",
      now
    );
    assert.equal(reviewed.changed, true);
    assert.equal(reviewed.feedback.length, 0);
    assert.deepEqual(reviewed.counts, { new: 1, reviewed: 2, archived: 0 });

    const back = moveFeedback(
      {
        feedback: [applyFeedbackStatus(row(), "reviewed", now)],
        counts: reviewed.counts,
        filter: "reviewed",
      },
      7,
      reviewToggleStatus({ status: "reviewed" }),
      now
    );
    assert.equal(back.feedback.length, 0);
    assert.deepEqual(back.counts, { new: 2, reviewed: 1, archived: 0 });
    const cleared = applyFeedbackStatus(applyFeedbackStatus(row(), "reviewed", now), "new", now);
    assert.equal(cleared.status, "new");
    assert.equal(cleared.reviewed_at, null);
    assert.equal(cleared.archived_at, null);
  });

  it("archives, keeps the reviewed time, and unarchives to the earlier status", () => {
    const reviewed = applyFeedbackStatus(row(), "reviewed", now);
    const archived = moveFeedback(
      { feedback: [reviewed, row({ id: 8 })], counts: { new: 1, reviewed: 1, archived: 0 }, filter: "reviewed" },
      7,
      "archived",
      now
    );
    assert.equal(archived.feedback.length, 1);
    assert.equal(archived.feedback[0].id, 8);
    assert.deepEqual(archived.counts, { new: 1, reviewed: 0, archived: 1 });

    const stored = applyFeedbackStatus(reviewed, "archived", now);
    assert.equal(stored.reviewed_at, now);
    assert.equal(stored.archived_at, now);
    assert.equal(unarchiveStatus(stored), "reviewed");
    const restored = applyFeedbackStatus(stored, unarchiveStatus(stored), now);
    assert.equal(restored.status, "reviewed");
    assert.equal(restored.reviewed_at, now);
    assert.equal(restored.archived_at, null);

    const freshArchive = applyFeedbackStatus(row(), "archived", now);
    assert.equal(freshArchive.reviewed_at, null);
    assert.equal(unarchiveStatus(freshArchive), "new");
    const reopened = applyFeedbackStatus(freshArchive, "new", now);
    assert.equal(reopened.archived_at, null);
  });

  it("does not change the list for a missing id, the same status, or a bad status", () => {
    const state = { feedback: [row()], counts: { new: 1, reviewed: 0, archived: 0 }, filter: "new" };
    assert.equal(moveFeedback(state, 99, "reviewed", now).changed, false);
    assert.equal(moveFeedback(state, 7, "new", now).changed, false);
    assert.equal(moveFeedback(state, 7, "published", now).changed, false);
    assert.equal(state.feedback[0].status, "new");
    assert.throws(() => applyFeedbackStatus(row(), "published", now), /Unknown feedback status/);
  });

  it("averages the ratings on the current list", () => {
    assert.equal(averageRatings([]), null);
    const summary = averageRatings([
      row({ overall_rating: 5, likely_to_use: 4, likely_to_share: 3 }),
      row({ id: 8, overall_rating: 4, likely_to_use: 4, likely_to_share: 5 }),
    ]);
    assert.equal(summary.overall_rating, 4.5);
    assert.equal(summary.likely_to_use, 4);
    assert.equal(summary.likely_to_share, 4);
    assert.equal(formatAverage(4.5), "4.5");
    assert.equal(formatAverage(null), "—");
  });
});

describe("feedback entry points", () => {
  it("keeps a quiet link beside What's new and does not promote it on Home or in the menu", () => {
    const nav = read("components/Navbar.jsx");
    const navChangelog = nav.indexOf("<ChangelogLink");
    const navFeedback = nav.indexOf('href="/feedback"');
    assert.ok(navChangelog > 0 && navFeedback > navChangelog);
    assert.match(nav, />\s*Feedback\s*</);
    assert.doesNotMatch(nav, /Give feedback/);
    assert.doesNotMatch(nav, /bg-nv-violet[^"]*"\s*>\s*Feedback/);

    const home = read("app/home/page.jsx");
    assert.doesNotMatch(home, /href="\/feedback"/);
    assert.doesNotMatch(home, /data-home-card="feedback"/);
    assert.doesNotMatch(home, /Give feedback/);

    const footer = read("components/SiteFooter.jsx");
    const footerChangelog = footer.indexOf("<ChangelogLink");
    const footerFeedback = footer.indexOf('href="/feedback"');
    assert.ok(footerChangelog > 0 && footerFeedback > footerChangelog);
    assert.match(footer, />\s*Feedback\s*</);

    const landing = read("app/page.jsx");
    const landingChangelog = landing.indexOf("<ChangelogLink");
    const landingFeedback = landing.indexOf('href="/feedback"');
    assert.ok(landingChangelog > 0 && landingFeedback > landingChangelog);
    assert.match(landing, />\s*Feedback\s*</);

    assert.match(read("components/AppShell.jsx"), /"\/feedback"/);
    const admin = read("components/AdminFrame.jsx");
    assert.match(admin, /href: "\/admin\/feedback"/);
    assert.match(admin, /label: "Feedback"/);
    assert.match(read("app/admin/feedback/page.jsx"), /AdminFrame/);
    assert.match(read("app/admin/feedback/page.jsx"), /AdminFeedbackPanel/);
  });
});
