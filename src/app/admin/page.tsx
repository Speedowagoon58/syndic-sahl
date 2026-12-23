"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Eye, Plus, ShieldAlert, X } from "lucide-react";
import { useUser } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import { useAuthEnabled } from "@/components/AuthAvailability";
import { isLifetimeExpiry, LIFETIME_TRIAL_DAYS, PLANS, TRIAL_DAYS } from "@/lib/config";
import {
  formatDateShort,
  formatMAD,
  getBuildingReferenceCode,
  getPlanAccess,
} from "@/lib/calculations";
import { CenteredPage, PageHeader } from "@/components/Brand";
import { Stat, Stats } from "@/components/Stat";
import { ReceiptLightbox } from "@/components/ReceiptLightbox";
import { LoadingScreen } from "@/components/LoadingScreen";
import type { Building, PlatformAccessGrant, SubscriptionRequest } from "@/lib/types";

type DirectoryAccount = { id: string; fullName: string; email: string; buildingIds: string[] };

function ClerkAdminGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useUser();
  const { workspaceReady, cloudConnected, isFounder, t } =
    useApp();

  if (!isLoaded || !workspaceReady) {
    return <LoadingScreen statusText={t.common.loading} />;
  }

  if (!isSignedIn) {
    return (
      <CenteredPage actions={<Link href="/" className="btn btn-sm btn-ghost"><ArrowLeft className="rtl:rotate-180" />{t.admin.backToApp}</Link>}>
          <div>
            <h1 className="page-title">
              {t.admin.protectedTitle}
            </h1>
            <p className="mt-2 leading-relaxed text-body">
              {t.admin.protectedDesc}
            </p>
            <Link
              href="/sign-in?redirect_url=%2Fadmin"
              className="btn btn-primary mt-5 w-full"
            >
              {t.admin.signInGoogleBtn}
            </Link>
          </div>
        </CenteredPage>
    );
  }

  if (cloudConnected && !isFounder) {
    return (
      <CenteredPage auth actions={<Link href="/" className="btn btn-sm btn-ghost"><ArrowLeft className="rtl:rotate-180" />{t.admin.backToApp}</Link>}>
          <div>
            <h1 className="page-title">
              {t.admin.founderOnlyTitle}
            </h1>
            <p className="mt-2 leading-relaxed text-body">
              {t.admin.founderOnlyDesc}
            </p>
            <Link
              href="/"
              className="btn btn-primary mt-5 w-full"
            >
              {t.admin.backToApp}
            </Link>
          </div>
        </CenteredPage>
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
  const [adminReload, setAdminReload] = useState(0);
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
  }, [cloudConnected, hydrated, isFounder, adminReload]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted">
        {t.common.loading}
      </div>
    );
  }

  if (forbiddenPlatform) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4">
        <div className="card w-full max-w-md p-6 text-center">
          <ShieldAlert className="mx-auto h-6 w-6 text-bad" />
          <h1 className="mt-3 text-sm font-semibold text-ink">
            {t.admin.founderOnlyTitle}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {t.admin.founderOnlyDesc}
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-lg bg-ink px-4 py-2 text-sm font-medium text-on-ink"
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

  /** Runs one founder action at a time, then reloads what the server saved. */
  const run = async (action: () => Promise<boolean>) => {
    if (lifetimeBusy) return;
    setLifetimeBusy(true);
    try {
      if (await action()) setAdminReload((n) => n + 1);
    } finally {
      setLifetimeBusy(false);
    }
  };

  const handleApprove = (req: SubscriptionRequest) => run(() => adminApproveRequest(req.id));
  const handleReject = (reqId: string) => run(() => adminRejectRequest(reqId));

  async function applyLifetime() {
    if (!pendingLifetime || lifetimeBusy) return;
    const { buildingId, userId, months } = pendingLifetime;
    if (userId !== (selectedSyndic?.id ?? null) ||
        (selectedSyndic && !selectedSyndic.buildingIds.includes(buildingId))) {
      setPendingLifetime(null);
      return;
    }
    if (!userId) {
      await run(() => adminActivateBuilding(buildingId, months ?? 1200));
      setPendingLifetime(null);
      return;
    }
    if (!cloudConnected || !isFounder) return;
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

  const handleExpireBuilding = (b: Building) => {
    if (!window.confirm(directoryLabel(
      `Bloquer « ${b.name} » maintenant ? L'essai ou l'abonnement s'arrête et le syndic ne pourra plus rien enregistrer.`,
      `إيقاف « ${b.name} » الآن؟ ستنتهي التجربة أو الاشتراك ولن يتمكن السانديك من تسجيل أي شيء.`,
      `Block “${b.name}” now? Its trial or subscription ends and the syndic can no longer record anything.`
    ))) return;
    void run(() => adminSetBuildingExpired(b.id));
  };

  const handleRestoreTrial = (b: Building) => {
    if (b.planStatus === "active" && !window.confirm(directoryLabel(
      `« ${b.name} » a un abonnement payé. Le remplacer par un essai de ${TRIAL_DAYS} jours ?`,
      `لدى « ${b.name} » اشتراك مؤدى. هل تريد تعويضه بتجربة لمدة ${TRIAL_DAYS} يوماً؟`,
      `“${b.name}” has a paid subscription. Replace it with a ${TRIAL_DAYS}-day trial?`
    ))) return;
    void run(() => adminRestoreBuildingTrial(b.id));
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
            userId: selectedSyndic?.id ?? "",
          },
        }),
      });
      const json = (await res.json()) as { ok?: boolean; grant?: PlatformAccessGrant; updatedBuildings?: number };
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
        setAdminReload((n) => n + 1);
        showToast(grantDoneText(json.updatedBuildings ?? 0));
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
      const json = (await res.json()) as { ok?: boolean; grant?: PlatformAccessGrant; updatedBuildings?: number };
      if (res.ok && json.ok && json.grant) {
        setAccessGrants((prev) =>
          prev.map((g) => (g.id === grantId ? json.grant! : g))
        );
        setAdminReload((n) => n + 1);
        showToast(status === "approved" ? grantDoneText(json.updatedBuildings ?? 0) : t.common.saved);
      } else {
        showToast(t.common.syncErrorToast);
      }
    } catch {
      showToast(t.common.syncErrorToast);
    }
  };

  const grantDoneText = (n: number) =>
    n > 0
      ? directoryLabel(`Accès accordé · ${n} immeuble(s) mis à jour`, `تم منح الوصول · تحديث ${n} عمارة`, `Access granted · ${n} building(s) updated`)
      : directoryLabel("Accès accordé · actif dès sa connexion avec cet e-mail", "تم منح الوصول · يسري عند تسجيل دخوله بهذا البريد", "Access granted · active as soon as they sign in with this email");

  const pendingGrants = accessGrants.filter((g) => g.status === "pending");
  const managedGrants = accessGrants.filter((g) => g.status !== "pending");

  return (
    <div className="min-h-screen bg-canvas pb-12 text-ink">
      <PageHeader auth width="max-w-6xl">
        <Link href="/" className="btn btn-sm btn-ghost max-sm:btn-icon" aria-label={t.admin.backToApp}>
          <ArrowLeft className="rtl:rotate-180" />
          <span className="max-sm:hidden">{t.admin.backToApp}</span>
        </Link>
      </PageHeader>

      <main className="mx-auto max-w-6xl space-y-12 px-4 pt-6 sm:px-6">
        <div>
          <h1 className="page-title">{t.admin.title}</h1>
          <p className="page-hint">{t.admin.subtitle}</p>
        </div>

        <Stats columns="grid-cols-2 sm:grid-cols-4">
          <Stat label={t.admin.totalBuildings} value={buildings.length} />
          <Stat label={t.admin.paidBuildings} value={paidBuildingsCount} />
          <Stat label={t.admin.pendingRequests} value={pendingRequests.length} />
          <Stat label={t.admin.estimatedArr} value={formatMAD(estimatedArr, locale)} />
        </Stats>

        {cloudConnected && isFounder && (
          <section aria-labelledby="syndic-directory">
            <h2 id="syndic-directory" className="section-title">
              {directoryLabel("Comptes syndics inscrits", "حسابات السنديك المسجّلة", "Registered building managers")}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {directoryLabel("Sélectionnez un compte pour gérer son accès ou les abonnements de ses immeubles.", "اختر حسابًا لإدارة وصوله أو اشتراكات عماراته.", "Select an account to manage its access or its buildings’ subscriptions.")}
            </p>
            <form onSubmit={(event) => { event.preventDefault(); void searchSyndics(directoryQuery); }} className="mt-3 flex flex-wrap gap-2">
              <input type="search" maxLength={120} aria-label={directoryLabel("Nom ou e-mail", "الاسم أو البريد الإلكتروني", "Name or email")}
                placeholder={directoryLabel("Nom ou e-mail", "الاسم أو البريد الإلكتروني", "Name or email")}
                value={directoryQuery} onChange={(event) => setDirectoryQuery(event.target.value)}
                className="field !w-auto min-w-0 flex-1" />
              <button type="submit" disabled={directoryBusy} className="btn btn-primary max-sm:h-11">
                {directoryLabel("Rechercher / afficher", "بحث / عرض", "Search / show all")}
              </button>
            </form>
            {directoryBusy && <p role="status" className="mt-2 text-sm">{t.common.loading}</p>}
            {directoryError && <p role="alert" className="mt-2 text-sm text-bad">{t.common.syncErrorToast}</p>}
            {directoryAccounts?.length === 0 && <p className="mt-3 text-sm">{directoryLabel("Aucun compte trouvé.", "لم يتم العثور على أي حساب.", "No accounts found.")}</p>}
            <ul className="mt-2 divide-y divide-line">
              {directoryAccounts?.map((account) => (
                <li key={account.id}>
                  <button type="button" aria-pressed={selectedSyndic?.id === account.id}
                    onClick={() => selectSyndic(account)}
                    className="w-full break-words rounded-lg px-2 py-2 text-start text-sm hover:bg-subtle aria-pressed:bg-subtle">
                    <span className="block font-semibold">{account.fullName || account.email || directoryLabel("Compte sans nom", "حساب بدون اسم", "Unnamed account")}</span>
                    <span className="block text-muted">{account.email || directoryLabel("E-mail principal non vérifié", "البريد الرئيسي غير مؤكّد", "Primary email not verified")}</span>
                  </button>
                </li>
              ))}
            </ul>
            {directoryNext !== null && (
              <button type="button" disabled={directoryBusy} onClick={() => void searchSyndics(directoryTerm, directoryNext)} className="mt-2 text-sm font-medium underline">
                {directoryLabel("Afficher plus", "عرض المزيد", "Show more")}
              </button>
            )}
            {selectedSyndic && (
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-sm">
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
        <section>
          <div className="pb-4">
            <h2 className="section-title">
                {t.admin.accessControlTitle}
              </h2>
            <p className="mt-1 text-sm text-muted">
              {t.admin.accessControlDesc}
            </p>
          </div>

          <form
            id="syndic-access-form"
            onSubmit={handleGrantAccess}
            className="grid grid-cols-1 gap-4 rounded-2xl bg-subtle p-4 sm:grid-cols-6 sm:p-5"
          >
            <div className="sm:col-span-2">
              <label htmlFor="p-field-1" className="field-label">
                {t.admin.grantEmailLabel} *
              </label>
              <input
                id="p-field-1"
                type="email"
                required
                value={grantEmail}
                onChange={(e) => { setSelectedSyndic(null); setGrantEmail(e.target.value); }}
                placeholder="syndic@gmail.com"
                className="field"
              />
            </div>
            <div>
              <label htmlFor="p-field-2" className="field-label">
                {t.admin.grantNameLabel}
              </label>
              <input
                id="p-field-2"
                type="text"
                value={grantName}
                onChange={(e) => setGrantName(e.target.value)}
                placeholder={directoryLabel("M. Ahmed", "السيد أحمد", "Mr. Ahmed")}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="p-field-3" className="field-label">
                {t.admin.grantBuildingLabel}
              </label>
              <input
                id="p-field-3"
                type="text"
                value={grantBuilding}
                onChange={(e) => setGrantBuilding(e.target.value)}
                placeholder={directoryLabel("Résidence Atlas", "إقامة الأطلس", "Atlas Residence")}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="p-field-4" className="field-label">
                {t.admin.grantPhoneLabel}
              </label>
              <input
                id="p-field-4"
                type="tel"
                value={grantPhone}
                onChange={(e) => setGrantPhone(e.target.value)}
                placeholder="0661..."
                className="field"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="p-field-5" className="field-label">
                  {t.admin.grantTrialDaysLabel}
                </label>
                <input
                  id="p-field-5"
                  type="number"
                  min={1}
                  max={LIFETIME_TRIAL_DAYS}
                  value={grantTrialDays}
                  onChange={(e) => setGrantTrialDays(Number(e.target.value))}
                  className="field tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="p-field-6" className="field-label">
                  {t.admin.grantMaxBuildingsLabel}
                </label>
                <input
                  id="p-field-6"
                  type="number"
                  min={1}
                  max={50}
                  value={grantMaxBuildings}
                  onChange={(e) => setGrantMaxBuildings(Number(e.target.value))}
                  className="field tabular-nums"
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
                    aria-pressed={grantTrialDays === preset.days}
                    className="choice"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={grantSubmitting}
                className="btn btn-primary"
              >
                <Plus />
                <span>{t.admin.grantAccessBtn}</span>
              </button>
            {selectedGrant && (
              <button type="button" disabled={grantSubmitting} onClick={() => void saveSyndicDetails()}
                className="btn btn-secondary !h-auto min-h-10 !whitespace-normal">
                {directoryLabel("Enregistrer les coordonnées sans modifier l’accès", "حفظ بيانات الاتصال دون تغيير الوصول", "Save contact details without changing access")}
              </button>
            )}

            </div>
          </form>

          {pendingGrants.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-2 text-sm font-medium text-warn">
                {t.admin.pendingAccessRequests} ({pendingGrants.length})
              </h3>
              <div className="divide-y divide-line border-y border-line">
                {pendingGrants.map((g) => (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div>
                      <p className="font-medium text-ink">
                        {g.fullName || g.email}{" "}
                        <span className="tabular-nums font-normal text-muted">
                          ({g.email})
                        </span>
                      </p>
                      <p className="mt-0.5 text-sm text-muted">
                        {g.buildingName} {g.city ? `• ${g.city}` : ""} • ~{g.unitsEstimate}{" "}
                        {t.admin.lotsCount} {g.phone ? `• ${g.phone}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateGrantStatus(g.id, "approved", TRIAL_DAYS, g.requestedBuildings || undefined)}
                        className="btn btn-sm btn-primary"
                      >
                        {t.admin.approveTrial30} {g.requestedBuildings ? " · "+g.requestedBuildings+" 🏢" : ""}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateGrantStatus(g.id, "revoked")}
                        className="btn btn-sm btn-danger"
                      >
                        <X />
                        {t.admin.reject}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-8">
            <h3 className="stat-label mb-2">
              {t.admin.allAccessGrants} ({managedGrants.length})
            </h3>
            {managedGrants.length === 0 ? (
              <p className="pb-5 text-sm text-muted">{t.admin.noAccessGrants}</p>
            ) : (
              <div className="divide-y divide-line border-y border-line">
                {managedGrants.map((g) => {

                  return (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`tag ${
                              g.status === "approved"
                                ? "tag-good"
                                : "tag-bad"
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
                          <span className="font-medium text-ink">
                            {g.fullName || g.email}
                          </span>
                          <span className="tabular-nums text-sm text-muted">{g.email}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {g.buildingName || "—"} • max {g.maxBuildings}{" "}
                          {g.claimedAt ? `• ${directoryLabel("Activé le", "تم التفعيل في", "Activated on")} ${formatDateShort(g.claimedAt, locale)}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {g.status === "approved" ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateGrantStatus(g.id, "revoked")}
                            className="btn btn-sm btn-danger"
                          >
                            {t.admin.revokeAccess}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUpdateGrantStatus(g.id, "approved", TRIAL_DAYS)}
                            className="btn btn-sm btn-primary"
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
        </section>

        <section>
          <div className="pb-4">
            <h2 className="section-title">
              {t.admin.pendingQueue} ({pendingRequests.length})
            </h2>
          </div>

          {pendingRequests.length === 0 ? (
            <p className="border-y border-line py-6 text-sm text-muted">{t.admin.noPending}</p>
          ) : (
            <div className="divide-y divide-line border-y border-line">
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="tag tabular-nums">
                        {req.referenceCode}
                      </span>
                      <h3 className="font-medium text-ink">
                        {req.buildingName}
                      </h3>
                      <span className="tabular-nums text-sm font-medium text-body">
                        • {formatMAD(req.amountMAD, locale)} ({req.channel})
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      {formatDateShort(req.createdAt, locale)}
                      {req.note ? ` — "${req.note}"` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {req.proofPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(req.proofPhotoUrl)}
                        className="btn btn-sm btn-secondary"
                      >
                        <Eye />
                        {t.admin.viewProof}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleApprove(req)}
                      className="btn btn-sm btn-primary"
                    >
                      <Check />
                      {t.admin.approve}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReject(req.id)}
                      className="btn btn-sm btn-danger"
                    >
                      <X />
                      {t.admin.reject}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="pb-4">
            <h2 id="syndic-building-subscriptions" className="section-title">
              {t.admin.allBuildings}
            </h2>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {selectedSyndic && !buildings.some((building) => selectedSyndic.buildingIds.includes(building.id)) && (
              <p className="py-3 text-sm text-muted">{directoryLabel("Aucun immeuble associé à ce compte.", "لا توجد عمارة مرتبطة بهذا الحساب.", "No buildings are linked to this account.")}</p>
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
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="tabular-nums text-sm text-muted">
                        {refCode}
                      </span>
                      <span className="font-medium text-ink">
                        {b.name}
                      </span>
                      <span className="text-sm text-muted">
                        ({b.city} • {unitsCount} {t.admin.lotsCount})
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-sm">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          access.mode === "expired"
                            ? "bg-bad"
                            : access.mode === "trial"
                            ? "bg-warn"
                            : "bg-good"
                        }`}
                      />
                      <span className="text-body">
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
                      className="btn btn-sm btn-secondary"
                    >
                      {locale === "ar" ? "مجاني مدى الحياة" : locale === "en" ? "Free lifetime access (VIP)" : "Gratuit à vie (VIP)"}
                    </button>
                    <button
                      type="button"
                      disabled={b.planStatus === "active" && isLifetimeExpiry(b.planExpiresAt)}
                      onClick={() => handleRestoreTrial(b)}
                      className="btn btn-sm btn-secondary"
                    >
                      {t.admin.extendTrial30}
                    </button>
                    <button
                      type="button"
                      disabled={b.planStatus === "active" && isLifetimeExpiry(b.planExpiresAt)}
                      onClick={() => setPendingLifetime({ buildingId: b.id, userId: selectedSyndic?.id ?? null, months: 12 })}
                      className="btn btn-sm btn-primary"
                    >
                      {t.admin.activateYear}
                    </button>
                    <button
                      type="button"
                      disabled={b.planStatus === "active" && isLifetimeExpiry(b.planExpiresAt)}
                      onClick={() => setPendingLifetime({ buildingId: b.id, userId: selectedSyndic?.id ?? null, months: 6 })}
                      className="btn btn-sm btn-secondary"
                    >
                      {t.admin.activateSixMonths}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExpireBuilding(b)}
                      className="btn btn-sm btn-danger"
                    >
                      {t.admin.markExpired}
                    </button>
                  </div>
                  {pendingLifetime?.buildingId === b.id && (
                    <div className="w-full space-y-3 rounded-2xl bg-subtle p-4 text-sm" role="group"
                      aria-label={directoryLabel("Confirmer l’abonnement", "تأكيد الاشتراك", "Confirm subscription")}>
                      <p>{pendingLifetime.months
                        ? directoryLabel(`Confirmer la prolongation de ${pendingLifetime.months} mois ?`, `تأكيد تمديد الاشتراك لمدة ${pendingLifetime.months} أشهر؟`, `Confirm the ${pendingLifetime.months}-month extension?`)
                        : directoryLabel("Accorder un accès gratuit à vie, sans paiement, à cet immeuble ?", "منح هذا المبنى اشتراكًا مجانيًا مدى الحياة بدون دفع؟", "Give this building free lifetime access without payment?")}</p>
                      <strong>{b.name}</strong>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={lifetimeBusy} onClick={() => void applyLifetime()}
                          className="btn btn-sm btn-primary">
                          {pendingLifetime.months
                            ? directoryLabel("Confirmer la prolongation", "تأكيد التمديد", "Confirm extension")
                            : directoryLabel("Confirmer le VIP à vie", "تأكيد اشتراك مدى الحياة", "Confirm lifetime VIP")}
                        </button>
                        <button type="button" disabled={lifetimeBusy} onClick={() => setPendingLifetime(null)}
                          className="btn btn-sm btn-ghost">
                          {directoryLabel("Annuler", "إلغاء", "Cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {toast && (
        <div role="status" className="toast ss-animate-toast">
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
