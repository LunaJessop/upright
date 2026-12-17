"use client";

// The .js extension lets the node test loader import Link. The app bundler accepts it too.
import Link from "next/link.js";
import { useId } from "react";
import HelpIcon from "@/components/HelpIcon";
import { brutalChrome } from "@/lib/chrome";
import { stepProgressLabel } from "@/lib/onboarding";

const primaryClass =
  "inline-block border-brutal-xs border-black bg-nv-green-dark px-3 py-2 text-[10px] font-black uppercase tracking-wide";

const quietClass =
  "border-brutal-xs border-black bg-nv-paper px-3 py-2 text-[10px] font-black uppercase tracking-wide text-black";

export default function SetupWalkthrough({
  view,
  onSkip,
  onResume,
  onHide,
  onContinue,
  continueHref,
  className = "",
}) {
  const headingId = useId();
  if (!view || view.kind === "hidden") return null;

  return (
    <section className={`${className || "mb-4"} ${brutalChrome} bg-nv-paper`} aria-labelledby={headingId}>
      <header className="flex items-start justify-between gap-3 border-b-brutal-xs border-black bg-nv-purple-dark px-4 py-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-sm font-black uppercase tracking-wide">
            Set up your shop
          </h2>
          {view.kind === "step" ? (
            <p className="mt-1 font-mono text-[10px] font-bold uppercase tracking-widest">
              {stepProgressLabel(view.step.position, view.total)}
            </p>
          ) : null}
        </div>
        {view.kind === "complete" ? null : (
          <button type="button" onClick={onHide} className={quietClass}>
            Hide for now
          </button>
        )}
      </header>
      <div className="px-4 py-4">
        {view.kind === "step" ? (
          <StepBody view={view} onSkip={onSkip} />
        ) : null}
        {view.kind === "skipped" ? (
          <SkippedBody view={view} onResume={onResume} />
        ) : null}
        {view.kind === "complete" ? (
          <CompleteBody onContinue={onContinue} continueHref={continueHref} />
        ) : null}
      </div>
    </section>
  );
}

function StepBody({ view, onSkip }) {
  const { step, steps } = view;
  return (
    <div aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {steps.map((item) => (
          <span
            key={item.key}
            className={`h-1.5 flex-1 border border-black ${
              item.done
                ? "bg-nv-green-dark"
                : item.key === step.key
                  ? "bg-nv-purple-dark"
                  : "bg-nv-paper"
            }`}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-1.5">
        <h3 className="min-w-0 break-words text-base font-black leading-snug">{step.title}</h3>
        <HelpIcon text={step.help} label={step.helpLabel} />
      </div>
      <p className="mt-2 max-w-xl text-sm font-medium leading-relaxed">{step.body}</p>
      {step.example ? (
        <p className="mt-2 max-w-xl text-sm font-medium text-nv-ink/70">e.g. {step.example}</p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link href={step.href} className={primaryClass}>
          {step.action}
        </Link>
        <button type="button" onClick={onSkip} className={quietClass}>
          Skip for now
        </button>
      </div>
      <p className="mt-3 max-w-xl text-xs font-medium leading-relaxed text-nv-ink/60">
        When you come back, this moves to the next step.
      </p>
    </div>
  );
}

function SkippedBody({ view, onResume }) {
  return (
    <div aria-live="polite">
      <h3 className="text-base font-black leading-snug">Whenever you&apos;re ready</h3>
      <p className="mt-2 max-w-xl text-sm font-medium leading-relaxed">
        You skipped the steps that are still open. Do one now, or bring the next one back.
      </p>
      <ul className="mt-3 max-w-xl space-y-1">
        {view.pending.map((step) => (
          <li key={step.key}>
            <Link href={step.href} className="text-sm font-bold underline">
              {step.title}
            </Link>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onResume} className={`mt-4 ${primaryClass}`}>
        Show the next step
      </button>
    </div>
  );
}

function CompleteBody({ onContinue, continueHref }) {
  return (
    <div role="status">
      <h3 className="text-base font-black leading-snug">You&apos;re set</h3>
      <p className="mt-2 max-w-xl text-sm font-medium leading-relaxed">
        Those first steps are done. Everything here is yours, and you can change it whenever you
        need to.
      </p>
      {continueHref ? (
        <Link href={continueHref} className={`mt-4 ${primaryClass}`}>
          Go to your items
        </Link>
      ) : null}
      {onContinue ? (
        <button type="button" onClick={onContinue} className={`mt-4 ${primaryClass}`}>
          Continue
        </button>
      ) : null}
    </div>
  );
}
