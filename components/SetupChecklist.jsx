"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getOnboardingStatus } from "@/app/api/apiHandler";
import { useAuth } from "@/components/AuthProvider";
import SetupWalkthrough from "@/components/SetupWalkthrough";
import {
  SETUP_CELEBRATION_MS,
  SETUP_CHECKLIST_KEY,
  SETUP_SKIP_KEY,
  SETUP_WALKTHROUGH_ACTIVE_KEY,
  clearWalkthroughActive,
  readSkippedSteps,
  rememberWalkthroughActive,
  setupChecklistDismissed,
  showWalkthroughCelebration,
  walkthroughView,
  walkthroughWasActive,
  withSkippedStep,
  withoutSkippedStep,
} from "@/lib/onboarding";

function subscribeChecklist() {
  return () => {};
}

function readChecklistHidden() {
  return setupChecklistDismissed(() => window.localStorage.getItem(SETUP_CHECKLIST_KEY));
}

function checklistHiddenOnServer() {
  return true;
}

const NO_SKIPS = [];
let skippedRaw;
let skippedList = NO_SKIPS;
const skipListeners = new Set();

function subscribeSkipped(listener) {
  skipListeners.add(listener);
  return () => skipListeners.delete(listener);
}

function currentSkipped() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(SETUP_SKIP_KEY);
  } catch {
    raw = null;
  }
  if (raw === skippedRaw) return skippedList;
  skippedRaw = raw;
  const next = raw ? readSkippedSteps(raw) : NO_SKIPS;
  skippedList = next.length === 0 ? NO_SKIPS : next;
  return skippedList;
}

function saveSkipped(list) {
  const next = Array.isArray(list) && list.length > 0 ? list : NO_SKIPS;
  const raw = JSON.stringify(next);
  try {
    window.localStorage.setItem(SETUP_SKIP_KEY, raw);
    skippedRaw = raw;
  } catch {
    try {
      skippedRaw = window.localStorage.getItem(SETUP_SKIP_KEY);
    } catch {
      skippedRaw = null;
    }
  }
  skippedList = next;
  for (const listener of skipListeners) listener();
}

export default function SetupChecklist({ surface = "card", className = "" }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [status, setStatus] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [celebrationClosed, setCelebrationClosed] = useState(false);
  const skipped = useSyncExternalStore(subscribeSkipped, currentSkipped, () => NO_SKIPS);
  const storedHidden = useSyncExternalStore(
    subscribeChecklist,
    readChecklistHidden,
    checklistHiddenOnServer
  );
  const [dismissedNow, setDismissedNow] = useState(false);
  const hidden = surface !== "page" && (storedHidden || dismissedNow);

  useEffect(() => {
    if (authLoading || !user || hidden) return undefined;
    let cancelled = false;

    const load = () => {
      getOnboardingStatus()
        .then((data) => {
          if (cancelled) return;
          setStatus(data);
          setLoadError(false);
        })
        .catch(() => {
          if (!cancelled) setLoadError(true);
        });
    };

    load();

    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };

    window.addEventListener("focus", load);
    window.addEventListener("pageshow", load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
      window.removeEventListener("pageshow", load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authLoading, hidden, user]);

  useEffect(() => {
    if (surface === "link" || !status || hidden) return;
    const next = walkthroughView(status, skipped);
    if (next.kind === "step" || next.kind === "skipped") {
      rememberWalkthroughActive(window.sessionStorage);
    }
  }, [hidden, skipped, status, surface]);

  const celebrate =
    !hidden &&
    surface === "card" &&
    !celebrationClosed &&
    showWalkthroughCelebration(
      status,
      walkthroughWasActive(() => {
        if (typeof window === "undefined") return null;
        return window.sessionStorage.getItem(SETUP_WALKTHROUGH_ACTIVE_KEY);
      })
    );

  useEffect(() => {
    if (!celebrate) return undefined;
    const timer = window.setTimeout(() => {
      clearWalkthroughActive(window.sessionStorage);
      setCelebrationClosed(true);
    }, SETUP_CELEBRATION_MS);
    return () => window.clearTimeout(timer);
  }, [celebrate]);

  function closeCelebration() {
    clearWalkthroughActive(window.sessionStorage);
    setCelebrationClosed(true);
  }

  function persistSkipped(next) {
    saveSkipped(next);
  }

  function dismiss() {
    try {
      window.localStorage.setItem(SETUP_CHECKLIST_KEY, "1");
    } catch {
      // The card can still close for this visit.
    }
    setDismissedNow(true);
    if (surface === "page") router.push("/home");
  }

  if (hidden) return null;

  if (authLoading || !user || !status) {
    if (surface !== "page") return null;
    if (!authLoading && user && loadError && !status) {
      return (
        <p className="border-brutal-xs border-black bg-nv-paper px-4 py-3 text-sm font-medium">
          We couldn&apos;t load the steps. Refresh the page and try again.
        </p>
      );
    }
    return (
      <p className="text-xs font-bold uppercase tracking-wide text-nv-ink/55">
        Loading your steps…
      </p>
    );
  }

  const view = walkthroughView(status, skipped);
  if (surface === "link") {
    if (view.kind !== "step" && view.kind !== "skipped") return null;
    const label =
      view.kind === "skipped"
        ? "Your setup steps are waiting on Home"
        : "Continue setting up your shop";
    return (
      <p className="mb-4 text-sm font-medium">
        <Link href="/home" className="font-bold underline">
          {label}
        </Link>
      </p>
    );
  }
  if (view.kind === "hidden") {
    if (surface !== "page") return null;
    return (
      <p className="border-brutal-xs border-black bg-nv-paper px-4 py-3 text-sm font-medium">
        Nothing to set up right now.
      </p>
    );
  }
  if (view.kind === "complete" && surface !== "page" && !celebrate) return null;

  function skip() {
    if (view.kind !== "step") return;
    persistSkipped(withSkippedStep(skipped, view.step.key));
  }

  function resume() {
    const nextKey = view.pending[0]?.key;
    if (!nextKey) return;
    persistSkipped(withoutSkippedStep(skipped, nextKey));
  }

  return (
    <SetupWalkthrough
      view={view}
      className={className}
      onSkip={skip}
      onResume={resume}
      onHide={dismiss}
      onContinue={surface === "card" && celebrate ? closeCelebration : undefined}
      continueHref={surface === "page" && view.kind === "complete" ? "/items" : undefined}
    />
  );
}
