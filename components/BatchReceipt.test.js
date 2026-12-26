import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import BatchReceipt from "./BatchReceipt.jsx";

test("a receipt keeps a deleted material name and does not link to the catalog", () => {
  const html = renderToStaticMarkup(
    createElement(BatchReceipt, {
      components: [
        {
          id: 11,
          item_id: null,
          item_name: "Shea butter",
          name: "Shea butter",
          make_or_buy: "buy",
          quantity_allocated: 32,
          unit_of_measure: "oz",
          unit_cost_snapshot: 0.28125,
          line_cost: 9,
        },
      ],
      quantity: 4,
      unitSell: 8,
    })
  );
  assert.match(html, /Shea butter/);
  assert.match(html, /\(deleted\)/);
  assert.doesNotMatch(html, /href="\/items\/null"/);
  assert.doesNotMatch(html, /href="\/items\/undefined"/);
  assert.doesNotMatch(html, /href="\/items\//);
});

test("a receipt falls back to Deleted item when the saved name is empty", () => {
  const html = renderToStaticMarkup(
    createElement(BatchReceipt, {
      components: [
        {
          id: 12,
          item_id: null,
          item_name: "",
          name: "",
          make_or_buy: "buy",
          quantity_allocated: 2,
          unit_of_measure: "oz",
          line_cost: 3,
        },
      ],
      quantity: 1,
      unitSell: 8,
    })
  );
  assert.match(html, /Deleted item/);
  assert.match(html, /\(deleted\)/);
});
