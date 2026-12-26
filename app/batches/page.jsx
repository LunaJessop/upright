"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CreateBatch, GetAllBatches, GetAllItems } from "@/app/api/apiHandler";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import DeletedItemName from "@/components/DeletedItemName";
import { groupPhasesByItem } from "@/components/BatchPhaseTracker";
import BomTreeView from "@/components/BomTreeView";
import { ClearAllFiltersButton, ListFilterField } from "@/components/ListFilterField";
import { BatchListSkeleton, SkeletonBlock } from "@/components/Skeleton";
import { brutalChrome, controlClass, listClass, rowStripe } from "@/lib/chrome";
import { sortByText } from "@/lib/optionOrder";
import { downloadCsv, rowsToCsv } from "@/lib/csv";
import {
  BATCH_LIST_DEFAULTS,
  BATCH_LIST_FILTER_KEY,
  BATCH_STATUS_OPTIONS,
  batchListFiltersActive,
  batchMatchesListFilter,
  sanitizeBatchListFilters,
} from "@/lib/listFilters";
import { isDeletedItemRecord } from "@/lib/deletedItem";
import { formatMargin, formatMoney } from "@/lib/pricing";
import { searchRequestsNewBatch } from "@/lib/onboarding";
import { useRememberedListFilters } from "@/lib/useRememberedListFilters";

function subscribeWalkthroughSearch() {
  return () => {};
}

function readNewBatchRequest() {
  return searchRequestsNewBatch(window.location.search);
}

const inputClass = `w-full ${controlClass}`;
const labelClass = "text-[10px] font-black uppercase tracking-wide";

const STATUS_STYLES = {
  planned: "bg-nv-paper text-nv-ink/70",
  in_progress: "bg-nv-purple-dark",
  complete: "bg-nv-green-dark",
  cancelled: "bg-red-600",
};

function statusLabel(status) {
  if (!status || status === "planned") return "pending";
  return status.replace("_", " ");
}

function batchCountLabel(count) {
  return `${count} ${count === 1 ? "batch" : "batches"}`;
}

const BATCH_CSV_HEADERS = [
  "id",
  "sku",
  "item_id",
  "item_name",
  "quantity",
  "unit_of_measure",
  "status",
  "start_date",
  "end_date",
  "created_at",
  "phases",
];

function exportBatchesCsv(batches) {
  const csv = rowsToCsv(BATCH_CSV_HEADERS, batches, (row, header) => {
    if (header === "unit_of_measure") return row.item_unit_of_measure ?? "";
    if (header === "status") return statusLabel(row.status);
    if (header === "phases") {
      const phases = Array.isArray(row.phases) ? row.phases : [];
      return phases
        .map((p) => `${p.name}:${p.status}`)
        .join("; ");
    }
    return row[header];
  });
  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsv(`upright-batches-${stamp}.csv`, csv);
}

function PhaseStrip({ phases }) {
  const groups = groupPhasesByItem(phases);
  if (groups.length === 0) return null;

  return (
    <div className="mt-1.5 space-y-0.5">
      {groups.map((group) => (
        <div
          key={group.key}
          className="flex flex-wrap items-center gap-0.5"
        >
          <span className="border-brutal-xs border-black bg-nv-purple-dark px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide">
            {group.name}
          </span>
          {group.phases.map((phase) => (
            <span
              key={phase.id}
              className={`border-brutal-xs border-black px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide ${
                phase.status === "complete"
                  ? "bg-nv-green-dark"
                  : phase.status === "in_progress"
                    ? "bg-nv-purple-dark"
                    : phase.status === "skipped"
                      ? "bg-red-600"
                      : "bg-nv-paper text-nv-ink/70"
              }`}
            >
              {phase.name}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

export default function BatchesPage() {
  const { canWrite, user, impersonating } = useAuth();
  const toast = useToast();
  const remembered = useRememberedListFilters({
    user,
    impersonating,
    baseKey: BATCH_LIST_FILTER_KEY,
    empty: BATCH_LIST_DEFAULTS,
    sanitize: sanitizeBatchListFilters,
  });
  const [batches, setBatches] = useState([]);
  const [catalogItems, setCatalogItems] = useState([]);
  const [makeItems, setMakeItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestedNewBatch = useSyncExternalStore(
    subscribeWalkthroughSearch,
    readNewBatchRequest,
    () => false
  );
  const [panelChoice, setPanelChoice] = useState(null);
  const panelOpen = panelChoice === null ? requestedNewBatch && canWrite : panelChoice;
  const [selectedItemId, setSelectedItemId] = useState("");
  const [sku, setSku] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [highlightedBatchId, setHighlightedBatchId] = useState(null);

  const { status: statusFilter, query } = remembered.filters;
  const filtersActive = batchListFiltersActive(remembered.filters);
  const queueLoading = loading || !remembered.ready;
  const visibleBatches = useMemo(
    () =>
      batches.filter((batch) =>
        batchMatchesListFilter(batch, { status: statusFilter, query })
      ),
    [batches, statusFilter, query]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.all([GetAllBatches(), GetAllItems()])
      .then(([batchRows, itemRows]) => {
        if (cancelled) return;
        setBatches(Array.isArray(batchRows) ? batchRows : []);
        const items = Array.isArray(itemRows) ? itemRows : [];
        setCatalogItems(items);
        setMakeItems(
          items.filter(
            (item) =>
              item.make_or_buy === "make" ||
              item.make_or_buy === true ||
              item.make_or_buy === "true"
          )
        );
        setError("");
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load production queue.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const itemById = useMemo(() => {
    const map = new Map();
    for (const entry of catalogItems) {
      map.set(String(entry.id), entry);
    }
    return map;
  }, [catalogItems]);

  const selectedItem = itemById.get(String(selectedItemId)) ?? null;

  const dismissPanel = () => {
    setPanelChoice(false);
  };

  const cancelPanel = () => {
    setPanelChoice(false);
    setCreateError("");
    setSelectedItemId("");
    setSku("");
    setQuantity("1");
  };

  useEffect(() => {
    if (highlightedBatchId == null) return;
    document
      .querySelector(`[data-batch-row="${highlightedBatchId}"]`)
      ?.scrollIntoView({ block: "nearest" });
    const timer = window.setTimeout(() => setHighlightedBatchId(null), 2500);
    return () => window.clearTimeout(timer);
  }, [highlightedBatchId]);

  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (event) => {
      if (event.key === "Escape") setPanelChoice(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const qty = Number(quantity);
    const itemId = Number(selectedItemId);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      const message = "Select a make item.";
      setCreateError(message);
      toast.error(message);
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      const message = "Quantity must be greater than zero.";
      setCreateError(message);
      toast.error(message);
      return;
    }
    if (!sku.trim()) {
      const message = "SKU is required.";
      setCreateError(message);
      toast.error(message);
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const batch = await CreateBatch({
        item_id: itemId,
        quantity: qty,
        sku: sku.trim(),
      });
      toast.success("Batch created.");
      setPanelChoice(false);
      setCreateError("");
      setSelectedItemId("");
      setSku("");
      setQuantity("1");
      setHighlightedBatchId(batch.id);
      const batchRows = await GetAllBatches();
      setBatches(Array.isArray(batchRows) ? batchRows : []);
    } catch (err) {
      const message = err?.message || "Failed to create batch.";
      setCreateError(message);
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="relative min-h-full min-w-0 max-w-full bg-nv-canvas px-4 py-6 text-nv-ink">
      <div className="mx-auto max-w-3xl">
        <header className={`mb-6 ${brutalChrome} bg-nv-violet p-6 text-white`}>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-white">
            Production
          </p>
          <h1 className="break-words text-3xl font-black uppercase leading-tight">
            Production
          </h1>
          <p className="mt-2 text-sm font-medium text-white/90">
            Track batch progress across the floor — open a card to run phases.
          </p>
        </header>

        <section className={`${brutalChrome} bg-nv-paper`}>
          <header className="flex flex-wrap items-center justify-between gap-2 border-b-brutal-xs border-black bg-nv-purple-dark px-3 py-1.5">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-black uppercase tracking-wide">
                Queue
              </h2>
              <span className="text-[10px] font-black uppercase tracking-wide">
                {queueLoading ? (
                  <SkeletonBlock className="inline-block h-3 w-16" />
                ) : filtersActive ? (
                  `${visibleBatches.length} of ${batches.length} ${
                    batches.length === 1 ? "batch" : "batches"
                  }`
                ) : (
                  batchCountLabel(visibleBatches.length)
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {filtersActive ? <ClearAllFiltersButton onClear={remembered.reset} /> : null}
              <button
                type="button"
                onClick={() => exportBatchesCsv(batches)}
                disabled={loading || batches.length === 0}
                className="border-brutal-xs border-black bg-nv-paper px-2 py-1 text-[10px] font-black uppercase tracking-wide disabled:opacity-40"
              >
                Export CSV
              </button>
              {canWrite ? (
                <button
                  type="button"
                  onClick={() => setPanelChoice(true)}
                  aria-label="New batch"
                  title="New batch"
                  className="inline-flex h-7 w-7 items-center justify-center border-brutal-xs border-black bg-nv-cyan text-black text-sm font-black leading-none"
                >
                  +
                </button>
              ) : null}
            </div>
          </header>

          <div className="border-b-brutal-xs border-black bg-nv-grey p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <ListFilterField
                id="batches-filter-search"
                label="Search"
                active={query.trim() !== ""}
                onClear={() => remembered.update({ query: "" })}
              >
                <input
                  id="batches-filter-search"
                  type="search"
                  value={query}
                  maxLength={200}
                  onChange={(event) => remembered.update({ query: event.target.value })}
                  placeholder="SKU or item…"
                  className={`w-full [&::-webkit-search-cancel-button]:hidden ${controlClass}`}
                />
              </ListFilterField>
              <ListFilterField
                id="batches-filter-status"
                label="Status"
                active={statusFilter !== BATCH_LIST_DEFAULTS.status}
                onClear={() => remembered.update({ status: BATCH_LIST_DEFAULTS.status })}
              >
                <select
                  id="batches-filter-status"
                  value={statusFilter}
                  onChange={(event) => remembered.update({ status: event.target.value })}
                  className={`w-full cursor-pointer ${controlClass}`}
                >
                  {BATCH_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </ListFilterField>
            </div>
          </div>

          <div className="md:max-h-[60vh] md:overflow-y-auto">
            {!error && (queueLoading || visibleBatches.length > 0) && (
              <div className="z-10 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 border-b border-black/10 bg-nv-paper px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-nv-ink/55 md:sticky md:top-0">
                <span>Batch</span>
                <span>Status</span>
                <span className="text-right">Qty</span>
              </div>
            )}
            {queueLoading && !error && <BatchListSkeleton />}
            {error && (
              <p className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-red-600">
                {error}
              </p>
            )}
            {!queueLoading && !error && visibleBatches.length === 0 && (
              <p className="px-3 py-2 text-xs font-medium text-nv-ink/55">
                {filtersActive
                  ? "No batches match these filters."
                  : `No batches in the queue.${canWrite ? " Use + to start one." : ""}`}
              </p>
            )}
            {!queueLoading && !error && visibleBatches.length > 0 && (
              <ul className={listClass}>
                {visibleBatches.map((batch, index) => {
                  const unit = batch.item_unit_of_measure
                    ? ` ${batch.item_unit_of_measure}`
                    : "";
                  const highlighted =
                    highlightedBatchId != null &&
                    String(batch.id) === String(highlightedBatchId);
                  return (
                    <li key={batch.id} data-batch-row={batch.id}>
                      <Link
                        href={`/batches/${batch.id}`}
                        className={`block px-3 py-2 transition-colors hover:bg-nv-lavender/30 ${rowStripe(index, "lavender")}`}
                        style={
                          highlighted
                            ? { backgroundColor: "var(--nv-purple-muted)" }
                            : undefined
                        }
                      >
                        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-2">
                          <p className="min-w-0 text-sm leading-snug">
                            <span className="break-all font-mono font-black">
                              {batch.sku || `Batch ${batch.id}`}
                            </span>
                            <span className="font-black text-nv-ink/40">
                              {" "}
                              -{" "}
                            </span>
                            <DeletedItemName
                              name={batch.item_name}
                              deleted={isDeletedItemRecord(batch)}
                              className="font-medium text-nv-ink/80"
                            />
                          </p>
                          <span
                            className={`shrink-0 border border-black px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide ${STATUS_STYLES[batch.status] ?? STATUS_STYLES.planned}`}
                          >
                            {statusLabel(batch.status)}
                          </span>
                          <span className="text-right font-mono text-[10px] font-black">
                            {batch.quantity}
                            {unit}
                          </span>
                        </div>

                        <PhaseStrip phases={batch.phases} />

                        {batch.projected_profit != null ||
                        batch.projected_margin != null ? (
                          <p className="mt-1 font-mono text-[10px] font-black text-nv-ink/70">
                            {formatMoney(batch.projected_profit)}
                            {batch.projected_margin != null
                              ? ` · ${formatMargin(batch.projected_margin)}`
                              : ""}
                          </p>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {panelOpen && canWrite && (
        <>
          <button
            type="button"
            aria-label="Close new batch panel"
            className="fixed inset-0 z-40 bg-black/40"
            onClick={dismissPanel}
          />
          <div
            className={`fixed left-3 right-3 top-[12vh] z-50 mx-auto flex max-h-[76vh] w-auto max-w-lg flex-col ${brutalChrome} bg-nv-paper sm:left-6 sm:right-6`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-batch-title"
          >
            <header className="flex items-center justify-between gap-2 border-b-brutal-xs border-black bg-nv-green-dark px-3 py-2">
              <h2
                id="new-batch-title"
                className="text-sm font-black uppercase tracking-wide"
              >
                New batch
              </h2>
              <button
                type="button"
                onClick={dismissPanel}
                aria-label="Close"
                className="border-brutal-xs border-black bg-nv-paper px-2 py-0.5 text-[10px] font-black uppercase tracking-wide"
              >
                Close
              </button>
            </header>
            <form
              onSubmit={(e) => void handleCreate(e)}
              className="flex flex-1 flex-col gap-3 overflow-y-auto p-4"
            >
              <label className="block space-y-1">
                <span className={labelClass}>Make item</span>
                <select
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  className={`${inputClass} cursor-pointer`}
                >
                  <option value="">Select item</option>
                  {sortByText(makeItems, (item) => item.name).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className={labelClass}>SKU</span>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="Lot / batch number"
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1">
                <span className={labelClass}>Quantity</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className={inputClass}
                />
              </label>
              {createError && (
                <p className="text-[10px] font-bold uppercase tracking-wide text-red-600">
                  {createError}
                </p>
              )}
              {makeItems.length === 0 && (
                <p className="text-[10px] font-medium text-nv-ink/55">
                  No make items yet. Create one under Items first.
                </p>
              )}
              {selectedItem &&
                Array.isArray(selectedItem.bom_items) &&
                selectedItem.bom_items.length > 0 &&
                Number(quantity) > 0 && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-medium text-nv-ink/55">
                      Batch preview — totals for this quantity.
                    </p>
                    <BomTreeView
                      lines={selectedItem.bom_items}
                      itemById={itemById}
                      rootMultiplier={Number(quantity) || 1}
                      parentItem={selectedItem}
                    />
                  </div>
                )}
              <div className="mt-auto flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={cancelPanel}
                  disabled={creating}
                  className="border-brutal-xs border-black bg-nv-paper px-4 py-2 text-[10px] font-black uppercase tracking-wide disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || makeItems.length === 0}
                  className="border-brutal-xs border-black bg-nv-violet px-4 py-2 text-[10px] font-black uppercase tracking-wide text-white disabled:opacity-40"
                >
                  {creating ? "Creating…" : "Create batch"}
                </button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
