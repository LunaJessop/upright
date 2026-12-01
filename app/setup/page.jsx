"use client";

import SetupChecklist from "@/components/SetupChecklist";

export default function SetupShopPage() {
  return (
    <div className="min-h-full bg-nv-canvas px-4 py-6 text-nv-ink sm:px-6">
      <div className="mx-auto max-w-xl">
        <SetupChecklist surface="page" />
      </div>
    </div>
  );
}
