import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import DeletedItemName from "./DeletedItemName.jsx";

test("a live item name stays plain text without a deleted tag", () => {
  const html = renderToStaticMarkup(
    createElement(DeletedItemName, { name: "Lavender soap", deleted: false })
  );
  assert.match(html, /Lavender soap/);
  assert.doesNotMatch(html, /\(deleted\)/);
  assert.doesNotMatch(html, /href=/);
});

test("a deleted item keeps the saved name and a muted tag", () => {
  const html = renderToStaticMarkup(
    createElement(DeletedItemName, { name: "Lavender soap", deleted: true })
  );
  assert.match(html, /Lavender soap/);
  assert.match(html, /\(deleted\)/);
  assert.match(html, /text-nv-ink\/55/);
  assert.doesNotMatch(html, /text-red|bg-red/);
  assert.doesNotMatch(html, /href="\/items\//);
});

test("a deleted item with no saved name falls back to Deleted item", () => {
  const html = renderToStaticMarkup(
    createElement(DeletedItemName, { name: "  ", deleted: true })
  );
  assert.match(html, /Deleted item/);
  assert.match(html, /\(deleted\)/);
});
