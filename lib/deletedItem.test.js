import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  batchItemDisplayName,
  batchItemHref,
  componentDisplayName,
  isDeletedItemRecord,
  itemPageHref,
  savedItemName,
} from "./deletedItem.js";

describe("deleted item records", () => {
  it("treats a present null item_id as deleted and leaves a missing field linked", () => {
    assert.equal(isDeletedItemRecord({ item_id: null, item_name: "Soap" }), true);
    assert.equal(isDeletedItemRecord({ item_id: 4, item_name: "Soap" }), false);
    assert.equal(isDeletedItemRecord({ item_name: "Soap" }), false);
    assert.equal(isDeletedItemRecord(null), false);
  });

  it("keeps the saved name and falls back when it is empty", () => {
    assert.equal(savedItemName("Lavender soap"), "Lavender soap");
    assert.equal(savedItemName("  "), "Deleted item");
    assert.equal(savedItemName(null), "Deleted item");
    assert.equal(
      batchItemDisplayName({ item_id: null, item_name: "Lavender soap" }),
      "Lavender soap"
    );
    assert.equal(batchItemDisplayName({ item_id: null, item_name: "" }), "Deleted item");
    assert.equal(batchItemDisplayName({ item_id: 2, item_name: "Live soap" }), "Live soap");
  });

  it("never builds a catalog URL for a missing item id", () => {
    assert.equal(itemPageHref(null), null);
    assert.equal(itemPageHref(undefined), null);
    assert.equal(itemPageHref(""), null);
    assert.equal(itemPageHref(8), "/items/8");
    assert.equal(batchItemHref({ item_id: null, item_name: "Soap" }), null);
    assert.equal(batchItemHref({ item_id: 8, item_name: "Soap" }), "/items/8");
  });

  it("reads a component name from item_name, then name, then a deleted fallback", () => {
    assert.equal(
      componentDisplayName({ item_id: null, item_name: "Olive oil", name: "Old oil" }),
      "Olive oil"
    );
    assert.equal(componentDisplayName({ item_id: 3, name: "Lye" }), "Lye");
    assert.equal(componentDisplayName({ item_id: null, item_name: "", name: "" }), "Deleted item");
    assert.equal(componentDisplayName({ name: "" }, "Material"), "Material");
  });
});
