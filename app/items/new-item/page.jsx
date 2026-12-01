"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import BrutalSwitch from "@/components/BrutalSwitch";
import HelpIcon from "@/components/HelpIcon";
import BomRecipeEditor from "@/components/BomRecipeEditor";
import ItemPhotoField from "@/components/ItemPhotoField";
import RouterPhaseEditor from "@/components/RouterPhaseEditor";
import TagPicker from "@/components/TagPicker";
import UnitOfMeasureSelect from "@/components/UnitOfMeasureSelect";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { CreateItem, GetAllItems, GetRouterPhaseTemplates, GetRouters, GetTags, GetVendors, UploadItemPhoto } from "@/app/api/apiHandler";
import { isCrossKindUnitChange, scaleRecipeQuantities } from "@/lib/itemUnitChange";
import {
  removeTagById,
  removeTagFromItems,
  renameTagInList,
  renameTagOnItems,
  tagsForSave,
  upsertTagCatalog,
} from "@/lib/tagCreate";

import { brutalChrome, controlClass, listClass, rowStripe } from "@/lib/chrome";
import { HELP_LABELS, HELP_TEXT } from "@/lib/helpText";
import { sortByText } from "@/lib/optionOrder";
import { phaseIdForPayload } from "@/lib/recipePhase";
import {
  initialPhotoStage,
  photoFailureDestination,
  PHOTO_SAVED_UPLOAD_FAILED,
  stageFromQueuedItem,
  submitQueuedItems,
  withStagedPhoto,
} from "@/lib/itemPhoto";
import { searchRequestsMakeItem } from "@/lib/onboarding";
import { routerRecordId, startItemFromRouter, withSourceRouter } from "@/lib/routerApply";

function subscribeWalkthroughSearch() {
  return () => {};
}

function readMakeRequest() {
  return searchRequestsMakeItem(window.location.search);
}

const inputClass = `w-full ${controlClass} placeholder:text-black/40`;
const labelClass = "text-[10px] font-black uppercase tracking-wide";

const UNSET_SELECT = "__unset__";

const INITIAL_FORM = {
  name: "",
  description: "",
  makeOrBuy: false,
  unitOfMeasure: UNSET_SELECT,
  defaultUnitPrice: "",
  unitCost: "",
  unitSellPrice: "",
  active: true,
  vendor: UNSET_SELECT,
  bomLines: [],
  routerPhases: [],
  tags: [],
  sourceRouterId: null,
  sourceRouterName: "",
};

function FreeInput({
  title,
  value,
  setValue,
  type = "text",
  inputMode,
  placeholder,
  className = "",
}) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className={labelClass}>{title}</span>
      <input
        type={type}
        inputMode={inputMode}
        placeholder={placeholder ?? title}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className={inputClass}
      />
    </label>
  );
}

function TextAreaInput({ title, value, setValue, rows = 2, className = "" }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className={labelClass}>{title}</span>
      <textarea
        placeholder={title}
        value={value}
        rows={rows}
        onChange={(e) => setValue(e.target.value)}
        className={`${inputClass} resize-none`}
      />
    </label>
  );
}

function DropdownInput({ title, value, setValue, options, className = "" }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className={labelClass}>{title}</span>
      <select
        className={`${inputClass} cursor-pointer`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value={UNSET_SELECT} disabled hidden>
          Select {title.toLowerCase()}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function formToItem(form, id, vendors = []) {
  const isMake = form.makeOrBuy === true;
  const vendorId =
    isMake || form.vendor === UNSET_SELECT ? null : Number(form.vendor);
  const vendorMatch = vendors.find((v) => Number(v.id) === vendorId);
  const item = {
    id,
    name: form.name,
    sku: null,
    description: form.description,
    make_or_buy: isMake ? "make" : "buy",
    unit_of_measure: form.unitOfMeasure === UNSET_SELECT ? "" : form.unitOfMeasure,
    unit_cost: isMake ? null : form.unitCost.trim() || null,
    unit_sell_price: isMake ? form.unitSellPrice.trim() || null : null,
    default_unit_price: isMake
      ? form.unitSellPrice.trim() || null
      : form.unitCost.trim() || null,
    active: form.active,
    vendor: vendorId,
    vendor_name: vendorMatch?.name ?? null,
    bom_items: isMake
      ? form.bomLines.map((line) => ({
          component_item_id: Number(line.itemId),
          quantity: line.quantity,
          unit_of_measure: line.unitOfMeasure || null,
          phase_id: phaseIdForPayload(line.phaseId),
        }))
      : [],
    router_phases: isMake
      ? form.routerPhases
          .filter((phase) => phase.name.trim() !== "")
          .map((phase, index) => ({
            sequence: index + 1,
            name: phase.name.trim(),
            description: phase.description.trim(),
            estimated_minutes:
              phase.estimated_minutes.trim() === ""
                ? null
                : phase.estimated_minutes.trim(),
          }))
      : [],
    tags: tagsForSave(form.tags),
  };
  const withRouter = isMake ? withSourceRouter(item, form.sourceRouterId) : item;
  const queued = !isMake || !form.sourceRouterName
    ? withRouter
    : { ...withRouter, source_router_name: form.sourceRouterName };
  return withStagedPhoto(queued, form.photoStage);
}

function isQueuedItemMake(item) {
  return (
    item.make_or_buy === "make" ||
    item.make_or_buy === true ||
    item.make_or_buy === "true"
  );
}

function formatQueuePrice(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return value ? String(value) : "—";
  return number.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function QueuedItemDetails({ item, isSelected, onSelect }) {
  const isMake = isQueuedItemMake(item);
  const bomCount = Array.isArray(item.bom_items) ? item.bom_items.length : 0;
  const phaseCount = Array.isArray(item.router_phases) ? item.router_phases.length : 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="min-w-0 flex-1 text-left"
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-black">{item.name}</p>
        <span
          className={`border-brutal-xs border-black px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ${
            isMake ? "bg-nv-purple-dark" : "bg-nv-green-dark"
          }`}
        >
          {isMake ? "Make" : "Buy"}
        </span>
        <span
          className={`border-brutal-xs border-black px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ${
            item.active ? "bg-nv-green-dark" : "bg-black/10 text-nv-ink/50"
          }`}
        >
          {item.active ? "Active" : "Inactive"}
        </span>
        {isSelected && (
          <span className="text-[9px] font-black uppercase tracking-wide text-nv-violet">
            Editing
          </span>
        )}
      </div>

      <p className="mt-1 text-[10px] font-semibold text-nv-ink/70">
        {item.unit_of_measure || "No unit"}
        {" · "}
        {formatQueuePrice(
          isMake
            ? item.unit_sell_price ?? item.default_unit_price
            : item.unit_cost ?? item.default_unit_price
        )}
        {isMake ? " sell" : " cost"}
      </p>

      {!isMake && item.vendor_name && (
        <p className="mt-0.5 text-[10px] font-medium text-nv-ink/55">
          {item.vendor_name}
        </p>
      )}
      {!isMake && !item.vendor_name && item.vendor != null && (
        <p className="mt-0.5 text-[10px] font-medium text-nv-ink/55">
          Vendor #{item.vendor}
        </p>
      )}

      {isMake && (
        <p className="mt-0.5 text-[10px] font-medium text-nv-ink/55">
          {bomCount} BOM component{bomCount === 1 ? "" : "s"}
          {" · "}
          {phaseCount} router phase{phaseCount === 1 ? "" : "s"}
        </p>
      )}

      {Array.isArray(item.tags) && item.tags.length > 0 && (
        <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-nv-ink/55">
          {item.tags.map((tag) => tag.name).filter(Boolean).join(" · ")}
        </p>
      )}

      {item.description?.trim() && (
        <p className="mt-1 line-clamp-2 text-[10px] font-medium leading-snug text-nv-ink/50">
          {item.description.trim()}
        </p>
      )}
      {item.stagedPhoto ? (
        <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-nv-ink/55">
          Photo attached
        </p>
      ) : null}
    </button>
  );
}

function queuedItemToFormFields(item, bomLineIdRef, routerPhaseIdRef) {
  const isMake = isQueuedItemMake(item);

  const bomLines = Array.isArray(item.bom_items)
    ? item.bom_items.map((line) => {
        const lineId = bomLineIdRef.current;
        bomLineIdRef.current += 1;
        return {
          id: lineId,
          itemId: String(line.component_item_id),
          quantity: String(line.quantity ?? "1"),
          unitOfMeasure: line.unit_of_measure ?? "",
          phaseId: line.phase_id == null || line.phase_id === "" ? "" : String(line.phase_id),
          phaseName: line.phase_name == null ? "" : String(line.phase_name),
        };
      })
    : [];

  const routerPhases = Array.isArray(item.router_phases)
    ? item.router_phases.map((phase, index) => {
        const phaseId = routerPhaseIdRef.current;
        routerPhaseIdRef.current += 1;
        return {
          id: phaseId,
          sequence: phase.sequence ?? index + 1,
          name: phase.name ?? "",
          description: phase.description ?? "",
          estimated_minutes:
            phase.estimated_minutes == null ? "" : String(phase.estimated_minutes),
        };
      })
    : [];

  return {
    name: item.name ?? "",
    description: item.description ?? "",
    makeOrBuy: isMake,
    unitOfMeasure: item.unit_of_measure || UNSET_SELECT,
    defaultUnitPrice:
      item.default_unit_price == null ? "" : String(item.default_unit_price),
    unitCost:
      item.unit_cost != null
        ? String(item.unit_cost)
        : !isMake && item.default_unit_price != null
          ? String(item.default_unit_price)
          : "",
    unitSellPrice:
      item.unit_sell_price != null
        ? String(item.unit_sell_price)
        : isMake && item.default_unit_price != null
          ? String(item.default_unit_price)
          : "",
    active: item.active !== false,
    vendor: item.vendor == null ? UNSET_SELECT : String(item.vendor),
    bomLines,
    routerPhases,
    sourceRouterId: routerRecordId(item.source_router_id),
    sourceRouterName:
      typeof item.source_router_name === "string" ? item.source_router_name : "",
    tags: Array.isArray(item.tags)
      ? item.tags.map((tag) => ({
          ...(tag.id != null ? { id: Number(tag.id) } : {}),
          name: String(tag.name ?? "").trim(),
        }))
      : [],
    photoStage: stageFromQueuedItem(item),
  };
}

function areBomLinesValid(bomLines) {
  if (bomLines.length === 0) return true;
  return bomLines.every(
    (line) =>
      line.itemId !== UNSET_SELECT &&
      line.quantity.trim() !== "" &&
      Number(line.quantity) > 0
  );
}

function areRouterPhasesValid(routerPhases) {
  if (routerPhases.length === 0) return true;
  return routerPhases.every((phase) => phase.name.trim() !== "");
}

function isFormComplete(form) {
  const isMake = form.makeOrBuy === true;
  const baseComplete =
    form.name.trim() !== "" &&
    form.description.trim() !== "" &&
    form.unitOfMeasure !== UNSET_SELECT &&
    (isMake
      ? form.unitSellPrice.trim() !== ""
      : form.unitCost.trim() !== "");

  if (!baseComplete) return false;
  if (isMake) {
    return areBomLinesValid(form.bomLines) && areRouterPhasesValid(form.routerPhases);
  }
  return form.vendor !== UNSET_SELECT;
}

export default function NewItem() {
  const router = useRouter();
  const { canWrite, loading: authLoading } = useAuth();
  const toast = useToast();
  const nextIdRef = useRef(1);
  const bomLineIdRef = useRef(1);
  const routerPhaseIdRef = useRef(1);
  const [catalogItems, setCatalogItems] = useState([]);
  const [phaseTemplates, setPhaseTemplates] = useState([]);
  const [routers, setRouters] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [tagCatalog, setTagCatalog] = useState([]);
  const [catalogError, setCatalogError] = useState(false);
  const [items, setItems] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!canWrite) {
      router.replace("/items");
    }
  }, [authLoading, canWrite, router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await GetAllItems();
        const templates = await GetRouterPhaseTemplates().catch(() => []);
        const routerRows = await GetRouters().catch(() => []);
        const vendorRows = await GetVendors().catch(() => []);
        const tagRows = await GetTags().catch(() => []);
        if (!cancelled) {
          setCatalogItems(Array.isArray(rows) ? rows.filter((row) => row.active) : []);
          setPhaseTemplates(Array.isArray(templates) ? templates : []);
          setRouters(Array.isArray(routerRows) ? routerRows : []);
          setVendors(Array.isArray(vendorRows) ? vendorRows : []);
          setTagCatalog(Array.isArray(tagRows) ? tagRows : []);
          setCatalogError(false);
        }
      } catch {
        if (!cancelled) setCatalogError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const [name, setName] = useState(INITIAL_FORM.name);
  const [description, setDescription] = useState(INITIAL_FORM.description);
  const requestedMake = useSyncExternalStore(
    subscribeWalkthroughSearch,
    readMakeRequest,
    () => false
  );
  const [makeChoice, setMakeChoice] = useState(null);
  const makeOrBuy = makeChoice === null ? requestedMake : makeChoice;

  const [unitOfMeasure, setUnitOfMeasure] = useState(INITIAL_FORM.unitOfMeasure);
  const [defaultUnitPrice, setDefaultUnitPrice] = useState(INITIAL_FORM.defaultUnitPrice);
  const [unitCost, setUnitCost] = useState(INITIAL_FORM.unitCost);
  const [unitSellPrice, setUnitSellPrice] = useState(INITIAL_FORM.unitSellPrice);
  const [active, setActive] = useState(INITIAL_FORM.active);
  const [vendor, setVendor] = useState(INITIAL_FORM.vendor);
  const [bomLines, setBomLines] = useState(INITIAL_FORM.bomLines);
  const [routerPhases, setRouterPhases] = useState(INITIAL_FORM.routerPhases);
  const [sourceRouterId, setSourceRouterId] = useState(INITIAL_FORM.sourceRouterId);
  const [sourceRouterName, setSourceRouterName] = useState(INITIAL_FORM.sourceRouterName);
  const [tags, setTags] = useState(INITIAL_FORM.tags);
  const [photoStage, setPhotoStage] = useState(initialPhotoStage);
  const [photoEpoch, setPhotoEpoch] = useState(0);
  const [photoPreparing, setPhotoPreparing] = useState(false);
  const [bomSelectedIds, setBomSelectedIds] = useState([]);
  const [formError, setFormError] = useState("");
  const [editingQueueId, setEditingQueueId] = useState(null);

  const changeUnitOfMeasure = (nextUnit) => {
    const fromUnit = unitOfMeasure === UNSET_SELECT ? "" : unitOfMeasure;
    const toUnit = !nextUnit || nextUnit === UNSET_SELECT ? "" : nextUnit;
    if (isCrossKindUnitChange(fromUnit, toUnit)) {
      setUnitOfMeasure(nextUnit);
      setFormError("");
      return;
    }
    const scaled = scaleRecipeQuantities(bomLines, fromUnit, toUnit);
    if (!scaled.ok) {
      setFormError(scaled.error);
      toast.error(scaled.error);
      return;
    }
    setBomLines(scaled.lines);
    setUnitOfMeasure(nextUnit);
    setFormError("");
  };

  const handleMakeOrBuyChange = (value) => {
    setMakeChoice(value);
    if (value) {
      setVendor(UNSET_SELECT);
      if (!unitSellPrice && unitCost) setUnitSellPrice(unitCost);
      setUnitCost("");
    } else {
      if (!unitCost && unitSellPrice) setUnitCost(unitSellPrice);
      setUnitSellPrice("");
    }
  };

  const addSelectedBomLines = () => {
    if (bomSelectedIds.length === 0) {
      setFormError("Select at least one component for the recipe.");
      return;
    }

    const existingIds = new Set(bomLines.map((line) => line.itemId));
    const newIds = bomSelectedIds.filter((id) => !existingIds.has(id));

    if (newIds.length === 0) {
      setFormError("Selected components are already in the recipe.");
      return;
    }

    const newLines = newIds.map((itemId) => {
      const lineId = bomLineIdRef.current;
      bomLineIdRef.current += 1;
      const catalogItem = catalogItems.find(
        (row) => String(row.id) === String(itemId)
      );
      return {
        id: lineId,
        itemId,
        quantity: "1",
        unitOfMeasure: catalogItem?.unit_of_measure ?? "",
        phaseId: "",
        phaseName: "",
      };
    });

    setBomLines((prev) => [...prev, ...newLines]);
    setBomSelectedIds([]);
    setFormError("");
  };

  const removeBomLine = (lineId) => {
    setBomLines((prev) => prev.filter((line) => line.id !== lineId));
  };

  const updateBomLineQuantity = (lineId, quantity) => {
    setBomLines((prev) =>
      prev.map((line) => (line.id === lineId ? { ...line, quantity } : line))
    );
  };

  const updateBomLineUnit = (lineId, unitOfMeasure) => {
    setBomLines((prev) =>
      prev.map((line) =>
        line.id === lineId ? { ...line, unitOfMeasure } : line
      )
    );
  };

  const updateBomLinePhase = (lineId, phaseId) => {
    const phase = phaseTemplates.find((row) => String(row.id) === String(phaseId));
    setBomLines((prev) =>
      prev.map((line) =>
        line.id === lineId
          ? {
              ...line,
              phaseId,
              phaseName: phase?.name ?? (phaseId ? line.phaseName : ""),
            }
          : line
      )
    );
  };

  const addRouterPhaseFromTemplate = (template) => {
    const id = routerPhaseIdRef.current;
    routerPhaseIdRef.current += 1;
    setRouterPhases((prev) => [
      ...prev,
      {
        id,
        sequence: prev.length + 1,
        name: template.name ?? "",
        description: template.description ?? "",
        estimated_minutes:
          template.estimated_minutes == null ? "" : String(template.estimated_minutes),
        libraryPhaseId: template.id == null ? "" : String(template.id),
      },
    ]);
  };

  const removeRouterPhase = (phaseId) => {
    setRouterPhases((prev) =>
      prev
        .filter((phase) => phase.id !== phaseId)
        .map((phase, index) => ({ ...phase, sequence: index + 1 }))
    );
  };

  const startFromRouter = (companyRouter, mode) => {
    const result = startItemFromRouter({
      phases: routerPhases,
      bomLines,
      router: companyRouter,
      mode,
      startId: routerPhaseIdRef.current,
    });
    if (!result.applied) return;
    routerPhaseIdRef.current = result.nextId;
    setRouterPhases(result.phases);
    setSourceRouterId(result.sourceRouterId);
    setSourceRouterName(result.sourceRouterName);
    setFormError("");
  };

  const moveRouterPhase = (phaseId, direction) => {
    setRouterPhases((prev) => {
      const index = prev.findIndex((phase) => phase.id === phaseId);
      if (index < 0) return prev;
      const target = direction === "up" ? index - 1 : index + 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((phase, idx) => ({ ...phase, sequence: idx + 1 }));
    });
  };

  const form = {
    name,
    description,
    makeOrBuy,
    unitOfMeasure,
    defaultUnitPrice,
    unitCost,
    unitSellPrice,
    active,
    vendor,
    bomLines,
    routerPhases,
    tags,
    sourceRouterId,
    sourceRouterName,
    photoStage,
  };

  const canAdd = isFormComplete(form);
  const isEditingQueue = editingQueueId !== null;

  const applyFormFields = (fields) => {
    setName(fields.name);
    setDescription(fields.description);
    setMakeChoice(fields.makeOrBuy);
    setUnitOfMeasure(fields.unitOfMeasure);
    setDefaultUnitPrice(fields.defaultUnitPrice);
    setUnitCost(fields.unitCost ?? "");
    setUnitSellPrice(fields.unitSellPrice ?? "");
    setActive(fields.active);
    setVendor(fields.vendor);
    setBomLines(fields.bomLines);
    setRouterPhases(fields.routerPhases);
    setSourceRouterId(fields.sourceRouterId ?? null);
    setSourceRouterName(fields.sourceRouterName ?? "");
    setTags(fields.tags ?? []);
    setPhotoStage(fields.photoStage ?? initialPhotoStage());
    setPhotoEpoch((value) => value + 1);
    setBomSelectedIds([]);
  };

  const resetForm = () => {
    setFormError("");
    setEditingQueueId(null);
    setName(INITIAL_FORM.name);
    setDescription(INITIAL_FORM.description);
    setMakeChoice(INITIAL_FORM.makeOrBuy);
    setUnitOfMeasure(INITIAL_FORM.unitOfMeasure);
    setDefaultUnitPrice(INITIAL_FORM.defaultUnitPrice);
    setUnitCost(INITIAL_FORM.unitCost);
    setUnitSellPrice(INITIAL_FORM.unitSellPrice);
    setActive(INITIAL_FORM.active);
    setVendor(INITIAL_FORM.vendor);
    setBomLines(INITIAL_FORM.bomLines);
    setRouterPhases(INITIAL_FORM.routerPhases);
    setSourceRouterId(INITIAL_FORM.sourceRouterId);
    setSourceRouterName(INITIAL_FORM.sourceRouterName);
    setTags(INITIAL_FORM.tags);
    setPhotoStage(initialPhotoStage());
    setPhotoEpoch((value) => value + 1);
    setBomSelectedIds([]);
  };

  const selectQueuedItem = (item) => {
    setFormError("");
    setEditingQueueId(item.id);
    applyFormFields(queuedItemToFormFields(item, bomLineIdRef, routerPhaseIdRef));
  };

  const handleSubmitAll = async () => {
    if (photoPreparing) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const { failed, createdCount, firstError, photoFailures } = await submitQueuedItems(items, {
        create: CreateItem,
        upload: UploadItemPhoto,
      });
      setItems(failed);
      const destination = photoFailureDestination(photoFailures);
      if (photoFailures.length > 0) {
        const savedWithoutPhoto = createdCount - photoFailures.length;
        if (savedWithoutPhoto > 0 && failed.length === 0) {
          toast.success(
            savedWithoutPhoto === 1
              ? "Item created."
              : `${savedWithoutPhoto} items created.`
          );
        }
        toast.error(PHOTO_SAVED_UPLOAD_FAILED);
      }
      if (photoFailures.length > 0 && failed.length === 0) {
        if (destination) {
          try {
            await router.push(destination.href);
          } catch {
            window.location.assign(destination.href);
          }
        }
        return;
      }
      if (failed.length === 0) {
        resetForm();
        toast.success(
          createdCount === 1 ? "Item created." : `${createdCount} items created.`
        );
        return;
      }
      const message =
        createdCount > 0
          ? `${createdCount} item${createdCount === 1 ? "" : "s"} created. ${failed.length} failed. ${firstError}`
          : `${failed.length} item${failed.length === 1 ? "" : "s"} failed to submit. ${firstError}`;
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdd = (e) => {
    e.preventDefault();

    if (photoPreparing) return;

    if (!isFormComplete(form)) {
      const message = makeOrBuy
        ? "Fill in all fields. Recipe and router lines must be valid."
        : "Fill in all fields and select a vendor.";
      setFormError(message);
      toast.error(message);
      return;
    }

    setFormError("");

    if (isEditingQueue) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === editingQueueId
            ? formToItem(form, editingQueueId, vendors)
            : item
        )
      );
      resetForm();
      return;
    }

    const id = nextIdRef.current;
    nextIdRef.current += 1;

    setItems((prev) => [...prev, formToItem(form, id, vendors)]);
    resetForm();
  };

  const removeQueuedItem = (localId) => {
    setItems((prev) => prev.filter((item) => item.id !== localId));
    if (editingQueueId === localId) {
      resetForm();
    }
  };

  return (
    <div className="min-h-screen bg-nv-canvas px-4 py-4 text-nv-ink">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 lg:flex-row lg:items-start">
        <div className={`w-full shrink-0 lg:max-w-md ${brutalChrome} bg-nv-cyan/25`}>
          <header className="border-b-brutal border-black bg-nv-violet px-4 py-2 text-white">
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-white">
              Items
            </p>
            <h1 className="text-xl font-black uppercase leading-tight">
              {isEditingQueue ? "Edit queued item" : "New item"}
            </h1>
            {isEditingQueue && (
              <p className="mt-1 text-[10px] font-medium text-white">
                Changes apply when you save back to the queue.
              </p>
            )}
          </header>

          <form
            onSubmit={handleAdd}
            className="grid grid-cols-2 gap-x-3 gap-y-2 p-4"
            aria-label="New item form"
          >
            <FreeInput title="Item name" value={name} setValue={setName} />
            <TextAreaInput
              title="Description"
              value={description}
              setValue={setDescription}
              className="col-span-2"
            />
            <ItemPhotoField
              className="col-span-2"
              itemName={name.trim() || "this item"}
              savedPhoto={null}
              stage={photoStage}
              onStage={setPhotoStage}
              discardEpoch={photoEpoch}
              canWrite
              busy={submitting}
              onBusyChange={setPhotoPreparing}
            />
            <label className="block space-y-1">
              <span className={labelClass}>Unit of measure</span>
              <UnitOfMeasureSelect
                value={unitOfMeasure}
                onChange={(e) => changeUnitOfMeasure(e.target.value)}
                className={`${inputClass} cursor-pointer`}
                emptyValue={UNSET_SELECT}
                emptyLabel="Select unit of measure"
              />
            </label>
            {makeOrBuy ? (
              <FreeInput
                title="Sell price"
                type="text"
                inputMode="decimal"
                value={unitSellPrice}
                setValue={setUnitSellPrice}
                placeholder="0.00"
              />
            ) : (
              <FreeInput
                title="Unit cost"
                type="text"
                inputMode="decimal"
                value={unitCost}
                setValue={setUnitCost}
                placeholder="0.00"
              />
            )}
            <div className="col-span-2">
              <TagPicker
                value={tags}
                onChange={setTags}
                catalog={tagCatalog}
                onCatalogAdd={(tag) => {
                  setTagCatalog((prev) => upsertTagCatalog(prev, tag));
                }}
                onTagRenamed={(tag) => {
                  setTagCatalog((prev) => upsertTagCatalog(prev, tag));
                  setTags((prev) => renameTagInList(prev, tag.id, tag.name));
                  setItems((prev) => renameTagOnItems(prev, tag.id, tag.name));
                }}
                onTagDeleted={(tag) => {
                  setTagCatalog((prev) => removeTagById(prev, tag.id));
                  setTags((prev) => removeTagById(prev, tag.id));
                  setItems((prev) => removeTagFromItems(prev, tag.id));
                }}
              />
            </div>
            <div className="col-span-2 flex flex-col items-start gap-2">
              <div className="flex items-center gap-2">
                <BrutalSwitch
                  ariaLabel="Make or buy"
                  value={makeOrBuy}
                  setValue={handleMakeOrBuyChange}
                  offValue={false}
                  onValue={true}
                  offLabel="Buy"
                  onLabel="Make"
                />
                <HelpIcon text={HELP_TEXT.makeVsBuy} label={HELP_LABELS.makeVsBuy} />
              </div>
              {!makeOrBuy && (
                <div className="w-full space-y-1">
                  <div className="flex items-end gap-1.5">
                    <DropdownInput
                      title="Vendor"
                      value={vendor}
                      setValue={setVendor}
                      options={sortByText(vendors, (vendor) => vendor.name).map((vendor) => ({
                        value: String(vendor.id),
                        label: vendor.name,
                      }))}
                      className="min-w-0 flex-1"
                    />
                    <a
                      href="/settings/vendors"
                      aria-label="Add vendor"
                      title="Add vendor"
                      className="mb-0 inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center border-brutal-xs border-black bg-nv-cyan text-sm font-black leading-none transition-transform hover:-translate-y-0.5"
                    >
                      +
                    </a>
                  </div>
                  {vendors.length === 0 && (
                    <p className="text-[10px] font-medium text-nv-ink/55">
                      No vendors yet — use + to create one
                    </p>
                  )}
                </div>
              )}
              {makeOrBuy && (
                <>
                  {catalogError && (
                    <p className="text-[10px] font-bold uppercase tracking-wide text-red-600">
                      Couldn&apos;t load components from the API.
                    </p>
                  )}
                  <RouterPhaseEditor
                    phases={routerPhases}
                    phaseTemplates={phaseTemplates}
                    bomLines={bomLines}
                    catalogItems={catalogItems}
                    onSetLinePhase={updateBomLinePhase}
                    onAddFromTemplate={addRouterPhaseFromTemplate}
                    onRemovePhase={removeRouterPhase}
                    onMoveUp={(phaseId) => moveRouterPhase(phaseId, "up")}
                    onMoveDown={(phaseId) => moveRouterPhase(phaseId, "down")}
                    onReorderPhases={setRouterPhases}
                    routers={routers}
                    startedFromName={sourceRouterName}
                    onStartFromRouter={startFromRouter}
                    tone="violet"
                  />
                  <BomRecipeEditor
                    catalogItems={catalogItems}
                    bomLines={bomLines}
                    selectedItemIds={bomSelectedIds}
                    onSelectedItemIdsChange={setBomSelectedIds}
                    onAddSelected={addSelectedBomLines}
                    onRemoveLine={removeBomLine}
                    onUpdateLineQuantity={updateBomLineQuantity}
                    onUpdateLineUnit={updateBomLineUnit}
                    parentUnitOfMeasure={
                      unitOfMeasure === UNSET_SELECT ? "" : unitOfMeasure
                    }
                    tone="violet"
                  />
                </>
              )}
              <BrutalSwitch
                ariaLabel="Status"
                value={active}
                setValue={setActive}
                offValue={false}
                onValue={true}
                offLabel="Inactive"
                onLabel="Active"
              />
            </div>

            <div className="col-span-2 flex flex-col items-end gap-2">
              {formError && (
                <p className="w-full text-right text-[10px] font-bold uppercase tracking-wide text-red-600">
                  {formError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={submitting}
                  className="border-brutal-xs border-black bg-nv-paper px-4 py-1.5 text-[10px] font-black uppercase tracking-wide text-black transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canAdd || photoPreparing || submitting}
                  className={`border-brutal-xs border-black px-5 py-1.5 text-[10px] font-black uppercase tracking-wide ${
                    canAdd && !photoPreparing && !submitting
                      ? "bg-nv-violet text-white transition-transform hover:-translate-y-0.5 active:translate-x-1 active:translate-y-1 active:shadow-none"
                      : "cursor-not-allowed bg-black/10 text-black/40 shadow-black/20"
                  }`}
                >
                  {isEditingQueue ? "Save to queue" : "Add to queue"}
                </button>
              </div>
            </div>
          </form>
        </div>

        <div className={`min-w-0 flex-1 ${brutalChrome} bg-nv-paper`}>
          <header className="border-b-brutal-xs border-black bg-nv-purple-dark px-4 py-3">
            <h2 className="text-sm font-black uppercase tracking-wide">
              Submission queue ({items.length})
            </h2>
            <p className="mt-1 text-xs font-medium text-white">
              Fill out the form and add as many items as you need. Click a queued
              item to edit it before submitting.
            </p>
          </header>

          <div>
            {items.length > 0 ? (
              <>
                <ul className={listClass}>
                  {items.map((item, index) => {
                    const isSelected = editingQueueId === item.id;
                    return (
                      <li
                        key={item.id}
                        className={`flex items-start justify-between gap-3 px-4 py-2.5 transition-colors ${
                          isSelected
                            ? "bg-nv-violet/20 ring-2 ring-inset ring-nv-violet"
                            : `${rowStripe(index, "lavender")} hover:bg-nv-lavender/30`
                        }`}
                      >
                        <QueuedItemDetails
                          item={item}
                          isSelected={isSelected}
                          onSelect={() => selectQueuedItem(item)}
                        />
                        <button
                          type="button"
                          onClick={() => removeQueuedItem(item.id)}
                          className="shrink-0 border-brutal-xs border-black bg-red-600 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-white transition-transform hover:-translate-y-0.5"
                        >
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className="m-4 flex flex-wrap items-center justify-end gap-3">
                  {submitError && (
                    <p className="text-[10px] font-bold uppercase tracking-wide text-red-600">
                      {submitError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSubmitAll()}
                    disabled={submitting || photoPreparing}
                    className="border-brutal-xs border-black bg-nv-violet px-6 py-2 text-xs font-black uppercase tracking-wide text-white transition-transform hover:-translate-y-0.5 active:translate-x-1 active:translate-y-1 active:shadow-none disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {submitting
                      ? "Submitting…"
                      : `Submit ${items.length} item${items.length === 1 ? "" : "s"}`}
                  </button>
                </div>
              </>
            ) : (
              <div className="m-4 border-brutal-xs border-dashed border-black/25 bg-nv-canvas/50 px-4 py-8 text-center">
                <p className="text-xs font-bold uppercase tracking-wide text-nv-ink/45">
                  Queue is empty
                </p>
                <p className="mt-2 text-xs font-medium text-nv-ink/55">
                  Use the form on the left to build one or more items, then add each
                  to the queue. When you&apos;re ready, submit them all at once.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
