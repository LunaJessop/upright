"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import uprightLogo from "@/app/assets/upright-logo.png";
import { createBillingPortal } from "@/app/api/apiHandler";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { ROLE_LABELS } from "@/lib/auth";
import { VIEW_AS_TOOLTIP } from "@/lib/viewAs";
import ChangelogLink from "@/components/ChangelogLink";

const brutalChrome = "border-brutal border-black shadow-brutal-sm";
const brutalChromeSm = "border-brutal-sm border-black shadow-brutal-sm";
const brutalBorderSm = "border-brutal-sm border-black";

const NAV_SECTIONS = [
  {
    id: "items",
    label: "Items",
    links: [{ href: "/items", label: "All items" }],
  },
  {
    id: "batches",
    label: "Production",
    links: [{ href: "/batches", label: "Production" }],
  },
  {
    id: "settings",
    label: "Business Settings",
    links: [
      { href: "/settings/phases", label: "Phases" },
      { href: "/settings/routers", label: "Routers" },
      { href: "/settings/vendors", label: "Vendors" },
    ],
  },
];

function NavDropdown({ section, pathname, isOpen, onToggle, onNavigate }) {
  const sectionActive = section.links.some((link) => pathname === link.href);

  return (
    <div className={`${brutalBorderSm} bg-nv-paper`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-black uppercase tracking-wide transition-colors ${
          sectionActive ? "bg-nv-cyan/30" : "hover:bg-nv-canvas"
        }`}
      >
        {section.label}
        <span
          className={`font-mono text-[10px] transition-transform ${isOpen ? "rotate-180" : ""}`}
          aria-hidden
        >
          ▼
        </span>
      </button>
      {isOpen && (
        <ul className="border-t-brutal border-black">
          {section.links.map((link) => {
            const active = pathname === link.href;
            return (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={onNavigate}
                  className={`block border-b border-black/10 px-3 py-2 text-[11px] font-bold uppercase tracking-wide last:border-b-0 ${
                    active
                      ? "bg-nv-violet text-white"
                      : "text-nv-ink/80 hover:bg-nv-cyan/20"
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function Navbar({ onNavigate, onClose, closeButtonRef }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, isPlatformAdmin, impersonating } = useAuth();
  const toast = useToast();
  const [openSections, setOpenSections] = useState(() =>
    Object.fromEntries(NAV_SECTIONS.map((s) => [s.id, true]))
  );

  const handleLogout = () => {
    if (impersonating) return;
    onNavigate?.();
    logout();
    router.replace("/");
  };

  const handleBilling = async () => {
    if (impersonating) return;
    try {
      const { portalUrl } = await createBillingPortal();
      window.location.href = portalUrl;
    } catch (err) {
      toast.error(err?.message || "Could not open billing portal.");
    }
  };

  const toggleSection = (id) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const shellClass = onClose
    ? "flex h-dvh w-52 max-w-[85vw] shrink-0 flex-col border-r-brutal border-black bg-nv-canvas"
    : "sticky top-0 flex h-screen w-52 shrink-0 flex-col border-r-brutal border-black bg-nv-canvas";

  return (
    <aside className={shellClass}>
      {onClose ? (
        <div className="flex items-center justify-between border-b-brutal border-black bg-nv-paper px-3 py-2">
          <span className="text-[10px] font-black uppercase tracking-wide">
            Menu
          </span>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="border-brutal border-black bg-nv-paper px-2 py-1 text-[10px] font-black uppercase tracking-wide outline-none focus-visible:ring-2 focus-visible:ring-nv-violet"
          >
            Close
          </button>
        </div>
      ) : null}
      <Link
        href="/home"
        onClick={onNavigate}
        className="flex flex-row items-center gap-2 border-b-brutal border-black bg-nv-teal/80 px-4 py-5 text-white"
      >
        <Image
          src={uprightLogo}
          alt="Upright logo"
          className="h-auto w-18"
          priority
        />
        <p className="text-sm font-black lowercase tracking-wide">upright</p>
      </Link>

      <nav className="flex flex-1 flex-col gap-2 overflow-y-auto p-3" aria-label="Main">
        <Link
          href="/home"
          onClick={onNavigate}
          className={`${brutalChrome} block px-3 py-2.5 text-xs font-black uppercase tracking-wide ${
            pathname === "/home"
              ? "bg-nv-violet text-white"
              : "bg-nv-paper hover:bg-nv-cyan/20"
          }`}
        >
          Home
        </Link>
        {isPlatformAdmin && (
          <Link
            href="/admin"
            onClick={onNavigate}
            className={`${brutalChrome} block px-3 py-2.5 text-xs font-black uppercase tracking-wide ${
              pathname === "/admin" || pathname.startsWith("/admin/")
                ? "bg-nv-violet text-white"
                : "bg-nv-paper hover:bg-nv-cyan/20"
            }`}
          >
            Admin
          </Link>
        )}
        {NAV_SECTIONS.map((section) => (
          <NavDropdown
            key={section.id}
            section={section}
            pathname={pathname}
            isOpen={openSections[section.id]}
            onToggle={() => toggleSection(section.id)}
            onNavigate={onNavigate}
          />
        ))}
        <a
          href="/help"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavigate}
          className={`${brutalBorderSm} block px-3 py-2.5 text-xs font-black uppercase tracking-wide bg-nv-paper hover:bg-nv-cyan/20`}
        >
          Help
        </a>
      </nav>

      <div className={`mt-auto border-t-brutal border-black bg-nv-paper p-3`}>
        <Link
          href="/profile"
          onClick={onNavigate}
          className={`mb-2 flex items-center gap-3 rounded-none p-1 transition-colors ${
            pathname === "/profile" || pathname === "/client"
              ? "bg-nv-cyan/30"
              : "hover:bg-nv-canvas"
          }`}
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center border-brutal-xs border-black bg-nv-violet text-xs font-black uppercase text-white"
            aria-hidden
          >
            {(user?.name ?? "U")
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate text-[11px] font-black uppercase tracking-wide">
              {user?.name ?? "User"}
            </span>
            <span className="block truncate text-[10px] font-medium text-nv-ink/60">
              {user?.client_name ?? "Client"}
            </span>
            <span className="block truncate text-[10px] font-bold uppercase tracking-wide text-nv-violet">
              {ROLE_LABELS[user?.role] ?? user?.role ?? "User"}
            </span>
          </span>
        </Link>
        <div className="mb-2 flex items-stretch gap-1">
          <ChangelogLink
            onClick={onNavigate}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap border-brutal-xs border-black bg-nv-paper px-1 py-1 text-[10px] font-black uppercase tracking-wide"
            dotClassName="inline-block h-2 w-2 shrink-0 rounded-full bg-nv-violet"
          />
          <Link
            href="/feedback"
            onClick={onNavigate}
            aria-current={pathname === "/feedback" ? "page" : undefined}
            className="inline-flex min-w-0 flex-1 items-center justify-center whitespace-nowrap border-brutal-xs border-black bg-nv-paper px-1 py-1 text-center text-[10px] font-black uppercase tracking-wide"
          >
            Feedback
          </Link>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          aria-disabled={impersonating ? "true" : undefined}
          title={impersonating ? VIEW_AS_TOOLTIP : undefined}
          className={`w-full border-brutal-xs border-black bg-nv-paper px-2 py-1 text-[10px] font-black uppercase tracking-wide ${
            impersonating ? "cursor-not-allowed opacity-45" : ""
          }`}
        >
          Log out
        </button>
        {user?.role === "founder" && (
          <button
            type="button"
            onClick={() => void handleBilling()}
            aria-disabled={impersonating ? "true" : undefined}
            title={impersonating ? VIEW_AS_TOOLTIP : undefined}
            className={`mt-2 w-full border-brutal-xs border-black bg-nv-cyan/30 px-2 py-1 text-[10px] font-black uppercase tracking-wide ${
              impersonating ? "cursor-not-allowed opacity-45" : ""
            }`}
          >
            Billing
          </button>
        )}
      </div>
    </aside>
  );
}
