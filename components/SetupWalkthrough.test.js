import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import SetupWalkthrough from "./SetupWalkthrough.jsx";
import { walkthroughView } from "../lib/onboarding.js";

const noop = () => {};

function markup(status, skipped = []) {
  const view = walkthroughView(status, skipped);
  return renderToStaticMarkup(
    createElement(SetupWalkthrough, {
      view,
      onSkip: noop,
      onResume: noop,
      onHide: noop,
      onContinue: view.kind === "complete" ? noop : undefined,
    })
  );
}

const shop = {
  checklist: [
    { key: "phases", done: false },
    { key: "buy_items", done: false },
    { key: "vendors", done: false },
    { key: "make_items", done: false },
    { key: "batches", done: false },
  ],
};

test("the walk-through shows one step, its example, and the form to open", () => {
  const html = markup({
    checklist: shop.checklist.map((step) =>
      step.key === "phases" ? { ...step, done: true } : step
    ),
  });
  assert.match(html, /Set up your shop/);
  assert.match(html, /Step 2 of 5/);
  assert.match(html, /Add materials you buy/);
  assert.match(html, /e\.g\. Olive oil, glass jars, labels/);
  assert.match(html, /href="\/items\/new-item"/);
  assert.match(html, />Add a material</);
  assert.match(html, />Skip for now</);
  assert.match(html, />Hide for now</);
  assert.match(html, /aria-label="Help: Add materials you buy"/);
  assert.match(html, />\?</);
  assert.match(html, /When you come back, this moves to the next step/);
  assert.doesNotMatch(html, /Pick what you make|starter pack|Add to my shop/i);
});

test("the first step uses the phases example and opens the phase form", () => {
  const html = markup(shop);
  assert.match(html, /Step 1 of 5/);
  assert.match(html, /e\.g\. Mixing, Pouring, Curing/);
  assert.match(html, /href="\/settings\/phases"/);
  assert.match(html, />Add your phases</);
});

test("skipping the open steps leaves a way back", () => {
  const html = markup(shop, ["phases", "buy_items", "vendors", "make_items", "batches"]);
  assert.match(html, /Whenever you&#x27;re ready|Whenever you're ready/);
  assert.match(html, /href="\/settings\/phases"/);
  assert.match(html, /href="\/batches\?new=1"/);
  assert.match(html, />Show the next step</);
  assert.match(html, />Hide for now</);
  assert.doesNotMatch(html, /Step 1 of 5/);
});

test("finishing shows a short note and nothing filled in for them", () => {
  const done = {
    checklist: shop.checklist.map((step) => ({ ...step, done: true })),
  };
  const html = markup(done);
  assert.match(html, /You&#x27;re set|You're set/);
  assert.match(html, /Everything here is yours/);
  assert.match(html, />Continue</);
  assert.doesNotMatch(html, /Hide for now/);
  assert.doesNotMatch(html, /starter pack|sample/i);
});

test("the setup page is the walk-through, not a starter-pack picker", () => {
  const setup = readFileSync(new URL("../app/setup/page.jsx", import.meta.url), "utf8");
  const checklist = readFileSync(new URL("./SetupChecklist.jsx", import.meta.url), "utf8");
  const items = readFileSync(new URL("../app/items/page.jsx", import.meta.url), "utf8");
  assert.match(setup, /SetupChecklist/);
  assert.match(items, /SetupChecklist surface="link"/);
  assert.match(
    readFileSync(new URL("../app/home/page.jsx", import.meta.url), "utf8"),
    /<SetupChecklist className="home-span" \/>/
  );
  for (const source of [setup, checklist]) {
    assert.doesNotMatch(source, /applyOnboardingTemplate|getOnboardingTemplates|Pick what you make|starter pack/i);
  }
  assert.match(
    readFileSync(new URL("../app/items/new-item/page.jsx", import.meta.url), "utf8"),
    /searchRequestsMakeItem/
  );
  assert.match(
    readFileSync(new URL("../app/batches/page.jsx", import.meta.url), "utf8"),
    /searchRequestsNewBatch/
  );
});
