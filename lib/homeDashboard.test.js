import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CHANGELOG } from "./changelog.js";
import {
  ATTENTION_PREVIEW,
  HOME_CARD_ORDER,
  attentionEmptyCopy,
  attentionItems,
  attentionMoreHref,
  buildHomeModel,
  latestChangelogNote,
  partitionBatches,
  previewList,
  todoItems,
  todosEmptyCopy,
} from "./homeDashboard.js";

function item(overrides) {
  return {
    id: 1,
    name: "Item",
    active: true,
    make_or_buy: "buy",
    unit_of_measure: "oz",
    unit_cost: "4.00",
    vendor: 3,
    vendor_name: "The oil shop",
    router_phases: [],
    ...overrides,
  };
}

function stock(overrides) {
  return {
    item_id: 1,
    item_name: "Item",
    active: true,
    make_or_buy: "buy",
    quantity: 10,
    unit_of_measure: "oz",
    goal_min: 2,
    goal_max: 20,
    status: "on_track",
    planned_status: "on_track",
    ...overrides,
  };
}

describe("attention order", () => {
  const items = [
    item({ id: 1, name: "Olive oil", unit_cost: "8.00" }),
    item({ id: 2, name: "Jars", unit_of_measure: "ea", unit_cost: "1.00", vendor_name: "Glass Co", vendor: 4 }),
    item({ id: 3, name: "Labels", unit_of_measure: "ea", unit_cost: "0.20", vendor_name: "Print shop", vendor: 5 }),
    item({ id: 4, name: "Wicks", unit_of_measure: "", vendor_name: "Wick Co", vendor: 6, unit_cost: "0.50" }),
    item({
      id: 5,
      name: "Soap",
      make_or_buy: "make",
      unit_sell_price: "",
      unit_cost: null,
      default_unit_price: null,
      vendor: null,
      vendor_name: "",
      router_phases: [{ name: "Pour" }],
    }),
    item({ id: 6, name: "Boxes", vendor: null, vendor_name: "", unit_cost: "2.00" }),
    item({ id: 7, name: "Honey", active: false, unit_of_measure: "" }),
    item({ id: 8, name: "Wax", unit_cost: "3.00" }),
    item({ id: 9, name: "Tins", unit_cost: "1.50", vendor_name: "Tin Co", vendor: 9 }),
    item({ id: 1, name: "Olive oil", vendor: null, vendor_name: "" }),
  ];
  const inventory = [
    stock({ item_id: 1, item_name: "Olive oil", quantity: 0, status: "below", goal_min: 4 }),
    stock({ item_id: 2, item_name: "Jars", quantity: 4, status: "below", goal_min: 10, unit_of_measure: "ea" }),
    stock({ item_id: 3, item_name: "Labels", quantity: 20, status: "on_track", planned_status: "below", unit_of_measure: "ea" }),
    stock({ item_id: 4, item_name: "Wicks", quantity: 12, status: "on_track" }),
    stock({ item_id: 5, item_name: "Soap", quantity: 8, status: "on_track", make_or_buy: "make" }),
    stock({ item_id: 6, item_name: "Boxes", quantity: 6, status: "on_track" }),
    stock({ item_id: 7, item_name: "Honey", quantity: 0, status: "below", active: false }),
    stock({ item_id: 8, item_name: "Wax", quantity: 0, status: "on_track", goal_min: 0, goal_max: 5 }),
    stock({ item_id: 9, item_name: "Tins", quantity: 0, status: null, goal_min: null, goal_max: null }),
  ];

  it("puts out of stock ahead of low stock, planned dips, and missing details", () => {
    const rows = attentionItems({ items, inventory });
    assert.deepEqual(
      rows.map((row) => row.id),
      ["out:1", "out:9", "low:2", "planned:3", "unit:4", "price:5", "vendor:6", "vendor:1"]
    );
    assert.equal(rows[0].detail.includes("You're out"), true);
    assert.match(rows[2].detail, /You have 4 ea on hand/);
    assert.match(rows[2].detail, /goal starts at 10 ea/);
    assert.match(rows[2].detail, /Add more when you can/);
    assert.equal(rows[0].href, "/items/1");
    assert.equal(rows[4].href, "/items/4?edit=1#edit-stock-unit");
    assert.match(rows[5].detail, /sell price/);
    assert.match(rows[7].detail, /shop you buy this from/);
    assert.equal(rows.some((row) => row.name === "Honey" || row.name === "Wax"), false);
  });

  it("does not treat a free price or a goal of zero as a problem", () => {
    const rows = attentionItems({
      items: [item({ id: 2, name: "Sample", unit_cost: "0", vendor_name: "Shop", vendor: 1 })],
      inventory: [stock({ item_id: 2, quantity: 0, status: "above" })],
    });
    assert.deepEqual(rows, []);
  });

  it("can warn from stock alone when the catalog did not load", () => {
    const rows = attentionItems({
      items: [],
      inventory: [stock({ item_id: 4, item_name: "Oils", quantity: 0, status: "below", make_or_buy: "make" })],
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].kind, "out");
    assert.match(rows[0].detail, /Start a batch/);
  });

  it("says all stocked up only when both lists loaded clean", () => {
    assert.equal(
      attentionEmptyCopy({ rows: [], itemsLoaded: true, inventoryLoaded: true }),
      "All stocked up. Nothing here needs a fix."
    );
    assert.match(
      attentionEmptyCopy({ rows: [], itemsLoaded: false, inventoryLoaded: false }),
      /couldn't check stock/
    );
    assert.equal(attentionEmptyCopy({ rows: [{ id: "out:1" }], itemsLoaded: true, inventoryLoaded: true }), "");
  });

  it("sends a stock-only overflow to inventory and a mixed one to items", () => {
    const stockRows = Array.from({ length: ATTENTION_PREVIEW + 2 }, (_, index) => ({
      id: `out:${index}`,
      rank: 0,
    }));
    assert.equal(attentionMoreHref(stockRows.slice(ATTENTION_PREVIEW)), "/items/inventory");
    assert.equal(
      attentionMoreHref([{ rank: 0 }, { rank: 5 }]),
      "/items"
    );
    assert.equal(previewList(stockRows, ATTENTION_PREVIEW).more, 2);
  });
});

describe("batches", () => {
  it("groups in progress, queued, and recently finished, and skips cancelled", () => {
    const groups = partitionBatches([
      {
        id: 1,
        item_name: "Older soap",
        sku: "SOAP-1",
        quantity: 20,
        item_unit_of_measure: "ea",
        status: "in_progress",
        updated_at: "2026-11-01T00:00:00.000Z",
        phases: [
          { id: 10, name: "Mix", status: "complete" },
          { id: 11, name: "Pour", status: "in_progress" },
          { id: 12, name: "Cure", status: "pending" },
        ],
      },
      {
        id: 2,
        item_name: "Fresh soap",
        status: "in_progress",
        updated_at: "2026-11-20T00:00:00.000Z",
        phases: [{ id: 20, name: "Mix", status: "pending" }],
      },
      {
        id: 3,
        item_name: "Waiting candles",
        status: "planned",
        created_at: "2026-11-18T00:00:00.000Z",
        phases: [],
      },
      {
        id: 4,
        item_name: "Done lotion",
        status: "complete",
        end_date: "2026-11-02T00:00:00.000Z",
        phases: [{ id: 30, name: "Fill", status: "complete" }],
      },
      {
        id: 5,
        item_name: "Newer lotion",
        status: "complete",
        end_date: "2026-11-19T00:00:00.000Z",
        phases: [
          { id: 40, name: "Fill", status: "complete" },
          { id: 41, name: "Label", status: "skipped" },
        ],
      },
      { id: 6, item_name: "Scrapped", status: "cancelled", updated_at: "2026-11-21T00:00:00.000Z" },
    ]);

    assert.deepEqual(groups.inProgress.map((row) => row.id), [2, 1]);
    assert.equal(groups.inProgress[1].phase, "Pour");
    assert.equal(groups.inProgress[1].progress, "1 of 3 steps");
    assert.equal(groups.inProgress[1].meta, "SOAP-1 · 20 ea");
    assert.equal(groups.inProgress[1].href, "/batches/1");
    assert.deepEqual(groups.queued.map((row) => row.title), ["Waiting candles"]);
    assert.deepEqual(groups.completed.map((row) => row.id), [5, 4]);
    assert.equal(groups.completed[0].progress, "2 of 2 steps");
    assert.equal(groups.inProgress[0].phase, "Next: Mix");
  });

  it("keeps a finished batch name after the item is deleted", () => {
    const groups = partitionBatches([
      {
        id: 8,
        item_id: null,
        item_name: "Lavender soap",
        sku: "SOAP-8",
        status: "complete",
        end_date: "2026-12-01T00:00:00.000Z",
        phases: [],
      },
    ]);
    assert.equal(groups.completed[0].title, "Lavender soap");
    assert.equal(groups.completed[0].itemDeleted, true);
    assert.equal(groups.completed[0].href, "/batches/8");
  });
});

describe("to-dos", () => {
  it("keeps unfinished setup steps in checklist order, then make items with no steps", () => {
    const rows = todoItems({
      checklist: [
        { key: "phases", done: true },
        { key: "buy_items", done: false },
        { key: "vendors", done: false },
      ],
      items: [
        item({ id: 3, name: "Zebra balm", make_or_buy: "make", router_phases: [] }),
        item({ id: 2, name: "Amber soap", make_or_buy: "make", router_phases: [{ name: "Cure" }] }),
        item({ id: 4, name: "Olive oil", make_or_buy: "buy", router_phases: [] }),
        item({ id: 5, name: "Hidden soap", make_or_buy: "make", active: false, router_phases: [] }),
        item({ id: 6, name: "Unknown", make_or_buy: "make", router_phases: undefined }),
      ],
    });
    assert.deepEqual(
      rows.map((row) => row.id),
      ["setup:buy_items", "setup:vendors", "phases:3"]
    );
    assert.equal(rows[0].href, "/items/new-item");
    assert.match(rows[2].detail, /saved router/);
    assert.equal(rows[2].href, "/items/3?edit=1#edit-phases");
  });

  it("does not call a failed load caught up", () => {
    assert.match(todosEmptyCopy({ rows: [], itemsLoaded: true, checklistLoaded: true }), /caught up/);
    assert.match(todosEmptyCopy({ rows: [], itemsLoaded: false, checklistLoaded: false }), /couldn't check/);
  });
});

describe("home model", () => {
  it("orders the cards by importance and keeps the latest what's new note", () => {
    const model = buildHomeModel({
      items: [item({ id: 1, name: "Oils", unit_of_measure: "" })],
      inventory: [stock({ quantity: 5, status: "on_track" })],
      batches: [],
      checklist: [{ key: "phases", done: true }],
      changelog: CHANGELOG,
    });
    assert.deepEqual(model.cards, [...HOME_CARD_ORDER]);
    assert.equal(model.attention.shown[0].kind, "unit");
    assert.equal(model.batches.ready, true);
    assert.equal(model.batches.empty, "");
    assert.match(model.todos.empty, /caught up/);
    assert.equal(model.whatsNew.version, "0.8");
    assert.equal(model.whatsNew.upcoming, true);
    assert.equal(model.whatsNew.href, "/changelog");
    const note = latestChangelogNote(CHANGELOG);
    assert.equal(note.lines.length <= 2, true);
    assert.match(note.lines.join("\n"), /Give feedback from the link next to What's new/);
  });

  it("leaves a card out of the healthy state when its list failed", () => {
    const model = buildHomeModel({
      items: null,
      inventory: null,
      batches: null,
      checklist: null,
      changelog: [],
    });
    assert.match(model.attention.empty, /couldn't check/);
    assert.match(model.batches.empty, /didn't load/);
    assert.match(model.todos.empty, /couldn't check/);
    assert.equal(model.whatsNew, null);
  });
});
