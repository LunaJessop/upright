import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import HomeBoard from "./HomeBoard.jsx";
import { buildHomeModel } from "../lib/homeDashboard.js";

function item(overrides) {
  return {
    id: 1,
    name: "Olive oil",
    active: true,
    make_or_buy: "buy",
    unit_of_measure: "oz",
    unit_cost: "4.00",
    vendor: 2,
    vendor_name: "The oil shop",
    router_phases: [],
    ...overrides,
  };
}

function stock(overrides) {
  return {
    item_id: 1,
    item_name: "Olive oil",
    active: true,
    quantity: 8,
    unit_of_measure: "oz",
    goal_min: 2,
    goal_max: 20,
    status: "on_track",
    planned_status: "on_track",
    ...overrides,
  };
}

function markup(model) {
  return renderToStaticMarkup(createElement(HomeBoard, { model }));
}

test("home cards render in importance order and warnings say what to do", () => {
  const model = buildHomeModel({
    items: [
      item({ id: 1, name: "Olive oil" }),
      item({
        id: 2,
        name: "Lavender soap",
        make_or_buy: "make",
        unit_sell_price: "12.00",
        router_phases: [],
      }),
    ],
    inventory: [
      stock({ item_id: 1, quantity: 0, status: "below", goal_min: 4 }),
      stock({ item_id: 2, item_name: "Lavender soap", quantity: 3, status: "on_track", make_or_buy: "make" }),
    ],
    batches: [
      {
        id: 9,
        item_name: "Lavender soap",
        sku: "SOAP-9",
        quantity: 12,
        item_unit_of_measure: "ea",
        status: "in_progress",
        updated_at: "2026-11-20T00:00:00.000Z",
        phases: [
          { id: 1, name: "Mix", status: "complete" },
          { id: 2, name: "Pour", status: "in_progress" },
        ],
      },
    ],
    checklist: [
      { key: "phases", done: true },
      { key: "buy_items", done: false },
    ],
    changelog: [
      {
        version: "0.8",
        upcoming: true,
        title: "A walk-through for a new shop",
        new: ["Home shows your shop at a glance."],
        fixed: [],
      },
    ],
  });
  const html = markup(model);
  const order = [...html.matchAll(/data-home-card="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(order, ["attention", "batches", "todos", "whatsNew"]);
  const attention = [...html.matchAll(/data-attention-id="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(attention, ["out:1"]);
  assert.match(html, /You&#x27;re out|You're out/);
  assert.match(html, /Add more when the next order comes in/);
  assert.match(html, /href="\/items\/1"/);
  assert.match(html, /Pour/);
  assert.match(html, /1 of 2 steps/);
  assert.match(html, /href="\/batches\/9"/);
  assert.match(html, /Add materials you buy/);
  assert.match(html, /Lavender soap/);
  assert.match(html, /Coming in v0\.8/);
  assert.match(html, /at a glance/);
  assert.doesNotMatch(html, /text-red|bg-red/);
  assert.doesNotMatch(html, /All stocked up/);
});

test("a healthy shop gets an encouraging empty state", () => {
  const html = markup(
    buildHomeModel({
      items: [item()],
      inventory: [stock()],
      batches: [],
      checklist: [{ key: "phases", done: true }],
      changelog: [],
    })
  );
  assert.match(html, /All stocked up/);
  assert.match(html, /No batches yet/);
  assert.match(html, /href="\/batches\?new=1"/);
  assert.match(html, /You&#x27;re caught up|You're caught up/);
  assert.doesNotMatch(html, /data-home-card="whatsNew"/);
});

test("home is the first nav item, the paying-user landing page, and the setup guide lives there", () => {
  const root = new URL("../", import.meta.url);
  const read = (path) => readFileSync(new URL(path, root), "utf8");
  const nav = read("components/Navbar.jsx");
  const homeLink = nav.indexOf("Home\n        </Link>");
  const sections = nav.indexOf("{NAV_SECTIONS.map");
  assert.ok(homeLink > 0 && sections > homeLink);
  assert.match(read("components/AppShell.jsx"), /next \|\| "\/home"/);
  assert.match(read("lib/auth.js"), /safeNextPath\(nextParam\) \|\| "\/home"/);
  assert.match(read("app/home/page.jsx"), /home-board/);
  assert.match(read("app/home/page.jsx"), /className="home-span"/);
  assert.match(read("app/home/page.jsx"), /HomeBoardSkeleton/);
  assert.match(read("app/items/page.jsx"), /SetupChecklist surface="link"/);
  assert.doesNotMatch(read("app/items/page.jsx"), /<SetupChecklist \/>/);
  assert.match(read("app/globals.css"), /\.home-span\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/s);
});
