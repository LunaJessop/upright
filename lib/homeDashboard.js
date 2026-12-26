import { batchItemDisplayName, isDeletedItemRecord } from "./deletedItem.js";
import { formatQty } from "./itemDetail.js";
import { SETUP_GUIDE, setupStepHref } from "./onboarding.js";
import { isMakeItem, itemDisplayPrice } from "./pricing.js";

/** Cards on Home, most important first. */
export const HOME_CARD_ORDER = Object.freeze([
  "attention",
  "batches",
  "todos",
  "whatsNew",
]);

export const ATTENTION_PREVIEW = 6;
export const TODO_PREVIEW = 6;
export const BATCH_ACTIVE_PREVIEW = 4;
export const BATCH_QUEUED_PREVIEW = 3;
export const BATCH_DONE_PREVIEW = 3;

const STOCK_RANK = Object.freeze({
  out: 0,
  low: 1,
  planned: 2,
});

const DETAIL_RANK = Object.freeze({
  unit: 3,
  price: 4,
  vendor: 5,
});

export function previewList(rows, limit) {
  const list = Array.isArray(rows) ? rows : [];
  const cap = Number.isInteger(limit) && limit > 0 ? limit : list.length;
  return {
    shown: list.slice(0, cap),
    more: Math.max(0, list.length - cap),
  };
}

function displayName(value, fallback) {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function inactive(record) {
  return record?.active === false;
}

function hasPrice(item) {
  const value = itemDisplayPrice(item);
  if (value == null) return false;
  if (typeof value === "string" && value.trim() === "") return false;
  return Number.isFinite(Number(value));
}

function hasVendor(item) {
  if (String(item?.vendor_name ?? "").trim() !== "") return true;
  return item?.vendor != null && item.vendor !== "";
}

function hasUnit(item) {
  return String(item?.unit_of_measure ?? "").trim() !== "";
}

function amount(quantity, unit) {
  const qty = formatQty(quantity);
  const suffix = String(unit ?? "").trim();
  return suffix ? `${qty} ${suffix}` : String(qty);
}

function compareAttention(a, b) {
  if (a.rank !== b.rank) return a.rank - b.rank;
  const byName = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  if (byName !== 0) return byName;
  return String(a.id).localeCompare(String(b.id));
}

function stockRows(id, name, make, stock) {
  const unit = stock.unit_of_measure ?? "";
  const quantity = Number(stock.quantity);
  const rows = [];
  if (Number.isFinite(quantity) && quantity <= 0 && stock.status !== "on_track" && stock.status !== "above") {
    rows.push({
      id: `out:${id}`,
      rank: STOCK_RANK.out,
      kind: "out",
      name,
      detail: make
        ? "You're out. Start a batch when you want more on hand."
        : "You're out. Add more when the next order comes in.",
      href: `/items/${encodeURIComponent(id)}`,
    });
    return rows;
  }
  if (stock.status === "below") {
    const goal =
      stock.goal_min != null && Number.isFinite(Number(stock.goal_min))
        ? ` Your goal starts at ${amount(stock.goal_min, unit)}.`
        : "";
    const onHand = Number.isFinite(quantity) ? `You have ${amount(quantity, unit)} on hand.` : "This is under the amount you like to keep.";
    rows.push({
      id: `low:${id}`,
      rank: STOCK_RANK.low,
      kind: "low",
      name,
      detail: `${onHand}${goal} Add more when you can.`.replace(/\s+/g, " ").trim(),
      href: `/items/${encodeURIComponent(id)}`,
    });
    return rows;
  }
  if (stock.planned_status === "below") {
    rows.push({
      id: `planned:${id}`,
      rank: STOCK_RANK.planned,
      kind: "planned",
      name,
      detail: "Open batches will take this under your goal. Plan to make or buy more.",
      href: `/items/${encodeURIComponent(id)}`,
    });
  }
  return rows;
}

function detailRows(id, name, make, item) {
  const rows = [];
  if (!hasUnit(item)) {
    rows.push({
      id: `unit:${id}`,
      rank: DETAIL_RANK.unit,
      kind: "unit",
      name,
      detail: "Add a unit so stock and recipes know how to count this.",
      href: `/items/${encodeURIComponent(id)}?edit=1#edit-stock-unit`,
    });
  }
  if (!hasPrice(item)) {
    rows.push({
      id: `price:${id}`,
      rank: DETAIL_RANK.price,
      kind: "price",
      name,
      detail: make
        ? "Add a sell price so a batch can show what this earns."
        : "Add a cost so you know what you pay for this.",
      href: `/items/${encodeURIComponent(id)}?edit=1`,
    });
  }
  if (!make && !hasVendor(item)) {
    rows.push({
      id: `vendor:${id}`,
      rank: DETAIL_RANK.vendor,
      kind: "vendor",
      name,
      detail: "Add the shop you buy this from.",
      href: `/items/${encodeURIComponent(id)}?edit=1`,
    });
  }
  return rows;
}

/**
 * Stock problems first, then missing details that block use.
 * Inactive items are left out. A zero quantity inside the goal is healthy.
 */
export function attentionItems({ items = [], inventory = [] } = {}) {
  const itemById = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (item?.id == null) continue;
    itemById.set(String(item.id), item);
  }
  const stockById = new Map();
  for (const row of Array.isArray(inventory) ? inventory : []) {
    if (row?.item_id == null) continue;
    stockById.set(String(row.item_id), row);
  }

  const rows = [];
  for (const id of new Set([...itemById.keys(), ...stockById.keys()])) {
    const item = itemById.get(id) ?? null;
    const stock = stockById.get(id) ?? null;
    if (item ? inactive(item) : inactive(stock)) continue;
    const name = displayName(item?.name ?? stock?.item_name, "Untitled");
    const make = isMakeItem(item ? item.make_or_buy : stock?.make_or_buy);
    if (stock) rows.push(...stockRows(id, name, make, stock));
    if (item) rows.push(...detailRows(id, name, make, item));
  }
  rows.sort(compareAttention);
  return rows;
}

export function attentionEmptyCopy({ rows, itemsLoaded, inventoryLoaded }) {
  if (Array.isArray(rows) && rows.length > 0) return "";
  if (itemsLoaded && inventoryLoaded) return "All stocked up. Nothing here needs a fix.";
  if (!itemsLoaded && !inventoryLoaded) {
    return "We couldn't check stock or item details. Refresh the page to try again.";
  }
  if (!inventoryLoaded) {
    return "Nothing looks unfinished on your items. Stock levels didn't load, so refresh to check what's on hand.";
  }
  return "Stock looks fine from here. Item details didn't load, so refresh if a unit, price, or vendor is still missing.";
}

export function attentionPartialNote({ rows, itemsLoaded, inventoryLoaded }) {
  if (!Array.isArray(rows) || rows.length === 0) return "";
  if (!inventoryLoaded) return "Stock levels didn't load. Refresh to check what's on hand.";
  if (!itemsLoaded) return "Item details didn't load. Refresh to check units, prices, and vendors.";
  return "";
}

/** Overflow of stock-only rows opens inventory. Mixed gaps open the catalog. */
export function attentionMoreHref(hidden) {
  const list = Array.isArray(hidden) ? hidden : [];
  if (list.length === 0) return "";
  const stockOnly = list.every((row) => row.rank <= STOCK_RANK.planned);
  return stockOnly ? "/items/inventory" : "/items";
}

function phaseTitle(phase) {
  const name = String(phase?.name ?? "").trim();
  if (!name) return "";
  const source = String(phase?.source_item_name ?? "").trim();
  return source ? `${source}: ${name}` : name;
}

function timeValue(...values) {
  for (const value of values) {
    if (value == null || value === "") continue;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export function describeBatch(batch) {
  const phases = Array.isArray(batch?.phases) ? batch.phases : [];
  const total = phases.length;
  const done = phases.filter(
    (phase) => phase?.status === "complete" || phase?.status === "skipped"
  ).length;
  const active = phases.find((phase) => phase?.status === "in_progress");
  const pending = phases.find(
    (phase) =>
      phase?.status !== "complete" &&
      phase?.status !== "skipped" &&
      phase?.status !== "in_progress"
  );
  const activeName = phaseTitle(active);
  const pendingName = phaseTitle(pending);
  let phase = "";
  if (activeName) phase = activeName;
  else if (pendingName) phase = `Next: ${pendingName}`;
  else if (total > 0 && done === total) phase = "All steps done";

  const unit = String(batch?.item_unit_of_measure ?? "").trim();
  const quantity =
    batch?.quantity == null || !Number.isFinite(Number(batch.quantity))
      ? ""
      : amount(batch.quantity, unit);
  const sku = String(batch?.sku ?? "").trim();

  return {
    id: batch?.id,
    href: `/batches/${encodeURIComponent(batch?.id)}`,
    title: isDeletedItemRecord(batch)
      ? batchItemDisplayName(batch)
      : displayName(batch?.item_name, sku || "Batch"),
    itemDeleted: isDeletedItemRecord(batch),
    meta: [sku, quantity].filter(Boolean).join(" · "),
    phase,
    progress: total > 0 ? `${done} of ${total} ${total === 1 ? "step" : "steps"}` : "",
    done,
    total,
    marks: phases.map((phase, index) => ({
      key: phase?.id != null ? String(phase.id) : `phase-${index}`,
      status: phase?.status || "pending",
    })),
    when: timeValue(batch?.end_date, batch?.updated_at, batch?.created_at),
  };
}

function byRecent(a, b) {
  return b.when - a.when;
}

/** In progress, then queued, then recently finished. Cancelled runs are left out. */
export function partitionBatches(batches) {
  const inProgress = [];
  const queued = [];
  const completed = [];
  for (const batch of Array.isArray(batches) ? batches : []) {
    const status = batch?.status || "planned";
    if (status === "cancelled") continue;
    const row = describeBatch(batch);
    if (status === "in_progress") inProgress.push(row);
    else if (status === "complete") completed.push(row);
    else if (status === "planned" || status === "pending") queued.push(row);
  }
  inProgress.sort(byRecent);
  queued.sort(byRecent);
  completed.sort(byRecent);
  return { inProgress, queued, completed };
}

export function batchesEmptyCopy(batchesLoaded, groups) {
  const count =
    (groups?.inProgress?.length ?? 0) +
    (groups?.queued?.length ?? 0) +
    (groups?.completed?.length ?? 0);
  if (count > 0) return "";
  if (!batchesLoaded) return "Batches didn't load. Refresh the page to try again.";
  return "";
}

function namedPhases(item) {
  if (!Array.isArray(item?.router_phases)) return null;
  return item.router_phases.filter((phase) => String(phase?.name ?? "").trim() !== "");
}

/**
 * Unfinished setup steps, in the shop's checklist order, then make items
 * that still have no production steps. A missing phase list on the payload
 * is unknown, so it is not treated as empty.
 */
export function todoItems({ items = [], checklist = [] } = {}) {
  const rows = [];
  for (const step of Array.isArray(checklist) ? checklist : []) {
    if (!step || step.done === true || typeof step.key !== "string" || step.key.trim() === "") {
      continue;
    }
    const guide = SETUP_GUIDE[step.key];
    const title = guide?.title || displayName(step.label, "Finish a setup step");
    rows.push({
      id: `setup:${step.key}`,
      kind: "setup",
      rank: 0,
      title,
      detail: guide?.action ? `${guide.action}.` : "Open this step and save it.",
      href: setupStepHref(step.key),
    });
  }

  const phaseTodos = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.id == null || inactive(item) || !isMakeItem(item.make_or_buy)) continue;
    const phases = namedPhases(item);
    if (phases == null || phases.length > 0) continue;
    phaseTodos.push({
      id: `phases:${item.id}`,
      kind: "phases",
      rank: 1,
      title: displayName(item.name, "Untitled"),
      detail: "Add the steps you repeat when you make this, or start from a saved router.",
      href: `/items/${encodeURIComponent(item.id)}?edit=1#edit-phases`,
    });
  }
  phaseTodos.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
  return [...rows, ...phaseTodos];
}

export function todosEmptyCopy({ rows, itemsLoaded, checklistLoaded }) {
  if (Array.isArray(rows) && rows.length > 0) return "";
  if (itemsLoaded && checklistLoaded) return "You're caught up. Nothing is waiting on you.";
  if (!itemsLoaded && !checklistLoaded) {
    return "We couldn't check what's left to do. Refresh the page to try again.";
  }
  if (!itemsLoaded) {
    return "Those first setup steps are done. Item details didn't load, so refresh to check for missing steps.";
  }
  return "Your items look ready. Setup status didn't load, so refresh to check those first steps.";
}

export function latestChangelogNote(entries) {
  const entry = Array.isArray(entries) ? entries[0] : null;
  if (!entry) return null;
  const lines = [...(entry.new ?? []), ...(entry.fixed ?? [])].filter(
    (line) => typeof line === "string" && line.trim() !== ""
  );
  return {
    version: entry.version,
    upcoming: entry.upcoming === true,
    title: entry.title,
    lines: lines.slice(0, 2),
    href: "/changelog",
  };
}

export function buildHomeModel({
  items = null,
  inventory = null,
  batches = null,
  checklist = null,
  changelog = null,
} = {}) {
  const itemsLoaded = Array.isArray(items);
  const inventoryLoaded = Array.isArray(inventory);
  const batchesLoaded = Array.isArray(batches);
  const checklistLoaded = Array.isArray(checklist);
  const attentionRows = attentionItems({
    items: itemsLoaded ? items : [],
    inventory: inventoryLoaded ? inventory : [],
  });
  const groups = partitionBatches(batchesLoaded ? batches : []);
  const todos = todoItems({
    items: itemsLoaded ? items : [],
    checklist: checklistLoaded ? checklist : [],
  });
  const attentionPreview = previewList(attentionRows, ATTENTION_PREVIEW);
  return {
    cards: HOME_CARD_ORDER,
    attention: {
      rows: attentionRows,
      shown: attentionPreview.shown,
      more: attentionPreview.more,
      moreHref: attentionMoreHref(attentionRows.slice(attentionPreview.shown.length)),
      empty: attentionEmptyCopy({
        rows: attentionRows,
        itemsLoaded,
        inventoryLoaded,
      }),
      note: attentionPartialNote({
        rows: attentionRows,
        itemsLoaded,
        inventoryLoaded,
      }),
    },
    batches: {
      inProgress: previewList(groups.inProgress, BATCH_ACTIVE_PREVIEW),
      queued: previewList(groups.queued, BATCH_QUEUED_PREVIEW),
      completed: previewList(groups.completed, BATCH_DONE_PREVIEW),
      empty: batchesEmptyCopy(batchesLoaded, groups),
      ready: batchesLoaded,
    },
    todos: {
      ...previewList(todos, TODO_PREVIEW),
      empty: todosEmptyCopy({ rows: todos, itemsLoaded, checklistLoaded }),
    },
    whatsNew: latestChangelogNote(changelog),
  };
}
