export const SETUP_CHECKLIST_KEY = "upright_setup_checklist_hidden";
export const SETUP_SKIP_KEY = "upright_setup_steps_skipped";
export const SETUP_WALKTHROUGH_ACTIVE_KEY = "upright_setup_walkthrough_active";

/** How long the finished note stays on the items list before it closes. */
export const SETUP_CELEBRATION_MS = 5000;

export const SETUP_STEP_HREFS = {
  phases: "/settings/phases",
  buy_items: "/items/new-item",
  vendors: "/settings/vendors",
  make_items: "/items/new-item?kind=make",
  batches: "/batches?new=1",
};

/**
 * Plain copy for the five first steps, in the order a new shop does them.
 * The walk-through still follows the checklist order from the server.
 */
export const SETUP_GUIDE = {
  phases: {
    title: "Set up production phases",
    body: "Phases are the steps you repeat every time you make something. Name them once, and you can use the same steps again.",
    example: "Mixing, Pouring, Curing",
    action: "Add your phases",
    help: "A phase is one step of the work, such as mixing or pouring. You can rename it later.",
  },
  buy_items: {
    title: "Add materials you buy",
    body: "Materials are things you purchase and keep on hand, like oils, jars, or labels. Add the ones you use so you know what you need when you make something.",
    example: "Olive oil, glass jars, labels",
    action: "Add a material",
    help: "Choose Buy on the form. This is something you purchase, not something you make. The price can wait until you know it.",
  },
  vendors: {
    title: "Add a vendor",
    body: "A vendor is the shop or person you buy from. Add one so you can remember where a material comes from.",
    example: "The shop you order oils from",
    action: "Add a vendor",
    help: "A name is enough to start. Email, phone, and a website can wait.",
  },
  make_items: {
    title: "Add something you make",
    body: "This is something you produce yourself, such as a finished good. The last step is one time you make it.",
    example: "Lavender soap, beeswax candle",
    action: "Add something you make",
    help: "Choose Make on the form. You can list what goes into it when you are ready.",
  },
  batches: {
    title: "Start a batch",
    body: "A batch is one time you make that item. It keeps how many you plan to make, so this run stays separate from the next.",
    example: "20 bars of lavender soap",
    action: "Start a batch",
    help: "Pick the item you make, give this run a name or number, and enter how many.",
  },
};

const FALLBACK_BODY =
  "Do this when you can, then come back. The next step shows when this one is saved.";
const FALLBACK_ACTION = "Do this step";

export function setupStepHref(key) {
  return SETUP_STEP_HREFS[key] || "/items";
}

export function stepProgressLabel(position, total) {
  return `Step ${position} of ${total}`;
}

/** True when the new-item form should open already set to Make. */
export function searchRequestsMakeItem(search) {
  return readSearch(search).get("kind") === "make";
}

/** True when the production page should open the new-batch form. */
export function searchRequestsNewBatch(search) {
  return readSearch(search).get("new") === "1";
}

function readSearch(search) {
  const query = String(search ?? "").replace(/^\?/, "");
  return new URLSearchParams(query);
}

/** True when this browser has dismissed the setup card. A storage failure shows the card. */
export function setupChecklistDismissed(stored) {
  try {
    const value = typeof stored === "function" ? stored() : stored;
    return value === "1";
  } catch {
    return false;
  }
}

export function readSkippedSteps(stored) {
  try {
    const value = typeof stored === "function" ? stored() : stored;
    if (typeof value !== "string" || value.trim() === "") return [];
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const keys = parsed.filter((key) => typeof key === "string" && key.trim() !== "");
    return [...new Set(keys)];
  } catch {
    return [];
  }
}

export function withSkippedStep(skipped, key) {
  const list = Array.isArray(skipped)
    ? skipped.filter((item) => typeof item === "string" && item.trim() !== "")
    : [];
  if (!key || list.includes(key)) return list;
  return [...list, key];
}

export function withoutSkippedStep(skipped, key) {
  const list = Array.isArray(skipped) ? skipped : [];
  return list.filter((item) => item !== key);
}

export function rememberWalkthroughActive(storage) {
  try {
    storage.setItem(SETUP_WALKTHROUGH_ACTIVE_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

export function walkthroughWasActive(stored) {
  try {
    const value = typeof stored === "function" ? stored() : stored;
    return value === "1";
  } catch {
    return false;
  }
}

export function clearWalkthroughActive(storage) {
  try {
    storage.removeItem(SETUP_WALKTHROUGH_ACTIVE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function checklistComplete(status) {
  const steps = status?.checklist;
  return Array.isArray(steps) && steps.length > 0 && steps.every((step) => step.done === true);
}

/** Celebrate only after this visit has shown an unfinished step. */
export function showWalkthroughCelebration(status, wasActive) {
  return checklistComplete(status) && wasActive === true;
}

export function applyInclude(phases, items) {
  return { phases: phases === true, items: items === true };
}

export function summarizeApply(result) {
  const createdPhases = Array.isArray(result?.phases?.created) ? result.phases.created : [];
  const createdItems = Array.isArray(result?.items?.created) ? result.items.created : [];
  const skippedPhases = Array.isArray(result?.phases?.skipped) ? result.phases.skipped : [];
  const skippedItems = Array.isArray(result?.items?.skipped) ? result.items.skipped : [];
  return { createdPhases, createdItems, skippedPhases, skippedItems };
}

function guideFor(step) {
  const guide = SETUP_GUIDE[step.key];
  const title = guide?.title || (typeof step.label === "string" && step.label.trim()) || "Next step";
  return {
    title,
    body: guide?.body || FALLBACK_BODY,
    example: guide?.example || "",
    action: guide?.action || FALLBACK_ACTION,
    help: guide?.help || guide?.body || FALLBACK_BODY,
    helpLabel: `Help: ${title}`,
  };
}

/**
 * The one step to show, the skipped remainder, or a finished shop.
 * Skipped keys are local. Done still comes from the server checklist.
 */
export function walkthroughView(status, skippedKeys) {
  const raw = Array.isArray(status?.checklist) ? status.checklist : [];
  const skipped = new Set(Array.isArray(skippedKeys) ? skippedKeys : []);
  const steps = raw
    .filter((step) => step && typeof step.key === "string" && step.key.trim() !== "")
    .map((step, index) => ({
      key: step.key,
      done: step.done === true,
      position: index + 1,
      href: setupStepHref(step.key),
      ...guideFor(step),
    }));
  const total = steps.length;
  if (total === 0) return { kind: "hidden", steps, total, pending: [] };
  const doneCount = steps.filter((step) => step.done).length;
  if (doneCount === total) return { kind: "complete", steps, total, pending: [] };
  const pending = steps.filter((step) => !step.done && skipped.has(step.key));
  const current = steps.find((step) => !step.done && !skipped.has(step.key));
  if (!current) return { kind: "skipped", steps, total, pending };
  return { kind: "step", steps, total, pending, step: current };
}
