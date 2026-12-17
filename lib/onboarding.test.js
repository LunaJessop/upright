import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyInclude,
  checklistComplete,
  clearWalkthroughActive,
  readSkippedSteps,
  rememberWalkthroughActive,
  searchRequestsMakeItem,
  searchRequestsNewBatch,
  setupChecklistDismissed,
  SETUP_GUIDE,
  setupStepHref,
  showWalkthroughCelebration,
  stepProgressLabel,
  summarizeApply,
  walkthroughView,
  walkthroughWasActive,
  withSkippedStep,
  withoutSkippedStep,
} from "./onboarding.js";

describe("shop setup", () => {
  it("links each step to the form that does the work", () => {
    assert.equal(setupStepHref("phases"), "/settings/phases");
    assert.equal(setupStepHref("buy_items"), "/items/new-item");
    assert.equal(setupStepHref("vendors"), "/settings/vendors");
    assert.equal(setupStepHref("make_items"), "/items/new-item?kind=make");
    assert.equal(setupStepHref("batches"), "/batches?new=1");
    assert.equal(setupStepHref("unknown"), "/items");
    assert.equal(searchRequestsMakeItem("?kind=make"), true);
    assert.equal(searchRequestsMakeItem(""), false);
    assert.equal(searchRequestsNewBatch("?new=1"), true);
    assert.equal(searchRequestsNewBatch("?new=0"), false);
  });

  it("keeps the setup card unless it was dismissed", () => {
    assert.equal(setupChecklistDismissed("1"), true);
    assert.equal(setupChecklistDismissed(null), false);
    assert.equal(setupChecklistDismissed(""), false);
    assert.equal(
      setupChecklistDismissed(() => {
        throw new Error("storage blocked");
      }),
      false
    );
  });

  it("hides the checklist only when every step is done", () => {
    assert.equal(
      checklistComplete({
        checklist: [
          { key: "phases", done: true },
          { key: "batches", done: false },
        ],
      }),
      false
    );
    assert.equal(
      checklistComplete({
        checklist: [
          { key: "phases", done: true },
          { key: "batches", done: true },
        ],
      }),
      true
    );
    assert.equal(checklistComplete({ checklist: [] }), false);
  });

  it("sends phases and items only when those boxes are checked", () => {
    assert.deepEqual(applyInclude(true, false), { phases: true, items: false });
    assert.deepEqual(applyInclude(false, true), { phases: false, items: true });
  });

  const emptyShop = {
    checklist: [
      { key: "phases", done: false },
      { key: "buy_items", done: false },
      { key: "vendors", done: false },
      { key: "make_items", done: false },
      { key: "batches", done: false },
    ],
  };

  it("shows the first unfinished step, then the next one when that step is done", () => {
    const first = walkthroughView(emptyShop, []);
    assert.equal(first.kind, "step");
    assert.equal(first.step.key, "phases");
    assert.equal(first.step.position, 1);
    assert.equal(stepProgressLabel(first.step.position, first.total), "Step 1 of 5");
    assert.equal(first.step.example, "Mixing, Pouring, Curing");
    assert.equal(first.step.href, "/settings/phases");
    assert.match(first.step.body, /steps you repeat/);
    assert.doesNotMatch(first.step.body, /batch/i);

    const started = walkthroughView(
      {
        checklist: emptyShop.checklist.map((step) =>
          step.key === "phases" ? { ...step, done: true } : step
        ),
      },
      []
    );
    assert.equal(started.step.key, "buy_items");
    assert.equal(stepProgressLabel(started.step.position, started.total), "Step 2 of 5");
    assert.equal(started.step.href, "/items/new-item");
  });

  it("skips a step without treating it as done, and can bring it back", () => {
    const skipped = withSkippedStep([], "phases");
    assert.deepEqual(withSkippedStep(skipped, "phases"), ["phases"]);
    const view = walkthroughView(emptyShop, skipped);
    assert.equal(view.kind, "step");
    assert.equal(view.step.key, "buy_items");
    assert.equal(view.step.position, 2);

    const allSkipped = ["phases", "buy_items", "vendors", "make_items", "batches"];
    const paused = walkthroughView(emptyShop, allSkipped);
    assert.equal(paused.kind, "skipped");
    assert.deepEqual(
      paused.pending.map((step) => step.key),
      allSkipped
    );
    const resumed = walkthroughView(emptyShop, withoutSkippedStep(allSkipped, "phases"));
    assert.equal(resumed.step.key, "phases");
  });

  it("ignores a stored skip once the server says the step is done", () => {
    const view = walkthroughView(
      {
        checklist: emptyShop.checklist.map((step) =>
          step.key === "phases" ? { ...step, done: true } : step
        ),
      },
      ["phases"]
    );
    assert.equal(view.step.key, "buy_items");
  });

  it("celebrates only after the walk-through was already open", () => {
    const done = {
      checklist: emptyShop.checklist.map((step) => ({ ...step, done: true })),
    };
    assert.equal(walkthroughView(done, []).kind, "complete");
    assert.equal(showWalkthroughCelebration(done, true), true);
    assert.equal(showWalkthroughCelebration(done, false), false);
    assert.equal(showWalkthroughCelebration(emptyShop, true), false);
    const storage = new Map();
    const memory = {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    };
    assert.equal(rememberWalkthroughActive(memory), true);
    assert.equal(walkthroughWasActive(() => memory.getItem("upright_setup_walkthrough_active")), true);
    assert.equal(clearWalkthroughActive(memory), true);
    assert.equal(walkthroughWasActive(() => memory.getItem("upright_setup_walkthrough_active")), false);
    assert.equal(
      walkthroughWasActive(() => {
        throw new Error("storage blocked");
      }),
      false
    );
  });

  it("reads a skip list and treats a bad one as none", () => {
    assert.deepEqual(readSkippedSteps('["phases","phases",1]'), ["phases"]);
    assert.deepEqual(readSkippedSteps("nope"), []);
    assert.deepEqual(readSkippedSteps(null), []);
    assert.deepEqual(
      readSkippedSteps(() => {
        throw new Error("storage blocked");
      }),
      []
    );
  });

  it("explains every first step in plain language", () => {
    const keys = ["phases", "buy_items", "vendors", "make_items", "batches"];
    assert.deepEqual(Object.keys(SETUP_GUIDE), keys);
    const text = keys
      .flatMap((key) => Object.values(SETUP_GUIDE[key]))
      .join("\n")
      .toLowerCase();
    assert.match(text, /mixing, pouring, curing/);
    for (const word of ["bom", "router", "sku", "template", "starter", "onboarding"]) {
      assert.equal(text.includes(word), false, word);
    }
  });

  it("separates what was added from what the shop already had", () => {
    const summary = summarizeApply({
      phases: { created: [{ name: "Melt oils" }], skipped: ["Pour"] },
      items: { created: [{ name: "Olive oil" }], skipped: ["Coconut oil"] },
    });
    assert.deepEqual(summary.createdPhases.map((row) => row.name), ["Melt oils"]);
    assert.deepEqual(summary.skippedPhases, ["Pour"]);
    assert.deepEqual(summary.createdItems.map((row) => row.name), ["Olive oil"]);
    assert.deepEqual(summary.skippedItems, ["Coconut oil"]);
  });
});
