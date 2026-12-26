"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useMemo, useState } from "react";
import {
  CancelBatch,
  CompleteBatch,
  GetAllItems,
  GetBatchById,
  GetItemById,
  UpdateBatchPhase,
} from "@/app/api/apiHandler";
import BomTreeView from "@/components/BomTreeView";
import { BatchDataList } from "@/components/BatchDataFields";
import BatchPhaseTracker, { currentPhaseLabel } from "@/components/BatchPhaseTracker";
import BatchReceipt from "@/components/BatchReceipt";
import DeletedItemName from "@/components/DeletedItemName";
import { BatchDetailSkeleton } from "@/components/Skeleton";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { allocationQuantityUnit } from "@/lib/batchAllocation";
import { applyProgressSave } from "@/lib/batchProgress";
import { brutalChrome } from "@/lib/chrome";
import { batchItemHref, isDeletedItemRecord } from "@/lib/deletedItem";
import { HELP_LABELS, HELP_TEXT } from "@/lib/helpText";
import { SectionCard } from "@/app/items/[id]/components/ItemDetailChrome";

const STATUS_STYLES = {
  planned: "bg-nv-paper text-nv-ink/70",
  in_progress: "bg-nv-cyan",
  complete: "bg-nv-teal text-black",
  cancelled: "bg-red-600 text-white",
};

function statusLabel(status) {
  if (!status || status === "planned") return "pending";
  return status.replace("_", " ");
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function phasesReadyToComplete(phases) {
  if (!Array.isArray(phases) || phases.length === 0) return true;
  return phases.every(
    (phase) => phase.status === "complete" || phase.status === "skipped"
  );
}

export default function BatchDetailPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const { canWrite, impersonating } = useAuth();
  const toast = useToast();
  const [batch, setBatch] = useState(null);
  const [catalogItems, setCatalogItems] = useState([]);
  const [batchItem, setBatchItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(false);
  const [phaseError, setPhaseError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [completing, setCompleting] = useState(false);
  const [confirmingComplete, setConfirmingComplete] = useState(false);
  const [completeError, setCompleteError] = useState("");

  const [seenId, setSeenId] = useState(id);
  if (seenId !== id) {
    setSeenId(id);
    setLoading(true);
    setError("");
  }

  useEffect(() => {
    let cancelled = false;
    GetBatchById(id)
      .then((row) => {
        if (cancelled) return null;
        setBatch(row);
        return Promise.all([
          GetAllItems().catch(() => []),
          row?.item_id != null
            ? GetItemById(row.item_id).catch(() => null)
            : Promise.resolve(null),
        ]).then(([items, item]) => {
          if (cancelled) return;
          setCatalogItems(Array.isArray(items) ? items : []);
          setBatchItem(item && item.id ? item : null);
        });
      })
      .catch(() => {
        if (cancelled) return;
        setError("Batch not found.");
        setBatch(null);
        setCatalogItems([]);
        setBatchItem(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handlePhaseStatus = async (phaseId, status) => {
    setUpdating(true);
    setPhaseError("");
    const phaseName = (Array.isArray(batch?.phases) ? batch.phases : []).find(
      (phase) => String(phase.id) === String(phaseId)
    )?.name;
    const name = phaseName ? `“${phaseName}”` : "Phase";
    try {
      const updated = await UpdateBatchPhase(id, phaseId, status);
      setBatch(updated);
      const success =
        status === "skipped"
          ? `Cancelled ${name}.`
          : status === "complete"
            ? `Completed ${name}.`
            : status === "in_progress"
              ? `Started ${name}.`
              : status === "pending"
                ? `Reopened ${name}.`
                : `Updated ${name}.`;
      toast.success(success);
    } catch (err) {
      const message = err?.message || "Failed to update phase.";
      setPhaseError(message);
      toast.error(message);
    } finally {
      setUpdating(false);
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    setCancelError("");
    try {
      const updated = await CancelBatch(id);
      setBatch(updated);
      toast.success("Batch cancelled.");
      router.push("/batches");
    } catch (err) {
      const message = err?.message || "Failed to cancel batch.";
      setCancelError(message);
      toast.error(message);
      setCancelling(false);
      setConfirmingCancel(false);
    }
  };

  const handleComplete = async () => {
    setCompleting(true);
    setCompleteError("");
    try {
      const updated = await CompleteBatch(id);
      setBatch(updated);
      setConfirmingComplete(false);
      toast.success("Batch completed.");
    } catch (err) {
      const message = err?.message || "Failed to complete batch.";
      setCompleteError(message);
      toast.error(message);
      setConfirmingComplete(false);
    } finally {
      setCompleting(false);
    }
  };

  const phases = Array.isArray(batch?.phases) ? batch.phases : [];
  const phaseLabel = currentPhaseLabel(phases);
  const bomLines = Array.isArray(batchItem?.bom_items) ? batchItem.bom_items : [];
  const batchLocked =
    batch?.status === "complete" || batch?.status === "cancelled";
  const canCancel = canWrite && batch && !batchLocked;
  const canMasterComplete = canWrite && batch && !batchLocked;
  const readyToComplete = phasesReadyToComplete(phases);

  const itemById = useMemo(() => {
    const map = new Map();
    if (batchItem) map.set(String(batchItem.id), batchItem);
    for (const entry of catalogItems) {
      map.set(String(entry.id), entry);
    }
    return map;
  }, [batchItem, catalogItems]);

  const receiptComponents = useMemo(() => {
    const components = Array.isArray(batch?.components) ? batch.components : [];
    return components.map((component) => ({
      ...component,
      unit_of_measure: allocationQuantityUnit({
        batchStatus: batch?.status,
        recordedUnit: component.unit_of_measure,
        stockUnit:
          component.item_id != null
            ? itemById.get(String(component.item_id))?.unit_of_measure
            : undefined,
      }),
    }));
  }, [batch, itemById]);

  return (
    <div className="min-h-full min-w-0 max-w-full bg-nv-canvas px-4 py-6 text-nv-ink">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/batches"
          className="mb-4 inline-block border-brutal border-black bg-nv-paper px-3 py-1 text-[10px] font-black uppercase tracking-wide shadow-brutal-sm transition-transform hover:-translate-y-0.5"
        >
          ← Production
        </Link>

        {loading && <BatchDetailSkeleton />}

        {!loading && error && (
          <div className={`${brutalChrome} bg-nv-paper p-6`}>
            <p className="text-sm font-bold uppercase tracking-wide text-red-600">
              {error}
            </p>
          </div>
        )}

        {!loading && !error && batch && (
          <>
            <header className={`mb-6 ${brutalChrome} bg-nv-violet p-6 text-white`}>
              <p className="break-all font-mono text-xs font-bold uppercase tracking-widest text-white">
                {batch.sku || `Batch #${batch.id}`}
              </p>
              <h1 className="break-words text-3xl font-black uppercase leading-tight">
                <DeletedItemName
                  name={batch.item_name}
                  deleted={isDeletedItemRecord(batch)}
                />
              </h1>
              <div className="mt-3 flex flex-wrap gap-2">
                <span
                  className={`border-brutal-xs border-black px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${STATUS_STYLES[batch.status] ?? STATUS_STYLES.planned}`}
                >
                  {statusLabel(batch.status)}
                </span>
                <span className="border-brutal-xs border-black bg-nv-cyan px-2 py-0.5 text-[10px] font-black uppercase tracking-wide">
                  Qty {batch.quantity}
                  {batch.item_unit_of_measure
                    ? ` ${batch.item_unit_of_measure}`
                    : ""}
                </span>
                {batch.status === "complete" && (
                  <span className="border-brutal-xs border-black bg-nv-teal px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-black">
                    Locked · inventory posted
                  </span>
                )}
              </div>
              {phaseLabel && (
                <p className="mt-3 text-sm font-medium text-white/90">
                  {phaseLabel}
                </p>
              )}
            </header>

            <div className="mb-6 grid gap-6 lg:grid-cols-2">
              <SectionCard title="Batch data" accent="bg-nv-purple-dark">
                <BatchDataList
                  fields={[
                    {
                      label: "Item",
                      value: (
                        <DeletedItemName
                          name={batch.item_name}
                          deleted={isDeletedItemRecord(batch)}
                          className="flex-col items-end"
                        />
                      ),
                    },
                    {
                      label: "Item link",
                      value: batchItemHref(batch) ? (
                        <Link
                          href={batchItemHref(batch)}
                          className="text-nv-violet underline"
                        >
                          View item
                        </Link>
                      ) : (
                        <span className="font-medium text-nv-ink/55">Unavailable</span>
                      ),
                    },
                    { label: "SKU", value: batch.sku || "—" },
                    { label: "Quantity", value: batch.quantity },
                    { label: "Status", value: statusLabel(batch.status) },
                    { label: "Started", value: formatDate(batch.start_date) },
                    { label: "Completed", value: formatDate(batch.end_date) },
                    { label: "Created", value: formatDate(batch.created_at) },
                  ]}
                />
              </SectionCard>

              <SectionCard
                title="Batch Receipt"
                help={HELP_TEXT.batchReceipt}
                helpLabel={HELP_LABELS.batchReceipt}
                accent="bg-nv-green-dark"
              >
                <BatchReceipt
                  components={receiptComponents}
                  quantity={batch.quantity}
                  unitSell={batch.projected_unit_sell}
                  projectedCost={batch.projected_cost}
                />
              </SectionCard>
            </div>

            <div className="mb-6 grid gap-6 lg:grid-cols-2">
              <SectionCard title="Actions" accent="bg-nv-purple-dark">
                {canMasterComplete && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-medium text-nv-ink/60">
                      Master complete posts inventory (add finished qty, subtract
                      buy materials) and locks this batch so phases cannot be
                      reopened.
                    </p>
                    {!readyToComplete && (
                      <p className="text-[10px] font-bold uppercase tracking-wide text-nv-ink/55">
                        Finish or cancel every phase first.
                      </p>
                    )}
                    {completeError && (
                      <p className="text-[10px] font-bold uppercase tracking-wide text-red-600">
                        {completeError}
                      </p>
                    )}
                    {confirmingComplete ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmingComplete(false);
                            setCompleteError("");
                          }}
                          disabled={completing}
                          className="flex-1 border-brutal-xs border-black bg-nv-paper px-3 py-2 text-[10px] font-black uppercase tracking-wide disabled:opacity-40"
                        >
                          Go back
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleComplete()}
                          disabled={completing || updating || !readyToComplete}
                          className="flex-1 border-brutal-xs border-black bg-nv-teal px-3 py-2 text-[10px] font-black uppercase tracking-wide text-black disabled:opacity-40"
                        >
                          {completing ? "Completing…" : "Confirm"}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setCompleteError("");
                          setConfirmingCancel(false);
                          setConfirmingComplete(true);
                        }}
                        disabled={
                          completing ||
                          updating ||
                          cancelling ||
                          !readyToComplete
                        }
                        className="w-full border-brutal-xs border-black bg-nv-teal px-3 py-2 text-[10px] font-black uppercase tracking-wide text-black disabled:opacity-40"
                      >
                        Complete batch
                      </button>
                    )}
                  </div>
                )}

                {canCancel && (
                  <div
                    className={`space-y-2 ${canMasterComplete ? "mt-4 border-t border-black/10 pt-3" : ""}`}
                  >
                    {cancelError && (
                      <p className="text-[10px] font-bold uppercase tracking-wide text-red-600">
                        {cancelError}
                      </p>
                    )}
                    {confirmingCancel ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmingCancel(false);
                            setCancelError("");
                          }}
                          disabled={cancelling}
                          className="flex-1 border-brutal-xs border-black bg-nv-paper px-3 py-2 text-[10px] font-black uppercase tracking-wide disabled:opacity-40"
                        >
                          Go back
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCancel()}
                          disabled={cancelling || updating || completing}
                          className="flex-1 border-brutal-xs border-black bg-red-600 px-3 py-2 text-[10px] font-black uppercase tracking-wide text-white disabled:opacity-40"
                        >
                          {cancelling ? "Cancelling…" : "Confirm"}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelError("");
                          setConfirmingComplete(false);
                          setConfirmingCancel(true);
                        }}
                        disabled={cancelling || updating || completing}
                        className="w-full border-brutal-xs border-black bg-red-600 px-3 py-2 text-[10px] font-black uppercase tracking-wide text-white disabled:opacity-40"
                      >
                        Cancel batch
                      </button>
                    )}
                  </div>
                )}

                {!canMasterComplete && !canCancel && (
                  <p className="text-xs font-medium text-nv-ink/55">
                    No actions available for this batch.
                  </p>
                )}
              </SectionCard>

              <SectionCard
                title="BOM"
                help={HELP_TEXT.bom}
                helpLabel={HELP_LABELS.bom}
                accent="bg-nv-green-dark"
              >
                {bomLines.length > 0 ? (
                  <>
                    <p className="mb-3 text-[10px] font-medium text-nv-ink/60">
                      Totals for this batch, in a readable unit from the same
                      system as each line was entered. Expand make components
                      to see nested materials.
                    </p>
                    <BomTreeView
                      lines={bomLines}
                      itemById={itemById}
                      rootMultiplier={Number(batch.quantity) || 1}
                      tone="cyan"
                      parentItem={batchItem}
                    />
                  </>
                ) : (
                  <p className="text-xs font-medium text-nv-ink/55">
                    No recipe on this item. Components recorded at batch create
                    may still appear in needs history only.
                  </p>
                )}
              </SectionCard>
            </div>

            <SectionCard
              title="Production phases"
              help={HELP_TEXT.productionPhases}
              helpLabel={HELP_LABELS.productionPhases}
              accent="bg-nv-green-dark"
            >
              <p className="mb-3 text-[10px] font-medium text-nv-ink/60">
                Nested by item — make children first, then this item&apos;s own
                steps. Use Complete batch above when floor work is done.
              </p>
              {batch.status === "cancelled" && (
                <p className="mb-3 text-[10px] font-bold uppercase tracking-wide text-red-600">
                  This batch was cancelled. Phases are read-only.
                </p>
              )}
              {batch.status === "complete" && (
                <p className="mb-3 text-[10px] font-bold uppercase tracking-wide text-nv-ink/55">
                  This batch is locked. Phases cannot be reopened.
                </p>
              )}
              {phaseError && (
                <p className="mb-3 text-[10px] font-bold uppercase tracking-wide text-red-600">
                  {phaseError}
                </p>
              )}
              <BatchPhaseTracker
                tone="green"
                phases={phases}
                components={receiptComponents}
                batchId={batch.id}
                canEditProgress={Boolean(canWrite) && !impersonating && !batchLocked}
                onProgressSaved={(result) => {
                  setBatch((current) => applyProgressSave(current, result));
                }}
                updating={updating || batchLocked || !canWrite}
                onStatusChange={(phaseId, status) =>
                  void handlePhaseStatus(phaseId, status)
                }
              />
            </SectionCard>
          </>
        )}
      </div>
    </div>
  );
}
