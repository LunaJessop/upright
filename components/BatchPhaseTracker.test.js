import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import BatchPhaseTracker from "./BatchPhaseTracker.jsx";

  const phases = [
  {
    id: 1,
    name: "Melt",
    description: "Melt the oils.",
    status: "pending",
    source_item_id: 4,
    source_item_name: "Soap",
    source_item_qty: 2,
  },
  { id: 2, name: "Pour", status: "pending", source_item_id: 4, source_item_name: "Soap", source_item_qty: 2 },
];

const components = [
  {
    id: 11,
    name: "Olive oil",
    phase_id: 7,
    phase_name: "Melt",
    quantity_allocated: 12,
    unit_of_measure: "fl_oz",
  },
  {
    id: 12,
    name: "Lye",
    phase_id: null,
    phase_name: null,
    quantity_allocated: 2,
    unit_of_measure: "oz",
  },
];

test("a phase lists its ingredients beside play and complete", () => {
  const html = renderToStaticMarkup(
    createElement(BatchPhaseTracker, {
      phases,
      components,
      updating: false,
      onStatusChange() {},
    })
  );
  const melt = html.slice(html.indexOf(">Melt<"), html.indexOf(">Pour<"));
  assert.match(melt, />Ingredients</);
  assert.match(melt, /<ul[^>]*aria-label="Ingredients for Melt"[^>]*class="[^"]*list-disc/);
  assert.match(melt, /font-normal[^"]*"[^>]*>Melt the oils\./);
  assert.match(melt, /text-xs font-medium[^"]*"[^>]*>[\s\S]*Olive oil/);
  assert.match(melt, /class="[^"]*text-right[^"]*"/);
  assert.match(melt, /0/);
  assert.match(melt, /\/ 12 fl oz/);
  assert.doesNotMatch(melt, /<input/);
  assert.doesNotMatch(melt, /Lye/);
  assert.match(melt, /aria-label="Start"/);
  assert.match(melt, />Start</);
  assert.match(melt, /aria-label="Start"[^>]*class="[^"]*bg-nv-cyan[^"]*text-black/);
  assert.match(melt, /aria-label="Complete"/);
  assert.match(melt, />Complete</);
  assert.match(melt, /aria-label="Complete"[^>]*class="[^"]*bg-nv-teal[^"]*text-black/);
  assert.doesNotMatch(melt, />Stop</);
  assert.doesNotMatch(melt, /Pause/);
  assert.match(html, /aria-label="Ingredients not on one step"/);
  assert.match(html, /Lye/);
  assert.match(html, /Not assigned to a phase/);
  assert.doesNotMatch(html, /bg-nv-purple-muted/);
});

test("an open batch can type the amount added for that step", () => {
  const html = renderToStaticMarkup(
    createElement(BatchPhaseTracker, {
      phases,
      components,
      batchId: 7,
      canEditProgress: true,
      updating: false,
      onStatusChange() {},
    })
  );
  assert.match(html, /aria-label="Olive oil added"/);
  assert.match(html, /value="0"/);
  assert.match(html, /aria-label="Start"/);
  assert.match(html, />Start</);
  assert.match(html, /aria-label="Complete"/);
  assert.match(html, />Complete</);
  assert.doesNotMatch(html, /Saved/);
  assert.doesNotMatch(html, /Pause/);
});

test("play and complete stay available when a step has no ingredients", () => {
  const html = renderToStaticMarkup(
    createElement(BatchPhaseTracker, {
      phases: [{ id: 3, name: "Label", status: "in_progress", source_item_id: 4, source_item_name: "Soap" }],
      components: [],
      updating: false,
      onStatusChange() {},
    })
  );
  assert.match(html, /No ingredients for this step/);
  assert.doesNotMatch(html, />Ingredients</);
  assert.match(html, /aria-label="Stop \/ reset"/);
  assert.match(html, />Stop</);
  assert.match(html, /aria-label="Stop \/ reset"[^>]*class="[^"]*bg-nv-ink[^"]*text-white/);
  assert.match(html, /aria-label="Complete"/);
  assert.match(html, />Complete</);
  assert.doesNotMatch(html, />Start</);
  assert.doesNotMatch(html, /Pause/);
  assert.doesNotMatch(html, /Ingredients not on one step/);
});

test("a finished step shows Reopen and not Start, Stop, or Complete", () => {
  const html = renderToStaticMarkup(
    createElement(BatchPhaseTracker, {
      phases: [
        {
          id: 9,
          name: "Cure",
          status: "complete",
          source_item_id: 4,
          source_item_name: "Soap",
        },
      ],
      components: [],
      updating: false,
      onStatusChange() {},
    })
  );
  assert.match(html, /aria-label="Reopen"/);
  assert.match(html, />Reopen</);
  assert.doesNotMatch(html, />Start</);
  assert.doesNotMatch(html, />Stop</);
  assert.doesNotMatch(html, />Complete</);
  assert.doesNotMatch(html, /Pause/);
});

test("a deleted ingredient keeps its saved name and a muted deleted tag", () => {
  const html = renderToStaticMarkup(
    createElement(BatchPhaseTracker, {
      phases: [
        {
          id: 1,
          name: "Melt",
          status: "complete",
          source_item_id: null,
          source_item_name: "Soap",
        },
      ],
      components: [
        {
          id: 11,
          item_id: null,
          item_name: "Olive oil",
          name: "",
          phase_id: 7,
          phase_name: "Melt",
          quantity_allocated: 12,
          unit_of_measure: "fl_oz",
        },
      ],
      updating: true,
      onStatusChange() {},
    })
  );
  assert.match(html, /Olive oil/);
  assert.match(html, /Soap/);
  assert.match(html, /\(deleted\)/);
  assert.doesNotMatch(html, /href="\/items\/null"/);
  assert.doesNotMatch(html, /text-red-600[^"]*"[^>]*>\(deleted\)/);
});
