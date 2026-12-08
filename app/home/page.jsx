"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GetAllBatches, GetAllItems, GetAllInventory, getOnboardingStatus } from "@/app/api/apiHandler";
import { useAuth } from "@/components/AuthProvider";
import HomeBoard from "@/components/HomeBoard";
import SetupChecklist from "@/components/SetupChecklist";
import { HomeBoardSkeleton } from "@/components/Skeleton";
import { brutalChrome } from "@/lib/chrome";
import { CHANGELOG } from "@/lib/changelog";
import { buildHomeModel } from "@/lib/homeDashboard";

function greetingName(user) {
  const name = String(user?.name ?? "").trim();
  if (!name) return "";
  return name.split(/\s+/)[0];
}

function asList(value) {
  return Array.isArray(value) ? value : null;
}

export default function HomePage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [model, setModel] = useState(null);
  const name = greetingName(user);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      GetAllItems().catch(() => null),
      GetAllInventory().catch(() => null),
      GetAllBatches().catch(() => null),
      getOnboardingStatus().catch(() => null),
    ])
      .then(([items, inventory, batches, onboarding]) => {
        if (cancelled) return;
        const checklist = Array.isArray(onboarding?.checklist) ? onboarding.checklist : null;
        setModel(
          buildHomeModel({
            items: asList(items),
            inventory: asList(inventory),
            batches: asList(batches),
            checklist,
            changelog: CHANGELOG,
          })
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-full min-w-0 max-w-full bg-nv-canvas px-4 py-6 text-nv-ink">
      <div className="mx-auto w-full max-w-none">
        <header className={`mb-4 ${brutalChrome} bg-nv-violet p-5 text-white`}>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-white">
            Home
          </p>
          <h1 className="break-words text-3xl font-black uppercase leading-tight">
            {name ? `Hello, ${name}` : "Hello"}
          </h1>
          <p className="mt-2 max-w-xl text-sm font-medium text-white/90">
            A quick look at your shop — what needs a look, what you are making, and what is still open.
          </p>
        </header>

        <div className="home-board" aria-busy={loading ? "true" : undefined}>
          <SetupChecklist className="home-span" />
          {loading || !model ? <HomeBoardSkeleton /> : <HomeBoard model={model} />}
          <section
            data-home-card="feedback"
            aria-labelledby="home-feedback"
            className={`home-span ${brutalChrome} bg-nv-paper`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <h2 id="home-feedback" className="text-sm font-black uppercase tracking-wide">
                  Give feedback
                </h2>
                <p className="mt-1 text-sm font-medium leading-relaxed">
                  How is Upright working for your shop? Three ratings, and a note if you want.
                </p>
              </div>
              <Link
                href="/feedback"
                className="inline-block border-brutal-xs border-black bg-nv-violet px-4 py-3 text-xs font-black uppercase tracking-wide text-white"
              >
                Give feedback
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
