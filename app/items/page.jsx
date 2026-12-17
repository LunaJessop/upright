"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ClearAllFiltersButton, ListFilterField } from "@/components/ListFilterField";
import ItemPhotoThumb from "@/components/ItemPhotoThumb";
import { ItemListSkeleton, SkeletonBlock } from "@/components/Skeleton";
import SetupChecklist from "@/components/SetupChecklist";
import { GetAllItems, GetTags } from "@/app/api/apiHandler";
import { brutalChrome, controlClass, listClass, rowStripe } from "@/lib/chrome";
import { downloadCsv, rowsToCsv } from "@/lib/csv";
import { itemHasListPhoto } from "@/lib/itemPhoto";
import {
  ITEM_LIST_DEFAULTS,
  ITEM_LIST_FILTER_KEY,
  itemListFiltersActive,
  sanitizeItemListFilters,
} from "@/lib/listFilters";
import { formatMoney, isMakeItem, itemDisplayPrice } from "@/lib/pricing";
import { useRememberedListFilters } from "@/lib/useRememberedListFilters";

const ITEM_CSV_HEADERS = [
  "id",
  "name",
  "make_or_buy",
  "unit_of_measure",
  "vendor_name",
  "unit_cost",
  "unit_sell_price",
  "active",
  "tags",
  "created_at",
  "updated_at",
];

function catalogCountLabel(shown, total) {
  if (shown === total) {
    return `${shown} ${shown === 1 ? "item" : "items"}`;
  }
  return `${shown} of ${total} ${total === 1 ? "item" : "items"}`;
}

function exportItemsCsv(items) {
  const csv = rowsToCsv(ITEM_CSV_HEADERS, items, (row, header) => {
    if (header === "vendor_name") {
      return row.vendor_name ?? row.vendor?.name ?? "";
    }
    if (header === "tags") {
      return Array.isArray(row.tags)
        ? row.tags.map((tag) => tag.name).filter(Boolean).join("; ")
        : "";
    }
    if (header === "make_or_buy") {
      return isMakeItem(row.make_or_buy) ? "make" : "buy";
    }
    return row[header];
  });
  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsv(`upright-items-${stamp}.csv`, csv);
}

function ItemListRow({ item, index }) {
  const isMake = isMakeItem(item.make_or_buy);
  const price = formatMoney(itemDisplayPrice(item));
  const tags = Array.isArray(item.tags) ? item.tags : [];
  const unit = item.unit_of_measure ? String(item.unit_of_measure) : "";
  const priceLabel = isMake ? "Sell" : "Cost";
  const priceUnit =
    price !== "—" && unit
      ? `${price} / ${unit}`
      : price !== "—"
        ? price
        : unit
          ? unit
          : null;

  const showPhoto = itemHasListPhoto(item);

  return (
    <li>
      <Link
        href={`/items/${item.id}`}
        className={`block min-w-0 px-2.5 py-2 transition-colors hover:bg-nv-violet/20 sm:px-3 ${rowStripe(index)}`}
      >
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="truncate text-sm font-black uppercase leading-tight tracking-tight text-nv-ink">
                {item.name || "Untitled"}
              </h3>
              <span
                className={`px-2 py-px text-[10px] font-black uppercase tracking-wide ${
                  isMake ? "bg-nv-purple-dark" : "bg-nv-green-dark"
                }`}
              >
                {isMake ? "Make" : "Buy"}
              </span>
              <span
                className={`px-2 py-px text-[10px] font-black uppercase tracking-wide ${
                  item.active
                    ? "bg-nv-green-dark"
                    : "bg-black/10 text-nv-ink/50"
                }`}
              >
                {item.active ? "Active" : "Inactive"}
              </span>
              {tags.map((tag) => (
                <span
                  key={tag.id ?? tag.name}
                  className="border-brutal-xs border-black bg-nv-purple-dark px-1 py-px text-[8px] font-black uppercase tracking-wide"
                >
                  {tag.name}
                </span>
              ))}
            </div>

            {item.description?.trim() ? (
              <p className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-nv-ink/75">
                {item.description.trim()}
              </p>
            ) : null}
          </div>

          <div className="flex max-w-[50%] shrink-0 items-center justify-end gap-1.5 sm:max-w-[46%] sm:gap-2">
            <div className="flex min-w-0 flex-col items-end gap-1 text-right">
              {priceUnit ? (
                <>
                  <span className="text-[8px] font-black uppercase tracking-wide text-nv-ink/45">
                    {priceLabel}
                  </span>
                  <span className="break-words font-mono text-xs font-black tracking-tight text-nv-ink">
                    {priceUnit}
                  </span>
                </>
              ) : (
                <span className="font-mono text-[10px] font-bold text-nv-ink/35">
                  —
                </span>
              )}
            </div>
            {showPhoto ? <ItemPhotoThumb itemId={item.id} photo={item.photo} /> : null}
          </div>
        </div>
      </Link>
    </li>
  );
}

export default function ItemsPage() {
  const { canWrite, user, impersonating } = useAuth();
  const [items, setItems] = useState([]);
  const [tags, setTags] = useState([]);
  const [tagsStatus, setTagsStatus] = useState("loading");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const remembered = useRememberedListFilters({
    user,
    impersonating,
    baseKey: ITEM_LIST_FILTER_KEY,
    empty: ITEM_LIST_DEFAULTS,
    sanitize: sanitizeItemListFilters,
    refine: (filters) =>
      tagsStatus === "ready"
        ? sanitizeItemListFilters(filters, { tagIds: tags.map((tag) => tag.id) })
        : filters,
  });
  const { type: typeFilter, status: statusFilter, tag: tagFilter, query } = remembered.filters;
  const filtersActive = itemListFiltersActive(remembered.filters);
  const tagKnown = tags.some((tag) => String(tag.id) === tagFilter);
  const tagGate = tagFilter ? tagsStatus : "ready";

  const [seenTag, setSeenTag] = useState(tagFilter);
  if (seenTag !== tagFilter) {
    setSeenTag(tagFilter);
    setLoading(true);
    setError("");
  }

  useEffect(() => {
    let cancelled = false;
    GetTags()
      .then((rows) => {
        if (cancelled) return;
        setTags(Array.isArray(rows) ? rows : []);
        setTagsStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setTags([]);
        setTagsStatus("failed");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!remembered.ready || tagGate === "loading") return undefined;
    let cancelled = false;
    GetAllItems(tagFilter ? { tagId: tagFilter } : {})
      .then((rows) => {
        if (cancelled) return;
        setItems(Array.isArray(rows) ? rows : []);
        setError("");
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load items.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [remembered.ready, tagGate, tagFilter]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        if (typeFilter === "make" && !isMakeItem(item.make_or_buy)) return false;
        if (typeFilter === "buy" && isMakeItem(item.make_or_buy)) return false;
        if (statusFilter === "active" && !item.active) return false;
        if (statusFilter === "inactive" && item.active) return false;
        if (!q) return true;

        const haystack = [
          item.name,
          item.description,
          item.sku,
          item.vendor_name,
          item.unit_of_measure,
          ...(Array.isArray(item.tags) ? item.tags.map((tag) => tag.name) : []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return haystack.includes(q);
      })
      .sort((a, b) =>
        String(a.name ?? "").localeCompare(String(b.name ?? ""), undefined, {
          sensitivity: "base",
        })
      );
  }, [items, query, typeFilter, statusFilter]);

  return (
    <div className="min-h-full min-w-0 max-w-full bg-nv-canvas px-4 py-6 text-nv-ink">
      <div className="mx-auto w-full max-w-none">
        <header className={`mb-4 ${brutalChrome} bg-nv-violet p-5 text-white`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-white">
                Items
              </p>
              <h1 className="break-words text-3xl font-black uppercase leading-tight">
                All items
              </h1>
              <p className="mt-2 text-sm font-medium text-white/90">
                Parts, materials, and finished goods in your catalog.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportItemsCsv(filteredItems)}
                disabled={loading || filteredItems.length === 0}
                className="border-brutal-xs border-black bg-nv-paper px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-black transition-colors hover:bg-nv-cyan/30 disabled:opacity-40"
              >
                Export CSV
              </button>
              {canWrite ? (
                <Link
                  href="/items/new-item"
                  className="border-brutal-xs border-black bg-nv-cyan px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-black transition-colors hover:bg-nv-cyan/80"
                >
                  Add item
                </Link>
              ) : null}
            </div>
          </div>
        </header>

        <SetupChecklist surface="link" />

        <section className={`${brutalChrome} bg-nv-paper`}>
          <div className="space-y-3 border-b-brutal-xs border-black bg-nv-grey p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex flex-wrap items-center gap-2 text-sm font-black uppercase tracking-wide">
                <span>Catalog</span>
                {loading ? (
                  <SkeletonBlock className="inline-block h-5 w-16 border border-black" />
                ) : (
                  <span className="border border-black bg-nv-paper px-1.5 py-0.5 font-mono text-[10px] font-bold normal-case tracking-normal text-nv-ink/70">
                    {catalogCountLabel(filteredItems.length, items.length)}
                  </span>
                )}
              </h2>
              {filtersActive ? <ClearAllFiltersButton onClear={remembered.reset} /> : null}
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <ListFilterField
                id="items-filter-search"
                label="Search"
                active={query.trim() !== ""}
                onClear={() => remembered.update({ query: "" })}
                className="sm:col-span-2 lg:col-span-1"
              >
                <input
                  id="items-filter-search"
                  type="search"
                  value={query}
                  maxLength={200}
                  onChange={(e) => remembered.update({ query: e.target.value })}
                  placeholder="Name, tag, SKU…"
                  className={`w-full [&::-webkit-search-cancel-button]:hidden ${controlClass}`}
                />
              </ListFilterField>
              <ListFilterField
                id="items-filter-type"
                label="Type"
                active={typeFilter !== ITEM_LIST_DEFAULTS.type}
                onClear={() => remembered.update({ type: ITEM_LIST_DEFAULTS.type })}
              >
                <select
                  id="items-filter-type"
                  value={typeFilter}
                  onChange={(e) => remembered.update({ type: e.target.value })}
                  className={`w-full cursor-pointer ${controlClass}`}
                >
                  <option value="all">All</option>
                  <option value="make">Make</option>
                  <option value="buy">Buy</option>
                </select>
              </ListFilterField>
              <ListFilterField
                id="items-filter-status"
                label="Status"
                active={statusFilter !== ITEM_LIST_DEFAULTS.status}
                onClear={() => remembered.update({ status: ITEM_LIST_DEFAULTS.status })}
              >
                <select
                  id="items-filter-status"
                  value={statusFilter}
                  onChange={(e) => remembered.update({ status: e.target.value })}
                  className={`w-full cursor-pointer ${controlClass}`}
                >
                  <option value="all">All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </ListFilterField>
              <ListFilterField
                id="items-filter-tag"
                label="Tag"
                active={tagFilter !== ""}
                onClear={() => remembered.update({ tag: "" })}
              >
                <select
                  id="items-filter-tag"
                  value={tagFilter}
                  onChange={(e) => remembered.update({ tag: e.target.value })}
                  className={`w-full cursor-pointer ${controlClass}`}
                >
                  <option value="">All tags</option>
                  {tagFilter && !tagKnown ? (
                    <option value={tagFilter}>Saved tag</option>
                  ) : null}
                  {tags.map((tag) => (
                    <option key={tag.id} value={String(tag.id)}>
                      {tag.name}
                    </option>
                  ))}
                </select>
              </ListFilterField>
            </div>
          </div>

          <div className="">
            {loading && <ItemListSkeleton />}

            {error && (
              <p className="text-xs font-bold uppercase tracking-wide text-red-600">
                {error}
              </p>
            )}

            {!loading && !error && filteredItems.length === 0 && (
              <p className="text-xs font-medium text-nv-ink/55">
                {items.length === 0
                  ? tagFilter
                    ? "No items with that tag."
                    : `No items yet.${canWrite ? " Use Add item to create entries." : ""}`
                  : "No items match these filters."}
              </p>
            )}

            {!loading && !error && filteredItems.length > 0 && (
              <ul className={`${listClass} border-t border-black/10`}>
                {filteredItems.map((item, index) => (
                  <ItemListRow key={item.id} item={item} index={index}/>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
