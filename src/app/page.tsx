"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Clock, Home, Lock, MessageCircle, Moon, ShieldAlert, Sun } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ComplexOverview } from "@/components/Complex";
import { AppShell } from "@/components/AppShell";
import { AuthControls } from "@/components/AuthControls";
import { CommunityTab } from "@/components/CommunityTab";
import { ExpensesTab } from "@/components/ExpensesTab";
import { LoadingScreen } from "@/components/LoadingScreen";
import {PropertyChoices} from "@/components/PropertyChoices";
import {ResidentHelp} from "@/components/ResidentHelp";
import {resident, signup} from "@/lib/signup";
import {setupText} from "@/lib/use-setup";
import { FirstSetup, OnboardingModal } from "@/components/OnboardingModal";
import { PaymentsTab } from "@/components/PaymentsTab";
import { ReportTab } from "@/components/ReportTab";
import { SettingsTab } from "@/components/SettingsTab";
import { SubscriptionTab } from "@/components/SubscriptionTab";
import { APP_NAME, APP_NAME_AR, FOUNDER_WHATSAPP, LIFETIME_TRIAL_DAYS, TRIAL_DAYS } from "@/lib/config";
import { buildAccessRequestMessage, buildWhatsAppUrl } from "@/lib/whatsapp";

export default function HomePage() {
  const {
    hydrated,
    workspaceReady,
    workspaceFailed,
    authRequired,
    cloudConnected,
    isFounder,
    canCreateBuilding,
    accessGrant,
    hasBuildings,
    activeBuilding,
    activeBuildingRole,
    data,
    setActiveBuildingId,
    activeTab,
    locale,
    whatsappLang,
    theme,
    toggleTheme,
    requestPlatformAccess,
    showToast,
    toast,
    t,
  } = useApp();
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [reqName, setReqName] = useState("");
  const [kind,setKind]=useState<"single"|"complex"|"resident"|null>(null);
  const [count,setCount]=useState("");
  const l=signup[locale];
  const [reqBuilding, setReqBuilding] = useState("");
  const [reqCity, setReqCity] = useState("");
  const [reqUnits, setReqUnits] = useState("");
  const [reqPhone, setReqPhone] = useState("");
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [buildingInvalid, setBuildingInvalid] = useState(false);
  const [requestFailed, setRequestFailed] = useState<string | null>(null);
  const buildingInput = useRef<HTMLInputElement>(null);

  if (!hydrated || !workspaceReady) {
    return <LoadingScreen locale={locale} statusText={t.common.loading} />;
  }

  if (workspaceFailed) {
    return <main className="grid min-h-screen place-items-center p-6"><button className="rounded-xl border p-4" onClick={()=>window.location.reload()}>{t.common.syncErrorToast} ↻</button></main>;
  }

  if (authRequired) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F6F6F4] p-4 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
        <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
              S
            </div>
            <span className="text-sm font-semibold tracking-tight max-[420px]:hidden">
              {locale === "ar" ? APP_NAME_AR : APP_NAME}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t.header.lightMode : t.header.darkMode}
              className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
            <LanguageSwitcher />
          </div>
        </header>

        <main className="mx-auto w-full max-w-lg py-5">
          <div className="ss-animate-fade-up rounded-xl border border-zinc-200/90 bg-white p-6 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              <Lock className="h-4 w-4" />
            </div>
            <h1 className="mt-4 text-base font-semibold text-zinc-950 dark:text-zinc-100">
              {t.common.authGateTitle}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {t.common.authGateDesc}
            </p>
            <div className="mt-6 space-y-2.5">
              <Link
                href="/sign-in"
                className="flex w-full items-center justify-center rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {t.common.signInBtn}
              </Link>
              <Link
                href="/sign-up"
                className="flex w-full items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {t.common.signUpBtn}
              </Link>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{t.common.signupAccessSteps}</p>
            </div>
            <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <Link
                href="/landing"
                className="inline-flex min-h-11 items-center text-sm font-medium text-zinc-700 underline underline-offset-4 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
              >
                {t.common.viewLandingBtn} →
              </Link>
            </div>
          </div>
        </main>
        <div />
      </div>
    );
  }

  if (!hasBuildings) {
    const canCreate = !cloudConnected || canCreateBuilding;
    const trialDaysLabel = accessGrant?.trialDays ?? TRIAL_DAYS;

    const handleRequestAccess = async (e: React.FormEvent) => {
      e.preventDefault();
      if (reqSubmitting) return;
      if (!reqBuilding.trim()) {
        setBuildingInvalid(true);
        buildingInput.current?.focus();
        return;
      }
      setRequestFailed(null);
      setReqSubmitting(true);
      try {
        const res = await requestPlatformAccess({
          fullName: reqName.trim(),
          buildingName: reqBuilding.trim(),
          city: reqCity.trim(),
          requestedBuildings:kind==="complex"?Number(count):1,
        unitsEstimate: Number(reqUnits),
          phone: reqPhone.trim(),
        });
        if (res.ok) showToast(t.common.accessPendingTitle);
        else setRequestFailed(res.error === "verified_email_required"
          ? t.common.verifiedEmailRequired : t.common.accessRequestFailed);
      } catch {
        setRequestFailed(t.common.accessRequestFailed);
      } finally {
        setReqSubmitting(false);
      }
    };

    const whatsappRequestUrl = buildWhatsAppUrl(
      FOUNDER_WHATSAPP,
      buildAccessRequestMessage({
        lang: whatsappLang,
        fullName: accessGrant?.fullName || reqName,
        email: accessGrant?.email || "",
        buildingName: accessGrant?.buildingName || reqBuilding || "Ma Résidence",
        city: accessGrant?.city || reqCity,
        unitsEstimate: accessGrant?.unitsEstimate || Number(reqUnits),
      })
    );

    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F6F6F4] p-4 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
        <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
              S
            </div>
            <span className="text-sm font-semibold tracking-tight max-[420px]:hidden">
              {locale === "ar" ? APP_NAME_AR : APP_NAME}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {(isFounder || !cloudConnected) && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <span>{t.header.adminLink}</span>
              </Link>
            )}
            <LanguageSwitcher />
            <AuthControls variant="header" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t.header.lightMode : t.header.darkMode}
              className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-md py-8">
          {canCreate ? (
            <div className="ss-animate-fade-up rounded-xl border border-zinc-200/90 bg-white p-6 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Building2 className="h-4 w-4" />
              </div>
              <span className="mt-3 inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                {trialDaysLabel >= LIFETIME_TRIAL_DAYS
                  ? locale === "ar"
                    ? "ولوج مجاني مدى الحياة • VIP"
                    : locale === "en" ? "Free lifetime access • VIP" : "Accès gratuit à vie • VIP"
                  : `${t.common.accessApprovedBadge} • ${trialDaysLabel} ${t.banners.trialDaysLeft}`}
              </span>
              <div className="mt-4 text-start"><FirstSetup /></div>
            </div>
          ) : accessGrant?.status === "revoked" ? (
            <div className="rounded-xl border border-zinc-200/90 bg-white p-6 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <h1 className="mt-4 text-base font-semibold text-zinc-950 dark:text-zinc-100">
                {t.common.accessRevokedTitle}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {t.common.accessRevokedDesc}
              </p>
              <p className="mt-4 border-t border-zinc-100 pt-4 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                {t.common.residentHint}
              </p>
            </div>
          ) : accessGrant?.status === "pending" ? (
            <div className="rounded-xl border border-zinc-200/90 bg-white p-6 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                <Clock className="h-4 w-4" />
              </div>
              <h1 className="mt-4 text-base font-semibold text-zinc-950 dark:text-zinc-100">
                {t.common.accessPendingTitle}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {t.common.accessPendingDesc}
              </p>
              {accessGrant.buildingName && (
                <div className="mt-4 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                  {accessGrant.buildingName} {accessGrant.city ? `— ${accessGrant.city}` : ""}
                </div>
              )}
              <a
                href={whatsappRequestUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-400 dark:text-emerald-600" />
                <span>{t.admin.sendWhatsAppInvite}</span>
              </a>
              <p className="mt-4 border-t border-zinc-100 pt-4 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                {t.common.residentHint}
              </p>
            </div>
          ) : (
            <div className="ss-animate-fade-up rounded-xl border border-zinc-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
              {!kind ? <>
                <h1 className="text-2xl font-semibold">{l.title}</h1>
                <p className="mb-5 mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{l.hint}</p>
                <PropertyChoices locale={locale} choose={multi=>setKind(multi?"complex":"single")}/>
                <button type="button" onClick={()=>setKind("resident")}
                  className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-zinc-300 p-4 text-start transition-colors hover:border-emerald-600 focus-visible:outline-emerald-600 dark:border-zinc-700">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"><Home size={22}/></span>
                  <span className="min-w-0 flex-1"><strong className="text-base">{resident[locale].choose}</strong>
                    <span className="mt-1 block text-sm leading-5 text-zinc-600 dark:text-zinc-400">{resident[locale].chooseHint}</span></span>
                </button>
              </> : kind==="resident" ? <ResidentHelp locale={locale} onBack={()=>setKind(null)}/> : <>
                <button type="button" className="mb-3 text-sm font-medium underline" onClick={()=>setKind(null)}>{setupText(locale)[21]}</button>
                <h1 className="text-xl font-semibold">{kind==="complex"?l.complex:l.building}</h1>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{l.approval}</p>
              <form onSubmit={handleRequestAccess} aria-busy={reqSubmitting} className="mt-5 space-y-3">
                <div>
                  <label htmlFor="access-name" className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {t.admin.grantNameLabel}
                  </label>
                  <input
                    id="access-name"
                    autoComplete="name"
                    type="text"
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}

                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label htmlFor="access-building" className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {setupText(locale)[kind==="complex"?7:8]} *
                  </label>
                  <input
                    id="access-building"
                    ref={buildingInput}
                    aria-invalid={buildingInvalid || undefined}
                    aria-describedby={buildingInvalid ? "access-building-error" : undefined}
                    onInvalid={() => setBuildingInvalid(true)}
                    type="text"
                    required
                    maxLength={100} value={reqBuilding}
                    onChange={(e) => {
                      setReqBuilding(e.target.value);
                      if (e.target.value.trim()) setBuildingInvalid(false);
                    }}

                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  {buildingInvalid && (
                    <p id="access-building-error" role="alert" className="mt-1 text-sm text-red-700 dark:text-red-300">
                      {t.common.accessBuildingRequired}
                    </p>
                  )}
                </div>
                {kind==="complex"&&<label className="block text-sm font-medium">{setupText(locale)[10]} <bdi dir="ltr">(2–50)</bdi>
                  <input type="number" min={2} max={50} required value={count} onChange={e=>setCount(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-base dark:border-zinc-700"/>
                </label>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="access-city" className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {t.settings.city}
                    </label>
                    <input
                      id="access-city"
                      autoComplete="address-level2"
                      type="text"
                      maxLength={80} required value={reqCity}
                      onChange={(e) => setReqCity(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="access-units" className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {l.units}
                    </label>
                    <input
                      id="access-units"
                      type="number"
                      min={1}
                      max={500} required
                      value={reqUnits}
                      onChange={(e) => setReqUnits(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 tabular-nums text-base text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="access-phone" className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {t.admin.grantPhoneLabel}
                  </label>
                  <input
                    id="access-phone"
                    autoComplete="tel"
                    type="tel"
                    value={reqPhone}
                    onChange={(e) => setReqPhone(e.target.value)}

                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                {requestFailed && (
                  <p role="alert" className="text-sm text-red-700 dark:text-red-300">{requestFailed}</p>
                )}
                <button
                  type="submit"
                  disabled={reqSubmitting}
                  className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  {reqSubmitting ? t.common.loading : t.common.requestAccessBtn}
                </button>
              </form>
              </>}

              <p className="mt-4 border-t border-zinc-100 pt-4 text-center text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                {t.common.residentHint}
              </p>
            </div>
          )}
        </main>
        <div />


      </div>
    );
  }

  if (activeBuildingRole === "tenant") {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#F6F6F4] p-4 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
        <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
              S
            </div>
            <span className="text-sm font-semibold tracking-tight max-[420px]:hidden">
              {locale === "ar" ? APP_NAME_AR : APP_NAME}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {data.buildings.length > 1 && (
              <select
                aria-label={t.header.switchBuilding}
                value={activeBuilding.id}
                onChange={(e) => setActiveBuildingId(e.target.value)}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {data.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <LanguageSwitcher />
            <AuthControls variant="header" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t.header.lightMode : t.header.darkMode}
              className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-md py-8">
          <div className="ss-animate-fade-up rounded-xl border border-zinc-200/90 bg-white p-6 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
            <span className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              {t.header.roleBadge.tenant}
            </span>
            <h1 className="mt-3 text-base font-semibold text-zinc-950 dark:text-zinc-100">
              {activeBuilding.name}
            </h1>
            <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {t.common.tenantHubTitle}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {t.common.tenantHubDesc}
            </p>
            <Link
              href={`/r/${activeBuilding.shareSlug}`}
              className="mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <span>{t.common.openTenantPortalBtn}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </main>
        <div />
      </div>
    );
  }

  return (
    <>
      <AppShell onOpenOnboarding={() => setOnboardingOpen(true)}>
        <ComplexOverview />
        <div key={activeTab} className="ss-animate-tab">
          {activeTab === "payments" && <PaymentsTab />}
          {activeTab === "expenses" && <ExpensesTab />}
          {activeTab === "community" && <CommunityTab />}
          {activeTab === "report" && <ReportTab />}
          {activeTab === "subscription" && <SubscriptionTab />}
          {activeTab === "settings" && <SettingsTab />}
        </div>
      </AppShell>

      <OnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
      />

      {toast && (
        <div className="no-print ss-animate-toast fixed bottom-20 end-4 z-50 max-w-sm rounded-lg bg-zinc-900 px-4 py-3 text-xs font-semibold text-white shadow-xl dark:bg-zinc-100 dark:text-zinc-950 lg:bottom-6">
          {toast}
        </div>
      )}
    </>
  );
}
