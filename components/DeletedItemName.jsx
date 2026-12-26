import { DELETED_ITEM_LABEL, savedItemName } from "@/lib/deletedItem";

/** Calm note that the catalog item is gone. Works on light cards and the violet header. */
export function DeletedItemTag({ className = "" }) {
  return (
    <span
      className={`ml-1.5 inline-block shrink-0 whitespace-nowrap border border-black/20 bg-nv-paper px-1 py-px align-middle text-[10px] font-bold lowercase tracking-wide text-nv-ink/55 normal-case ${className}`.trim()}
    >
      (deleted)
    </span>
  );
}

/**
 * Saved item name as plain text. When the item was removed, add a muted
 * (deleted) tag and never turn the name into a catalog link.
 */
export default function DeletedItemName({
  name,
  deleted = false,
  fallback,
  className = "",
}) {
  const live = String(name ?? "").trim();
  const label = deleted
    ? savedItemName(name, fallback || DELETED_ITEM_LABEL)
    : live || fallback || "";

  return (
    <span className={`inline-flex min-w-0 max-w-full flex-wrap items-baseline ${className}`.trim()}>
      <span className="min-w-0 break-words">{label}</span>
      {deleted ? <DeletedItemTag /> : null}
    </span>
  );
}
