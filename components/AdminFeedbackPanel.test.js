import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AdminFeedbackList from "./AdminFeedbackList.jsx";

const counts = { new: 2, reviewed: 1, archived: 3 };

function row(overrides = {}) {
  return {
    id: 7,
    company_name: "Soap Co",
    user_name: "Ada Lovelace",
    user_email: "ada@soap.test",
    overall_rating: 5,
    likely_to_use: 4,
    likely_to_share: 2,
    comments: "Please keep batch notes on the card.",
    status: "new",
    reviewed_at: null,
    archived_at: null,
    created_at: "2026-12-08T19:45:00.000Z",
    ...overrides,
  };
}

function markup(props) {
  return renderToStaticMarkup(
    createElement(AdminFeedbackList, {
      rows: [row()],
      counts,
      status: "new",
      onFilter() {},
      onToggleReviewed() {},
      onArchive() {},
      onUnarchive() {},
      ...props,
    })
  );
}

test("a new note shows the shop, the person, Denver time, ratings, and review actions", () => {
  const html = markup();
  assert.match(html, /New \(2\)/);
  assert.match(html, /Reviewed \(1\)/);
  assert.match(html, /Archived \(3\)/);
  assert.match(html, /aria-pressed="true"[^>]*>New \(2\)/);
  assert.match(html, /Soap Co/);
  assert.match(html, /Ada Lovelace/);
  assert.match(html, /ada@soap\.test/);
  assert.match(html, /Dec 8, 2026, 12:45 PM/);
  assert.match(html, /Overall/);
  assert.match(html, /5 of 5/);
  assert.match(html, /Keep using/);
  assert.match(html, /4 of 5/);
  assert.match(html, /Recommend/);
  assert.match(html, /2 of 5/);
  assert.match(html, /Please keep batch notes on the card/);
  assert.match(html, /Averages on this list: Overall 5\.0 · Keep using 4\.0 · Recommend 2\.0/);
  assert.match(html, /Mark reviewed/);
  assert.match(html, />Archive</);
  assert.equal(html.includes(">Unarchive<"), false);
  assert.equal(html.includes('checked=""'), false);
});

test("reviewed notes are checked, and archived notes can be restored", () => {
  const reviewed = markup({
    status: "reviewed",
    rows: [row({ status: "reviewed", reviewed_at: "2026-12-08T19:00:00.000Z" })],
  });
  const checkbox = reviewed.match(/<input[^>]*>/);
  assert.ok(checkbox);
  assert.match(checkbox[0], /type="checkbox"/);
  assert.match(checkbox[0], /checked=""/);
  assert.match(reviewed, />Archive</);
  assert.equal(reviewed.includes(">Unarchive<"), false);

  const archived = markup({
    status: "archived",
    rows: [
      row({
        status: "archived",
        comments: null,
        reviewed_at: "2026-12-08T19:00:00.000Z",
        archived_at: "2026-12-08T20:00:00.000Z",
      }),
    ],
  });
  assert.match(archived, />Unarchive</);
  assert.equal(archived.includes("Mark reviewed"), false);
  assert.equal(archived.includes(">Archive<"), false);
  assert.match(archived, /No extra note/);
});

test("an empty filter and an action error stay in the list", () => {
  const empty = markup({ rows: [], counts: { new: 0, reviewed: 0, archived: 0 } });
  assert.match(empty, /No new feedback/);
  assert.doesNotMatch(empty, /Averages on this list/);

  const failed = markup({ actionError: "That note is no longer here." });
  assert.match(failed, /That note is no longer here/);
});
