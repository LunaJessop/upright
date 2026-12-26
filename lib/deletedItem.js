/** Fallback label when a past batch kept no saved name. */
export const DELETED_ITEM_LABEL = "Deleted item";

/**
 * A batch or batch component whose catalog item was removed.
 * The API keeps the saved name and sets item_id to null.
 * A missing item_id field is treated as still linked, so older payloads
 * without that field do not look deleted.
 */
export function isDeletedItemRecord(record) {
  if (!record || typeof record !== "object") return false;
  if (!Object.prototype.hasOwnProperty.call(record, "item_id")) return false;
  return record.item_id == null;
}

export function savedItemName(value, fallback = DELETED_ITEM_LABEL) {
  const text = String(value ?? "").trim();
  return text || fallback;
}

/** Name to show for a batch's finished item. */
export function batchItemDisplayName(batch) {
  if (isDeletedItemRecord(batch)) return savedItemName(batch?.item_name);
  return String(batch?.item_name ?? "").trim();
}

/**
 * Name for a batch component. Prefer the saved item_name, then the live
 * catalog name the API still sends as `name`.
 */
export function componentDisplayName(component, liveFallback = "Ingredient") {
  const itemName = String(component?.item_name ?? "").trim();
  if (itemName) return itemName;
  const name = String(component?.name ?? "").trim();
  if (name) return name;
  if (isDeletedItemRecord(component)) return DELETED_ITEM_LABEL;
  return liveFallback;
}

/** Catalog URL, or null when there is no item to open. */
export function itemPageHref(itemId) {
  if (itemId == null || itemId === "") return null;
  return `/items/${itemId}`;
}

export function batchItemHref(batch) {
  if (isDeletedItemRecord(batch)) return null;
  return itemPageHref(batch?.item_id);
}
