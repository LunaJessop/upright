import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BatchDataList } from "../../components/BatchDataFields.jsx";
import BatchPhaseTracker from "../../components/BatchPhaseTracker.jsx";
import BatchReceipt from "../../components/BatchReceipt.jsx";
import DeletedItemName from "../../components/DeletedItemName.jsx";
import HomeBoard from "../../components/HomeBoard.jsx";
import { batchItemHref, isDeletedItemRecord } from "../../lib/deletedItem.js";
import { buildHomeModel } from "../../lib/homeDashboard.js";

const listPage = readFileSync(new URL("./page.jsx", import.meta.url), "utf8");
const detailPage = readFileSync(new URL("./[id]/page.jsx", import.meta.url), "utf8");

const deletedBatch = {
  id: 42,
  sku: "LOT-42",
  item_id: null,
  item_name: "Lavender soap",
  quantity: 12,
  item_unit_of_measure: "ea",
  status: "complete",
  projected_unit_sell: 8,
  components: [
    {
      id: 7,
      item_id: null,
      item_name: "Olive oil",
      name: "Olive oil",
      make_or_buy: "buy",
      quantity_allocated: 16,
      unit_of_measure: "fl_oz",
      unit_cost_snapshot: 0.5,
      line_cost: 8,
      phase_id: 3,
      phase_name: "Melt",
    },
  ],
  phases: [
    {
      id: 3,
      name: "Melt",
      status: "complete",
      source_item_id: null,
      source_item_name: "Lavender soap",
      source_item_qty: 12,
    },
  ],
};

test("the batch list renders a deleted item name as plain text with a calm tag", () => {
  assert.match(listPage, /DeletedItemName/);
  assert.match(listPage, /isDeletedItemRecord\(batch\)/);
  assert.doesNotMatch(listPage, /\/items\/\$\{batch\.item_id\}/);
  assert.doesNotMatch(listPage, /\/items\/null/);

  const html = renderToStaticMarkup(
    createElement(
      "p",
      null,
      createElement("span", null, deletedBatch.sku),
      createElement(DeletedItemName, {
        name: deletedBatch.item_name,
        deleted: isDeletedItemRecord(deletedBatch),
      })
    )
  );
  assert.match(html, /Lavender soap/);
  assert.match(html, /\(deleted\)/);
  assert.doesNotMatch(html, /href="\/items\/null"/);
  assert.doesNotMatch(html, /href="\/items\/undefined"/);
});

test("batch detail keeps the saved name and drops the View item link when item_id is null", () => {
  assert.match(detailPage, /DeletedItemName/);
  assert.match(detailPage, /batchItemHref\(batch\)/);
  assert.match(detailPage, /Unavailable/);
  assert.doesNotMatch(detailPage, /href=\{`\/items\/\$\{batch\.item_id\}`\}/);
  assert.equal(batchItemHref(deletedBatch), null);

  const html = renderToStaticMarkup(
    createElement(BatchDataList, {
      fields: [
        {
          label: "Item",
          value: createElement(DeletedItemName, {
            name: deletedBatch.item_name,
            deleted: true,
          }),
        },
        {
          label: "Item link",
          value: batchItemHref(deletedBatch)
            ? createElement("a", { href: batchItemHref(deletedBatch) }, "View item")
            : "Unavailable",
        },
      ],
    })
  );
  assert.match(html, /Lavender soap/);
  assert.match(html, /\(deleted\)/);
  assert.match(html, /Unavailable/);
  assert.doesNotMatch(html, /View item/);
  assert.doesNotMatch(html, /href="\/items\/null"/);
  assert.doesNotMatch(html, /href="\/items\/undefined"/);
});

test("batch component views keep a deleted ingredient name without a broken item link", () => {
  const receipt = renderToStaticMarkup(
    createElement(BatchReceipt, {
      components: deletedBatch.components,
      quantity: deletedBatch.quantity,
      unitSell: deletedBatch.projected_unit_sell,
    })
  );
  assert.match(receipt, /Olive oil/);
  assert.match(receipt, /\(deleted\)/);
  assert.doesNotMatch(receipt, /href="\/items\/null"/);

  const tracker = renderToStaticMarkup(
    createElement(BatchPhaseTracker, {
      phases: deletedBatch.phases,
      components: deletedBatch.components,
      updating: true,
      onStatusChange() {},
    })
  );
  assert.match(tracker, /Olive oil/);
  assert.match(tracker, /Lavender soap/);
  assert.match(tracker, /\(deleted\)/);
  assert.doesNotMatch(tracker, /href="\/items\/null"/);
  assert.doesNotMatch(tracker, /href="\/items\/undefined"/);
});

test("home batch cards keep a deleted item name and do not open /items/null", () => {
  const html = renderToStaticMarkup(
    createElement(HomeBoard, {
      model: buildHomeModel({
        items: [],
        inventory: [],
        batches: [
          {
            id: 42,
            item_id: null,
            item_name: "Lavender soap",
            sku: "LOT-42",
            quantity: 12,
            item_unit_of_measure: "ea",
            status: "complete",
            end_date: "2026-12-01T00:00:00.000Z",
            phases: [{ id: 1, name: "Melt", status: "complete" }],
          },
        ],
        checklist: [{ key: "phases", done: true }],
        changelog: [],
      }),
    })
  );
  assert.match(html, /Lavender soap/);
  assert.match(html, /\(deleted\)/);
  assert.match(html, /href="\/batches\/42"/);
  assert.doesNotMatch(html, /href="\/items\/null"/);
  assert.doesNotMatch(html, /href="\/items\/undefined"/);
});
