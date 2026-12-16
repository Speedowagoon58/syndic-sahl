"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, Eye, KeyRound, Lock, MessageCircle, Moon, Plus, ShieldAlert, Sun, X } from "lucide-react";
import { useUser } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useAuthEnabled } from "@/components/AuthAvailability";
import { AuthControls } from "@/components/AuthControls";
import { isLifetimeExpiry, LIFETIME_EXPIRES_ISO, LIFETIME_TRIAL_DAYS, PLANS, TRIAL_DAYS } from "@/lib/config";
import {
  formatDateShort,
  formatMAD,
  getBuildingReferenceCode,
  getPlanAccess,
} from "@/lib/calculations";
import { buildFounderAccessInviteMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import { ReceiptLightbox } from "@/components/ReceiptLightbox";
import { LoadingScreen } from "@/components/LoadingScreen";
import type { Building, PlatformAccessGrant, SubscriptionRequest } from "@/lib/types";

type DirectoryAccount = { id: string; fullName: string; email: string; buildingIds: string[] };

function computeFutureTrialIso(days = TRIAL_DAYS): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function ClerkAdminGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useUser();
  const { workspaceReady, cloudConnected, isFounder, t, theme, toggleTheme } =
    useApp();

  if (!isLoaded || !workspaceReady) {
    return <LoadingScreen statusText={t.common.loading} />;
  }

  if (!isSignedIn) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F6F6F4] p-4 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.admin.backToApp}
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? t.header.lightMode : t.header.darkMode}
            className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
        </header>

        <main className="mx-auto w-full max-w-sm py-12">
          <div className="rounded-xl border border-zinc-200/90 bg-white p-6 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              <Lock className="h-4 w-4" />
            </div>
            <h1 className="mt-4 text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              {t.admin.protectedTitle}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {t.admin.protectedDesc}
            </p>
            <Link
              href="/sign-in?redirect_url=%2Fadmin"
              className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {t.admin.signInGoogleBtn}
            </Link>
          </div>
        </main>
        <div />
      </div>
    );
  }

  if (cloudConnected && !isFounder) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F6F6F4] p-4 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.admin.backToApp}
          </Link>
          <div className="flex items-center gap-2">
            <AuthControls variant="header" />
            <LanguageSwitcher />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t.header.lightMode : t.header.darkMode}
              className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-md py-12">
          <div className="rounded-xl border border-zinc-200/90 bg-white p-6 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <h1 className="mt-4 text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              {t.admin.founderOnlyTitle}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {t.admin.founderOnlyDesc}
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {t.admin.backToApp}
            </Link>
          </div>
        </main>
        <div />
      </div>
    );
  }

  return <>{children}</>;
}

function AdminDashboardContent() {
  const {
    hydrated,
    cloudConnected,
    isFounder,
    data,
    locale,
    whatsappLang,
    theme,
    toggleTheme,
    t,
    adminApproveRequest,
    adminRejectRequest,
    adminActivateBuilding,
    adminSetBuildingExpired,
    adminRestoreBuildingTrial,
    showToast,
    toast,
  } = useApp();

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [globalBuildings, setGlobalBuildings] = useState<Building[] | null>(null);
  const [globalUnitCounts, setGlobalUnitCounts] = useState<Record<string, number> | null>(null);
  const [globalRequests, setGlobalRequests] = useState<SubscriptionRequest[] | null>(null);
  const [accessGrants, setAccessGrants] = useState<PlatformAccessGrant[]>([]);
  const [forbiddenPlatform, setForbiddenPlatform] = useState(false);

  const [grantEmail, setGrantEmail] = useState("");
  const [grantName, setGrantName] = useState("");
  const [grantBuilding, setGrantBuilding] = useState("");
  const [grantPhone, setGrantPhone] = useState("");
  const [grantTrialDays, setGrantTrialDays] = useState(TRIAL_DAYS);
  const [grantMaxBuildings, setGrantMaxBuildings] = useState(1);
  const [grantSubmitting, setGrantSubmitting] = useState(false);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryTerm, setDirectoryTerm] = useState("");
  const [directoryAccounts, setDirectoryAccounts] = useState<DirectoryAccount[] | null>(null);
  const [directoryNext, setDirectoryNext] = useState<number | null>(null);
  const [directoryBusy, setDirectoryBusy] = useState(false);
  const [directoryError, setDirectoryError] = useState(false);
  const [selectedSyndic, setSelectedSyndic] = useState<DirectoryAccount | null>(null);
  const [pendingLifetime, setPendingLifetime] = useState<{ buildingId: string; userId: string | null; months?: 6 | 12 } | null>(null);
  const [lifetimeBusy, setLifetimeBusy] = useState(false);
  const directoryLabel = (fr: string, ar: string, en: string) => ({ fr, ar, en })[locale];
  const selectedGrant = selectedSyndic?.email
    ? accessGrants.find((grant) => grant.email.toLowerCase() === selectedSyndic.email.toLowerCase())
    : undefined;

  async function searchSyndics(query: string, offset = 0) {
    if (directoryBusy) return;
    setDirectoryBusy(true);
    setDirectoryError(false);
    try {
      const params = new URLSearchParams({ q: query.trim(), offset: String(offset) });
      const response = await fetch("/api/admin/syndics?" + params, { cache: "no-store" });
      if (!response.ok) throw new Error("directory_unavailable");
      const result: { users: DirectoryAccount[]; nextOffset: number | null } = await response.json();
      setDirectoryAccounts((previous) => offset ? [...(previous ?? []), ...result.users] : result.users);
      setDirectoryNext(result.nextOffset);
      setDirectoryTerm(query);
    } catch {
      setDirectoryError(true);
    } finally {
      setDirectoryBusy(false);
    }
  }

  function selectSyndic(account: DirectoryAccount) {
    setPendingLifetime(null);
    setSelectedSyndic(account);
    const grant = account.email
      ? accessGrants.find((entry) => entry.email.toLowerCase() === account.email.toLowerCase())
      : undefined;
    setGrantEmail(account.email);
    setGrantName(grant?.fullName || account.fullName);
    setGrantBuilding(grant?.buildingName ?? "");
    setGrantPhone(grant?.phone ?? "");
    setGrantTrialDays(grant?.trialDays ?? TRIAL_DAYS);
    setGrantMaxBuildings(grant?.maxBuildings ?? 1);
  }

  async function saveSyndicDetails() {
    if (!selectedSyndic || !selectedGrant || grantSubmitting) return;
    setGrantSubmitting(true);
    try {
      const response = await fetch("/api/admin/syndics", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedSyndic.id, grantId: selectedGrant.id,
          fullName: grantName, phone: grantPhone, buildingName: grantBuilding,
        }),
      });
      const result: { grant?: PlatformAccessGrant } = await response.json();
      if (!response.ok || !result.grant) throw new Error("details_not_saved");
      setAccessGrants((previous) => previous.map((grant) =>
        grant.id === result.grant!.id ? result.grant! : grant
      ));
      showToast(t.common.saved);
    } catch {
      showToast(t.common.syncErrorToast);
    } finally {
      setGrantSubmitting(false);
    }
  }


  useEffect(() => {
    if (!hydrated || !cloudConnected || !isFounder) return;
    let active = true;
    fetch("/api/admin")
      .then(async (res) => {
        if (!active) return;
        if (res.status === 403) {
          setForbiddenPlatform(true);
          return;
        }
        if (!res.ok) return;
        const json = await res.json();
        if (!active || json.mode !== "neon") return;
        setGlobalBuildings(json.buildings ?? []);
        setGlobalUnitCounts(json.unitCounts ?? {});
        setGlobalRequests(json.subscriptionRequests ?? []);
        setAccessGrants(json.accessGrants ?? []);
      })
      .catch(() => {
        // Fallback to AppContext workspace state
      });
    return () => {
      active = false;
    };
  }, [cloudConnected, hydrated, isFounder]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F6F4] text-xs text-zinc-400 dark:bg-[#09090B]">
        {t.common.loading}
      </div>
    );
  }

  if (forbiddenPlatform) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F6F4] p-4 dark:bg-[#09090B]">
        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-[#111113]">
          <ShieldAlert className="mx-auto h-6 w-6 text-red-500" />
          <h1 className="mt-3 text-sm font-semibold text-zinc-950 dark:text-zinc-100">
            {t.admin.founderOnlyTitle}
          </h1>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            {t.admin.founderOnlyDesc}
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
          >
            {t.admin.backToApp}
          </Link>
        </div>
      </div>
    );
  }

  const buildings = globalBuildings ?? data.buildings;
  const requests = globalRequests ?? data.subscriptionRequests;

  const pendingRequests = requests.filter((r) => r.status === "pending");
  const paidBuildingsCount = buildings.filter(
    (b) => b.planStatus === "active"
  ).length;
  const estimatedArr = paidBuildingsCount * PLANS.annual.priceMAD;

  const handleApprove = (req: SubscriptionRequest) => {
    const months = PLANS[req.plan].months;
    const expires = new Date();
    expires.setMonth(expires.getMonth() + months);
    const expiresIso = expires.toISOString();

    adminApproveRequest(req.id);
    if (!data.buildings.some((b) => b.id === req.buildingId)) {
      adminActivateBuilding(req.buildingId, months);
    }

    if (globalRequests) {
      setGlobalRequests((prev) =>
        prev
          ? prev.map((r) =>
              r.id === req.id ? { ...r, status: "approved" } : r
            )
          : prev
      );
    }
    if (globalBuildings) {
      setGlobalBuildings((prev) =>
        prev
          ? prev.map((b) =>
              b.id === req.buildingId
                ? { ...b, planStatus: "active", planExpiresAt: expiresIso }
                : b
            )
          : prev
      );
    }
  };

  const handleReject = (reqId: string) => {
    adminRejectRequest(reqId);
    if (globalRequests) {
      setGlobalRequests((prev) =>
        prev
          ? prev.map((r) =>
              r.id === reqId ? { ...r, status: "rejected" } : r
            )
          : prev
      );
    }
  };

  const handleActivateBuilding = (buildingId: string, months: number) => {
    const expires = new Date();
    expires.setMonth(expires.getMonth() + months);
    const expiresIso = months === 1200 ? LIFETIME_EXPIRES_ISO : expires.toISOString();
    adminActivateBuilding(buildingId, months);
    if (globalBuildings) {
      setGlobalBuildings((prev) =>
        prev
          ? prev.map((b) =>
              b.id === buildingId
                ? { ...b, planStatus: "active", planExpiresAt: expiresIso }
                : b
            )
          : prev
      );
    }
  };

  async function applyLifetime() {
    if (!pendingLifetime || lifetimeBusy || !cloudConnected || !isFounder) return;
    const { buildingId, userId, months } = pendingLifetime;
    if (userId !== (selectedSyndic?.id ?? null) ||
        (selectedSyndic && !selectedSyndic.buildingIds.includes(buildingId))) {
      setPendingLifetime(null);
      return;
    }
    if (!userId) {
      handleActivateBuilding(buildingId, 1200);
      setPendingLifetime(null);
      return;
    }
    setLifetimeBusy(true);
    try {
      const response = await fetch("/api/admin/syndics", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(months
          ? { action: "extend_subscription", userId, buildingId, months }
          : { action: "grant_lifetime", userId, buildingId }),
      });
      const result = await response.json();
      if (response.status === 409) {
        setPendingLifetime(null);
        showToast(directoryLabel("Cet immeuble bénéficie déjà du VIP à vie.", "هذا المبنى لديه بالفعل اشتراك مدى الحياة.", "This building already has free lifetime VIP."));
        return;
      }
      if (!response.ok || !result.ok || result.buildingId !== buildingId ||
          result.planStatus !== "active" || typeof result.planExpiresAt !== "string" ||
          !Number.isFinite(Date.parse(result.planExpiresAt)) ||
          (!months && !isLifetimeExpiry(result.planExpiresAt))) {
        throw new Error("lifetime_not_saved");
      }
      setGlobalBuildings((previous) => (previous ?? buildings).map((building) =>
        building.id === buildingId
          ? { ...building, planStatus: "active", planExpiresAt: result.planExpiresAt }
          : building));
      setPendingLifetime(null);
      showToast(t.common.saved);
    } catch {
      showToast(t.common.syncErrorToast);
    } finally {
      setLifetimeBusy(false);
    }
  }

  const handleExpireBuilding = (buildingId: string) => {
    const pastIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    adminSetBuildingExpired(buildingId);
    if (globalBuildings) {
      setGlobalBuildings((prev) =>
        prev
          ? prev.map((b) =>
              b.id === buildingId
                ? {
                    ...b,
                    planStatus: "expired",
                    trialEndsAt: pastIso,
                    planExpiresAt: pastIso,
                  }
                : b
            )
          : prev
      );
    }
  };

  const handleRestoreTrial = (buildingId: string) => {
    const futureIso = computeFutureTrialIso(TRIAL_DAYS);
    adminRestoreBuildingTrial(buildingId);
    if (globalBuildings) {
      setGlobalBuildings((prev) =>
        prev
          ? prev.map((b) =>
              b.id === buildingId
                ? {
                    ...b,
                    planStatus: "trial",
                    trialEndsAt: futureIso,
                    planExpiresAt: null,
                  }
                : b
            )
          : prev
      );
    }
  };

  const handleGrantAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantEmail.trim() || grantSubmitting) return;
    setGrantSubmitting(true);
    try {
      const res = await fetch("/api/admin/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "grant_access",
          payload: {
            email: grantEmail.trim(),
            fullName: grantName.trim(),
            buildingName: grantBuilding.trim(),
            phone: grantPhone.trim(),
            trialDays: grantTrialDays,
            maxBuildings: grantMaxBuildings,
          },
        }),
      });
      const json = (await res.json()) as { ok?: boolean; grant?: PlatformAccessGrant };
      if (res.ok && json.ok && json.grant) {
        setAccessGrants((prev) => {
          const filtered = prev.filter((g) => g.id !== json.grant!.id);
          return [json.grant!, ...filtered];
        });
        setSelectedSyndic(null);
        setGrantEmail("");
        setGrantName("");
        setGrantBuilding("");
        setGrantPhone("");
        showToast(t.common.saved);
      } else {
        showToast(t.common.syncErrorToast);
      }
    } catch {
      showToast(t.common.syncErrorToast);
    } finally {
      setGrantSubmitting(false);
    }
  };

  const handleUpdateGrantStatus = async (
    grantId: string,
    status: "approved" | "revoked" | "pending",
    trialDays?: number,
    maxBuildings?: number
  ) => {
    try {
      const res = await fetch("/api/admin/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_grant_status",
          payload: { grantId, status, trialDays, maxBuildings },
        }),
      });
      const json = (await res.json()) as { ok?: boolean; grant?: PlatformAccessGrant };
      if (res.ok && json.ok && json.grant) {
        setAccessGrants((prev) =>
          prev.map((g) => (g.id === grantId ? json.grant! : g))
        );
        showToast(t.common.saved);
      } else {
        showToast(t.common.syncErrorToast);
      }
    } catch {
      showToast(t.common.syncErrorToast);
    }
  };

  const getActivateUrl = (token: string) =>
    typeof window !== "undefined" ? `${window.location.origin}/activate/${token}` : `/activate/${token}`;

  const handleCopyActivateLink = (token: string) => {
    if (typeof window === "undefined") return;
    navigator.clipboard?.writeText(getActivateUrl(token));
    showToast(t.admin.activateLinkCopied);
  };

  const pendingGrants = accessGrants.filter((g) => g.status === "pending");
  const managedGrants = accessGrants.filter((g) => g.status !== "pending");

  return (
    <div className="min-h-screen bg-[#F6F6F4] pb-12 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
      <header className="border-b border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-[#111113]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
              S
            </div>
            <div>
              <h1 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                {t.admin.title}
              </h1>
              <p className="text-xs text-zinc-400 dark:text-zinc-500">
                {t.admin.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AuthControls variant="header" />
            <LanguageSwitcher />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t.header.lightMode : t.header.darkMode}
              title={theme === "dark" ? t.header.lightMode : t.header.darkMode}
              className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.admin.backToApp}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
        <div className="grid grid-cols-2 divide-y divide-zinc-200/80 overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-2xs dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#111113] sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
          <div className="p-5">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-400">
              {t.admin.totalBuildings}
            </span>
            <p className="mt-2 tabular-nums text-2xl font-semibold text-zinc-950 dark:text-zinc-100">
              {buildings.length}
            </p>
          </div>
          <div className="p-5">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-400">
              {t.admin.paidBuildings}
            </span>
            <p className="mt-2 tabular-nums text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
              {paidBuildingsCount}
            </p>
          </div>
          <div className="p-5">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-400">
              {t.admin.pendingRequests}
            </span>
            <p className="mt-2 tabular-nums text-2xl font-semibold text-zinc-950 dark:text-zinc-100">
              {pendingRequests.length}
            </p>
          </div>
          <div className="p-5">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-400">
              {t.admin.estimatedArr}
            </span>
            <p className="mt-2 tabular-nums text-2xl font-semibold text-zinc-950 dark:text-zinc-100">
              {formatMAD(estimatedArr, locale)}
            </p>
          </div>
        </div>

        {cloudConnected && isFounder && (
          <section aria-labelledby="syndic-directory" className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#111113]">
            <h2 id="syndic-directory" className="text-sm font-semibold">
              {directoryLabel("Comptes syndics inscrits", "حسابات السنديك المسجّلة", "Registered building managers")}
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              {directoryLabel("Sélectionnez un compte pour gérer son accès ou les abonnements de ses immeubles.", "اختر حسابًا لإدارة وصوله أو اشتراكات عماراته.", "Select an account to manage its access or its buildings’ subscriptions.")}
            </p>
            <Link href={"/admin/demo?lang=" + locale} className="mt-2 inline-flex text-xs font-semibold underline underline-offset-2">
              {directoryLabel("Tester avec des profils fictifs", "اختبر باستخدام حسابات تجريبية", "Try with dummy profiles")}
            </Link>
            <form onSubmit={(event) => { event.preventDefault(); void searchSyndics(directoryQuery); }} className="mt-3 flex flex-wrap gap-2">
              <input type="search" maxLength={120} aria-label={directoryLabel("Nom ou e-mail", "الاسم أو البريد الإلكتروني", "Name or email")}
                placeholder={directoryLabel("Nom ou e-mail", "الاسم أو البريد الإلكتروني", "Name or email")}
                value={directoryQuery} onChange={(event) => setDirectoryQuery(event.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700" />
              <button type="submit" disabled={directoryBusy} className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900">
                {directoryLabel("Rechercher / afficher", "بحث / عرض", "Search / show all")}
              </button>
            </form>
            {directoryBusy && <p role="status" className="mt-2 text-xs">{t.common.loading}</p>}
            {directoryError && <p role="alert" className="mt-2 text-xs text-red-600">{t.common.syncErrorToast}</p>}
            {directoryAccounts?.length === 0 && <p className="mt-3 text-xs">{directoryLabel("Aucun compte trouvé.", "لم يتم العثور على أي حساب.", "No accounts found.")}</p>}
            <ul className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800">
              {directoryAccounts?.map((account) => (
                <li key={account.id}>
                  <button type="button" aria-pressed={selectedSyndic?.id === account.id}
                    onClick={() => selectSyndic(account)}
                    className="w-full break-words rounded-lg px-2 py-2 text-start text-xs hover:bg-zinc-100 aria-pressed:bg-zinc-100 dark:hover:bg-zinc-800 dark:aria-pressed:bg-zinc-800">
                    <span className="block font-semibold">{account.fullName || account.email || directoryLabel("Compte sans nom", "حساب بدون اسم", "Unnamed account")}</span>
                    <span className="block text-zinc-500">{account.email || directoryLabel("E-mail principal non vérifié", "البريد الرئيسي غير مؤكّد", "Primary email not verified")}</span>
                  </button>
                </li>
              ))}
            </ul>
            {directoryNext !== null && (
              <button type="button" disabled={directoryBusy} onClick={() => void searchSyndics(directoryTerm, directoryNext)} className="mt-2 text-xs font-medium underline">
                {directoryLabel("Afficher plus", "عرض المزيد", "Show more")}
              </button>
            )}
            {selectedSyndic && (
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                <span>{selectedSyndic.fullName || selectedSyndic.email}</span>
                {selectedSyndic.email && <a className="underline" href="#syndic-access-form">{directoryLabel("Accès et coordonnées", "الوصول وبيانات الاتصال", "Access and contact details")}</a>}
                {selectedSyndic.buildingIds.length > 0
                  ? <a className="underline" href="#syndic-building-subscriptions">{directoryLabel("Abonnements des immeubles", "اشتراكات العمارات", "Building subscriptions")}</a>
                  : <span>{directoryLabel("Aucun immeuble associé", "لا توجد عمارة مرتبطة", "No linked buildings")}</span>}
                <button type="button" className="underline" onClick={() => { setPendingLifetime(null); setSelectedSyndic(null); setGrantEmail(""); setGrantName(""); setGrantBuilding(""); setGrantPhone(""); setGrantTrialDays(TRIAL_DAYS); setGrantMaxBuildings(1); }}>
                  {directoryLabel("Effacer la sélection", "إلغاء التحديد", "Clear selection")}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Founder Private Access & 30-Day Trial Control */}
        <div className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-2xs dark:border-zinc-800 dark:bg-[#111113]">
          <div className="border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                {t.admin.accessControlTitle}
              </h2>
            </div>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {t.admin.accessControlDesc}
            </p>
          </div>

          <form
            id="syndic-access-form"
            onSubmit={handleGrantAccess}
            className="grid grid-cols-1 gap-3 border-b border-zinc-100 bg-zinc-50/60 p-5 dark:border-zinc-800 dark:bg-zinc-950/50 sm:grid-cols-6"
          >
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                {t.admin.grantEmailLabel} *
              </label>
              <input
                type="email"
                required
                value={grantEmail}
                onChange={(e) => { setSelectedSyndic(null); setGrantEmail(e.target.value); }}
                placeholder="syndic@gmail.com"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                {t.admin.grantNameLabel}
              </label>
              <input
                type="text"
                value={grantName}
                onChange={(e) => setGrantName(e.target.value)}
                placeholder={directoryLabel("M. Ahmed", "السيد أحمد", "Mr. Ahmed")}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                {t.admin.grantBuildingLabel}
              </label>
              <input
                type="text"
                value={grantBuilding}
                onChange={(e) => setGrantBuilding(e.target.value)}
                placeholder={directoryLabel("Résidence Atlas", "إقامة الأطلس", "Atlas Residence")}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                {t.admin.grantPhoneLabel}
              </label>
              <input
                type="tel"
                value={grantPhone}
                onChange={(e) => setGrantPhone(e.target.value)}
                placeholder="0661..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  {t.admin.grantTrialDaysLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  max={LIFETIME_TRIAL_DAYS}
                  value={grantTrialDays}
                  onChange={(e) => setGrantTrialDays(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 tabular-nums text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  {t.admin.grantMaxBuildingsLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={grantMaxBuildings}
                  onChange={(e) => setGrantMaxBuildings(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 tabular-nums text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
            <div className="sm:col-span-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { days: 90, label: locale === "ar" ? "90 يوماً (عادي)" : locale === "en" ? "90 days (standard)" : "90j (Standard)", vip: false },
                  { days: 180, label: locale === "ar" ? "180 يوماً (6 أشهر)" : locale === "en" ? "180 days (6 months)" : "180j (6 mois)", vip: false },
                  { days: 365, label: locale === "ar" ? "365 يوماً (سنة)" : locale === "en" ? "365 days (1 year)" : "365j (1 an)", vip: false },
                  { days: LIFETIME_TRIAL_DAYS, label: locale === "ar" ? "مجاني مدى الحياة (VIP)" : locale === "en" ? "Free lifetime access (VIP)" : "Gratuit à vie (VIP)", vip: true },
                ].map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => setGrantTrialDays(preset.days)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      grantTrialDays === preset.days
                        ? preset.vip
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : preset.vip
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={grantSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.admin.grantAccessBtn}</span>
              </button>
            {selectedGrant && (
              <button type="button" disabled={grantSubmitting} onClick={() => void saveSyndicDetails()}
                className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium disabled:opacity-50 dark:border-zinc-700">
                {directoryLabel("Enregistrer les coordonnées sans modifier l’accès", "حفظ بيانات الاتصال دون تغيير الوصول", "Save contact details without changing access")}
              </button>
            )}

            </div>
          </form>

          {pendingGrants.length > 0 && (
            <div className="border-b border-zinc-100 dark:border-zinc-800">
              <div className="bg-amber-50/70 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                {t.admin.pendingAccessRequests} ({pendingGrants.length})
              </div>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {pendingGrants.map((g) => (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div>
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {g.fullName || g.email}{" "}
                        <span className="font-mono font-normal text-zinc-500">
                          ({g.email})
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {g.buildingName} {g.city ? `• ${g.city}` : ""} • ~{g.unitsEstimate}{" "}
                        {t.admin.lotsCount} {g.phone ? `• ${g.phone}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateGrantStatus(g.id, "approved", TRIAL_DAYS, g.requestedBuildings || undefined)}
                        className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {t.admin.approveTrial30} {g.requestedBuildings ? " · "+g.requestedBuildings+" 🏢" : ""}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateGrantStatus(g.id, "revoked")}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400"
                      >
                        <X className="h-3.5 w-3.5" />
                        {t.admin.reject}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
              {t.admin.allAccessGrants} ({managedGrants.length})
            </div>
            {managedGrants.length === 0 ? (
              <p className="px-5 pb-5 text-xs text-zinc-400">{t.admin.noAccessGrants}</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {managedGrants.map((g) => {
                  const activateUrl = g.accessToken ? getActivateUrl(g.accessToken) : "";
                  const waHref = activateUrl
                    ? buildWhatsAppUrl(
                        g.phone,
                        buildFounderAccessInviteMessage({
                          lang: whatsappLang,
                          fullName: g.fullName,
                          buildingName: g.buildingName,
                          trialDays: g.trialDays,
                          activateUrl,
                        })
                      )
                    : "";

                  return (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              g.status === "approved"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                                : "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400"
                            }`}
                          >
                            {g.status === "approved"
                              ? g.trialDays >= LIFETIME_TRIAL_DAYS
                                ? locale === "ar"
                                  ? "مجاني مدى الحياة (VIP)"
                                  : locale === "en" ? "Free lifetime access (VIP)" : "Gratuit à vie (VIP)"
                                : `${g.trialDays} ${directoryLabel("j", "يومًا", "days")}`
                              : t.admin.revokeAccess}
                          </span>
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {g.fullName || g.email}
                          </span>
                          <span className="font-mono text-xs text-zinc-400">{g.email}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {g.buildingName || "—"} • max {g.maxBuildings}{" "}
                          {g.claimedAt ? `• ${directoryLabel("Activé le", "تم التفعيل في", "Activated on")} ${formatDateShort(g.claimedAt, locale)}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {g.status === "approved" && g.accessToken && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCopyActivateLink(g.accessToken)}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                            >
                              <Copy className="h-3 w-3" />
                              <span>{t.admin.copyActivateLink}</span>
                            </button>
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-emerald-400"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>{t.admin.sendWhatsAppInvite}</span>
                            </a>
                          </>
                        )}
                        {g.status === "approved" ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateGrantStatus(g.id, "revoked")}
                            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400"
                          >
                            {t.admin.revokeAccess}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUpdateGrantStatus(g.id, "approved", TRIAL_DAYS)}
                            className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
                          >
                            {t.admin.reactivateAccess}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-2xs dark:border-zinc-800 dark:bg-[#111113]">
          <div className="border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              {t.admin.pendingQueue} ({pendingRequests.length})
            </h2>
          </div>

          {pendingRequests.length === 0 ? (
            <p className="p-6 text-xs text-zinc-400">{t.admin.noPending}</p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                        {req.referenceCode}
                      </span>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {req.buildingName}
                      </h3>
                      <span className="tabular-nums text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        • {formatMAD(req.amountMAD, locale)} ({req.channel})
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      {formatDateShort(req.createdAt, locale)}
                      {req.note ? ` — "${req.note}"` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {req.proofPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(req.proofPhotoUrl)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        <Eye className="h-3.5 w-3.5 text-zinc-400" />
                        {t.admin.viewProof}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleApprove(req)}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t.admin.approve}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReject(req.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t.admin.reject}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-2xs dark:border-zinc-800 dark:bg-[#111113]">
          <div className="border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <h2 id="syndic-building-subscriptions" className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              {t.admin.allBuildings}
            </h2>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {selectedSyndic && !buildings.some((building) => selectedSyndic.buildingIds.includes(building.id)) && (
              <p className="px-5 py-3 text-xs text-zinc-500">{directoryLabel("Aucun immeuble associé à ce compte.", "لا توجد عمارة مرتبطة بهذا الحساب.", "No buildings are linked to this account.")}</p>
            )}
            {buildings.filter((building) => !selectedSyndic || selectedSyndic.buildingIds.includes(building.id)).map((b) => {
              const unitsCount =
                globalUnitCounts?.[b.id] ??
                data.apartments.filter(
                  (a) => a.buildingId === b.id && a.active
                ).length;
              const access = getPlanAccess(b, unitsCount);
              const refCode = getBuildingReferenceCode(b.id);

              return (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-zinc-400">
                        {refCode}
                      </span>
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {b.name}
                      </span>
                      <span className="text-xs text-zinc-400">
                        ({b.city} • {unitsCount} {t.admin.lotsCount})
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          access.mode === "expired"
                            ? "bg-red-500"
                            : access.mode === "trial"
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                        }`}
                      />
                      <span className="text-zinc-600 dark:text-zinc-400">
                        {access.mode === "active" &&
                          (isLifetimeExpiry(b.planExpiresAt)
                            ? locale === "ar"
                              ? "مجاني مدى الحياة (VIP)"
                              : locale === "en" ? "Free lifetime access (VIP)" : "Gratuit à vie (VIP)"
                            : `${t.banners.activePlanTitle} (${
                                b.planExpiresAt
                                  ? formatDateShort(b.planExpiresAt, locale)
                                  : ""
                              })`)}
                        {access.mode === "trial" &&
                          `${t.banners.trialTitle} (${access.daysRemaining}j)`}
                        {access.mode === "expired" && t.banners.expiredTitle}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={lifetimeBusy || !cloudConnected || !isFounder || (b.planStatus === "active" && isLifetimeExpiry(b.planExpiresAt))}
                      onClick={() => setPendingLifetime({ buildingId: b.id, userId: selectedSyndic?.id ?? null })}
                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950"
                    >
                      {locale === "ar" ? "مجاني مدى الحياة" : locale === "en" ? "Free lifetime access (VIP)" : "Gratuit à vie (VIP)"}
                    </button>
                    <button
                      type="button"
                      disabled={b.planStatus === "active" && isLifetimeExpiry(b.planExpiresAt)}
                      onClick={() => handleRestoreTrial(b.id)}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      {t.admin.extendTrial30}
                    </button>
                    <button
                      type="button"
                      disabled={b.planStatus === "active" && isLifetimeExpiry(b.planExpiresAt)}
                      onClick={() => selectedSyndic
                        ? setPendingLifetime({ buildingId: b.id, userId: selectedSyndic.id, months: 12 })
                        : handleActivateBuilding(b.id, 12)}
                      className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
                    >
                      {t.admin.activateYear}
                    </button>
                    <button
                      type="button"
                      disabled={b.planStatus === "active" && isLifetimeExpiry(b.planExpiresAt)}
                      onClick={() => selectedSyndic
                        ? setPendingLifetime({ buildingId: b.id, userId: selectedSyndic.id, months: 6 })
                        : handleActivateBuilding(b.id, 6)}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      {t.admin.activateSixMonths}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExpireBuilding(b.id)}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400"
                    >
                      {t.admin.markExpired}
                    </button>
                  </div>
                  {pendingLifetime?.buildingId === b.id && (
                    <div className="w-full space-y-2 rounded-lg border border-emerald-200 p-3 text-xs dark:border-emerald-900" role="group"
                      aria-label={directoryLabel("Confirmer l’abonnement", "تأكيد الاشتراك", "Confirm subscription")}>
                      <p>{pendingLifetime.months
                        ? directoryLabel(`Confirmer la prolongation de ${pendingLifetime.months} mois ?`, `تأكيد تمديد الاشتراك لمدة ${pendingLifetime.months} أشهر؟`, `Confirm the ${pendingLifetime.months}-month extension?`)
                        : directoryLabel("Accorder un accès gratuit à vie, sans paiement, à cet immeuble ?", "منح هذا المبنى اشتراكًا مجانيًا مدى الحياة بدون دفع؟", "Give this building free lifetime access without payment?")}</p>
                      <strong>{b.name}</strong>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={lifetimeBusy} onClick={() => void applyLifetime()}
                          className="rounded-lg bg-emerald-700 px-2.5 py-1.5 font-semibold text-white disabled:opacity-40">
                          {pendingLifetime.months
                            ? directoryLabel("Confirmer la prolongation", "تأكيد التمديد", "Confirm extension")
                            : directoryLabel("Confirmer le VIP à vie", "تأكيد اشتراك مدى الحياة", "Confirm lifetime VIP")}
                        </button>
                        <button type="button" disabled={lifetimeBusy} onClick={() => setPendingLifetime(null)}
                          className="rounded-lg border border-zinc-300 px-2.5 py-1.5 dark:border-zinc-700">
                          {directoryLabel("Annuler", "إلغاء", "Cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {toast && (
        <div className="fixed bottom-6 end-4 z-50 rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl dark:bg-zinc-100 dark:text-zinc-950">
          {toast}
        </div>
      )}

      <ReceiptLightbox
        imageUrl={lightboxUrl}
        onClose={() => setLightboxUrl(null)}
      />
    </div>
  );
}

export default function AdminPage() {
  const authEnabled = useAuthEnabled();

  if (authEnabled) {
    return (
      <ClerkAdminGate>
        <AdminDashboardContent />
      </ClerkAdminGate>
    );
  }

  return <AdminDashboardContent />;
}
