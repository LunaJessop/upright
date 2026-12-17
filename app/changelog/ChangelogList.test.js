import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ChangelogList from "./ChangelogList.jsx";

test("what's new uses a green version heading and plain update text", () => {
  const html = renderToStaticMarkup(createElement(ChangelogList));

  assert.match(
    html,
    /<h1[^>]*bg-nv-green-dark[^>]*>v0\.5 · November 8, 2026<\/h1>/
  );
  assert.match(html, /<h2[^>]*>A shop can start without a spreadsheet<\/h2>/);
  assert.match(
    html,
    /<p[^>]*>Pick what you make and start with phases and materials\. It takes a few minutes, and there is no spreadsheet\.<\/p>/
  );
  assert.match(html, /<p[^>]*>Security and reliability improvements\.<\/p>/);
  assert.match(
    html,
    /<h1[^>]*bg-nv-green-dark[^>]*>v0\.6 · November 8, 2026<\/h1>/
  );
  assert.match(html, /<h2[^>]*>A photo on every item<\/h2>/);
  assert.match(
    html,
    /<h1[^>]*bg-nv-green-dark[^>]*>v0\.7 · November 27, 2026<\/h1>/
  );
  assert.match(html, /<h2[^>]*>Photos, stock, and the steps you repeat<\/h2>/);
  assert.match(html, /use Transaction to record stock going out or coming in/);
  assert.match(
    html,
    /<h1[^>]*bg-nv-green-dark[^>]*>v0\.8 · Upcoming<\/h1>/
  );
  assert.match(html, /<h2[^>]*>Tell us how Upright is working<\/h2>/);
  assert.match(html, /Give feedback from the link next to What(?:'|&#x27;)s new/);
  assert.match(html, /<h2[^>]*>A walk-through for a new shop<\/h2>/);
  assert.match(html, /one first step at a time/);
  assert.doesNotMatch(html, /shadow-brutal|bg-nv-paper|bg-nv-purple-dark/);
});
