"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronsUpDown,
  CreditCard,
  FileBarChart2,
  Link2,
  Megaphone,
  Menu,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { setupText } from "@/lib/use-setup";
import { useApp } from "@/context/AppContext";
import { Brand, ThemeToggle } from "@/components/Brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { AuthControls } from "@/components/AuthControls";
import { isLifetimeExpiry } from "@/lib/config";
import { formatDateShort } from "@/lib/calculations";
import type { AppTab } from "@/lib/types";

interface AppShellProps {
  children: React.ReactNode;
  onOpenOnboarding: () => void;
}

const MENU_LABEL = { fr: "Menu", ar: "القائمة", en: "Menu" };
const LIFETIME_LABEL = { fr: "Offert à vie", ar: "مجاني مدى الحياة", en: "Free for life" };
const ROW =
  "flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 text-start text-sm text-body hover:bg-subtle hover:text-ink [&>svg]:size-[18px] [&>svg]:shrink-0 [&>svg]:text-muted";

export function AppShell({ children, onOpenOnboarding }: AppShellProps) {
  const {
    t,
    locale,
    cloudConnected,
    isFounder,
    canCreateBuilding,
    data,
    activeBuilding,
    activeBuildingRole,
    openTicketsCount,
    setActiveBuildingId,
    activeTab,
    setActiveTab,
    planAccess,
    showToast,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menuOpen]);

  const navItems: {
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badgeCount?: number;
  }[] = [
    { id: "payments", label: t.nav.payments, icon: Wallet },
    { id: "expenses", label: t.nav.expenses, icon: Receipt },
    { id: "community", label: t.nav.community, icon: Megaphone, badgeCount: openTicketsCount },
    { id: "report", label: t.nav.report, icon: FileBarChart2 },
    { id: "subscription", label: t.nav.subscription, icon: CreditCard },
    { id: "settings", label: t.nav.settings, icon: Settings },
  ];
  // Six tabs do not fit a phone; the subscription is in the menu there.
  const phoneItems = navItems.filter((item) => item.id !== "subscription");

  const goTo = (tab: AppTab) => {
    setMenuOpen(false);
    setActiveTab(tab);
  };

  const handleCopyPortalLink = () => {
    if (typeof window === "undefined") return;
    navigator.clipboard?.writeText(`${window.location.origin}/r/${activeBuilding.shareSlug}`);
    setMenuOpen(false);
    showToast(t.header.linkCopied);
  };

  const canAdd = !cloudConnected || canCreateBuilding;
  const showAdmin = isFounder || !cloudConnected;
  const planStatus =
    planAccess.mode === "trial"
      ? `${planAccess.daysRemaining} ${t.banners.trialDaysLeft}`
      : planAccess.mode === "expired"
        ? t.banners.expiredTitle
        : isLifetimeExpiry(activeBuilding.planExpiresAt)
          ? LIFETIME_LABEL[locale]
          : activeBuilding.planExpiresAt
            ? `${t.banners.activeUntil} ${formatDateShort(activeBuilding.planExpiresAt, locale)}`
            : t.banners.activePlanTitle;

  const buildingSelect = (id: string, className: string) => (
    <div className={`relative min-w-0 ${className}`}>
      <select
        id={id}
        aria-label={t.header.switchBuilding}
        value={activeBuilding.id}
        onChange={(e) => setActiveBuildingId(e.target.value)}
        className="h-10 w-full cursor-pointer appearance-none truncate rounded-[10px] bg-transparent ps-3 pe-9 text-base font-semibold text-ink hover:bg-subtle sm:text-sm"
      >
        {data.buildings.map((b) => (
          <option key={b.id} value={b.id}>
            {b.complexName ? `${b.name} · ${b.complexName}` : b.name}
          </option>
        ))}
      </select>
      <ChevronsUpDown className="pointer-events-none absolute end-3 top-3 size-4 text-muted" />
    </div>
  );

  const portalRows = (
    <>
      <button type="button" onClick={handleCopyPortalLink} className={ROW}>
        <Link2 />
        <span className="min-w-0 flex-1 truncate">{t.settings.copyPortal}</span>
      </button>
      <Link href={`/r/${activeBuilding.shareSlug}`} target="_blank" className={ROW}>
        <ArrowUpRight className="rtl:-scale-x-100" />
        <span className="min-w-0 flex-1 truncate">{t.settings.openPortal}</span>
      </Link>
    </>
  );

  const newBuildingRow = canAdd && (
    <button
      type="button"
      onClick={() => {
        setMenuOpen(false);
        onOpenOnboarding();
      }}
      className={ROW}
    >
      <Plus />
      <span className="min-w-0 flex-1 truncate">{setupText(locale)[0]}</span>
    </button>
  );

  const adminRow = showAdmin && (
    <Link href="/admin" className={ROW}>
      <ShieldCheck />
      <span>{t.header.adminLink}</span>
    </Link>
  );

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Computer: everything lives in one side column */}
      <aside className="no-print fixed inset-y-0 start-0 z-30 hidden w-60 flex-col overflow-y-auto border-e border-line bg-panel p-3 lg:flex">
        <Brand href="/landing" className="px-3 py-2" />

        <div className="mt-3">
          {buildingSelect("building-side", "w-full")}
          <p className="flex items-center gap-1.5 px-3 text-xs text-muted">
            <span className="truncate">{activeBuilding.city}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{t.header.roleBadge[activeBuildingRole]}</span>
          </p>
          {!cloudConnected && <span className="tag tag-warn mx-3 mt-2">{t.header.localMode}</span>}
        </div>

        <nav className="mt-5 space-y-0.5">
          {navItems.map(({ id, label, icon: Icon, badgeCount }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => goTo(id)}
                className={`${ROW} aria-[current=page]:bg-subtle aria-[current=page]:font-medium aria-[current=page]:text-ink aria-[current=page]:[&>svg]:text-ink`}
              >
                <Icon strokeWidth={1.8} />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {badgeCount ? <span className="tag tag-warn tabular-nums">{badgeCount}</span> : null}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto space-y-0.5 pt-6">
          {portalRows}
          {newBuildingRow}
          {adminRow}
          <button type="button" onClick={() => goTo("subscription")} className={ROW}>
            <span className="grid size-[18px] shrink-0 place-items-center">
              <span
                className={`size-2 rounded-full ${
                  planAccess.mode === "expired" ? "bg-bad" : planAccess.mode === "trial" ? "bg-warn" : "bg-good"
                }`}
              />
            </span>
            <span className="min-w-0 flex-1 truncate">{planStatus}</span>
          </button>
          <div className="border-t border-line pt-2">
            <AuthControls variant="sidebar" />
            <div className="flex items-center justify-between">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:ps-60">
        {/* Phone and tablet: one row */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-1 border-b border-line bg-canvas px-2 sm:px-5 lg:hidden">
          {buildingSelect("building-top", "max-w-xs flex-1")}
          <div className="ms-auto flex shrink-0 items-center gap-1">
            {!cloudConnected && <span className="tag tag-warn max-[380px]:hidden">{t.header.localMode}</span>}
            <AuthControls variant="header" />
            <button
              type="button"
              aria-label={MENU_LABEL[locale]}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="btn btn-icon btn-ghost"
            >
              <Menu className="!size-5" />
            </button>
          </div>
        </header>

        {menuOpen && (
          <div
            className="ss-animate-backdrop fixed inset-0 z-50 flex items-end bg-black/50 lg:hidden"
            onClick={() => setMenuOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={MENU_LABEL[locale]}
              className="ss-animate-modal max-h-full w-full overflow-y-auto rounded-t-2xl bg-surface p-3 pb-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-1">
                <p className="min-w-0 truncate px-3 text-sm text-muted">
                  {[activeBuilding.city, t.header.roleBadge[activeBuildingRole]].filter(Boolean).join(" · ")}
                </p>
                <button
                  type="button"
                  aria-label={t.common.close}
                  onClick={() => setMenuOpen(false)}
                  className="btn btn-icon btn-ghost"
                >
                  <X />
                </button>
              </div>
              <button type="button" onClick={() => goTo("subscription")} className={ROW}>
                <CreditCard />
                <span className="flex-1">{t.nav.subscription}</span>
                <span className="text-xs text-muted">{planStatus}</span>
              </button>
              {portalRows}
              {newBuildingRow}
              {adminRow}
              <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
                <LanguageSwitcher />
                <ThemeToggle />
              </div>
            </div>
          </div>
        )}

        {planAccess.mode === "trial" && (
          <button
            type="button"
            onClick={() => goTo("subscription")}
            className="no-print flex w-full cursor-pointer items-center justify-between gap-3 border-b border-line px-4 py-2 text-start text-sm text-muted hover:text-ink sm:px-8 lg:hidden"
          >
            <span className="truncate">
              {t.banners.trialTitle} · {planStatus}
            </span>
            <span className="shrink-0 font-medium text-ink">{t.banners.upgradeCta}</span>
          </button>
        )}

        {planAccess.mode === "expired" && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-bad-soft px-4 py-3 text-sm text-bad sm:px-8">
            <p className="min-w-0 flex-1 basis-60">
              <strong className="font-semibold">{t.banners.expiredTitle}.</strong> {t.banners.expiredDesc}
            </p>
            <button type="button" onClick={() => goTo("subscription")} className="btn btn-sm btn-primary">
              {t.banners.upgradeCta}
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-8 lg:pt-8 lg:pb-12">{children}</main>
      </div>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1">
          {phoneItems.map(({ id, label, icon: Icon, badgeCount }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => goTo(id)}
                className="relative flex h-15 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 text-xs text-muted aria-[current=page]:font-medium aria-[current=page]:text-ink"
              >
                <Icon className="size-[22px]" strokeWidth={isActive ? 2 : 1.7} />
                <span className="max-w-full truncate px-0.5">{label}</span>
                {badgeCount ? (
                  <span className="absolute start-1/2 top-2 ms-2 size-2 rounded-full border-2 border-canvas bg-warn box-content" />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
