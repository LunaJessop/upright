import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FeedbackForm, { FeedbackThanks } from "./FeedbackForm.jsx";
import { COMMENTS_MAX } from "../lib/feedback.js";

const empty = {
  overall_rating: null,
  likely_to_use: null,
  likely_to_share: null,
  comments: "",
};

function markup(props) {
  return renderToStaticMarkup(
    createElement(FeedbackForm, {
      senderLine: "Sending as Ada Lovelace at Soap Co",
      values: empty,
      onChange() {},
      onSubmit() {},
      ...props,
    })
  );
}

function submitButton(html) {
  const match = html.match(/<button[^>]*>Send feedback<\/button>/);
  assert.ok(match, "submit button");
  return match[0];
}

function controlDisabled(tag) {
  return /[\s]disabled(?:=""|(?=[\s>]))/.test(tag);
}

test("the form waits for three ratings and shows who is sending it", () => {
  const html = markup({ canSubmit: false });
  assert.match(html, /Sending as Ada Lovelace at Soap Co/);
  assert.match(html, /The date is recorded automatically/);
  assert.match(html, /Overall, how would you rate Upright\?/);
  assert.match(html, /How likely are you to keep using Upright\?/);
  assert.match(html, /How likely are you to recommend Upright to other handmakers\?/);
  assert.match(html, /Needs work/);
  assert.match(html, /Excellent/);
  assert.match(html, /Not likely/);
  assert.match(html, /Very likely/);
  assert.match(html, /Anything else\? Thoughts, ideas, or features you&#x27;d like/);
  assert.match(html, /0 \/ 5,000/);
  assert.match(html, /Choose a rating for each question to send/);
  assert.match(html, /min-h-12/);
  assert.equal(controlDisabled(submitButton(html)), true);
  assert.equal(html.includes("company_name"), false);
  assert.equal(html.includes('type="email"'), false);
});

test("a complete form can be sent, and a long note is shown as an error", () => {
  const ready = markup({
    canSubmit: true,
    values: { ...empty, overall_rating: 5, likely_to_use: 4, likely_to_share: 2, comments: "Hello" },
  });
  assert.equal(controlDisabled(submitButton(ready)), false);
  assert.match(ready, /aria-pressed="true" aria-label="5 out of 5"[^>]*>★/);
  assert.match(ready, /aria-pressed="true" aria-label="4 out of 5"/);
  assert.doesNotMatch(ready, /Choose a rating for each question/);

  const over = "a".repeat(COMMENTS_MAX + 1);
  const blocked = markup({
    canSubmit: false,
    values: { ...empty, overall_rating: 5, likely_to_use: 4, likely_to_share: 2, comments: over },
    errors: { comments: "Keep the note to 5,000 characters or fewer." },
  });
  assert.match(blocked, /5,001 \/ 5,000/);
  assert.match(blocked, /Keep the note to 5,000 characters or fewer/);
  assert.equal(controlDisabled(submitButton(blocked)), true);
});

test("server errors and the thank-you state stay on the page", () => {
  const html = markup({
    canSubmit: true,
    values: { ...empty, overall_rating: 3, likely_to_use: 3, likely_to_share: 3 },
    formError: "You've sent a few notes recently. Please wait a little while and try again.",
  });
  assert.match(html, /wait a little while/);

  const thanks = renderToStaticMarkup(createElement(FeedbackThanks, { onAnother() {} }));
  assert.match(thanks, /Thank you/);
  assert.match(thanks, /We got your note/);
  assert.match(thanks, /Send another/);
  assert.doesNotMatch(thanks, /Send feedback/);
});

test("an out-of-range rating is shown on that question", () => {
  const html = markup({
    canSubmit: false,
    values: { ...empty, overall_rating: 9, likely_to_use: 1, likely_to_share: 1 },
    errors: { overall_rating: "Choose a number from 1 to 5." },
  });
  assert.match(html, /Choose a number from 1 to 5/);
  assert.equal(controlDisabled(submitButton(html)), true);
});
