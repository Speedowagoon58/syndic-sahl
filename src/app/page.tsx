"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Home, MessageCircle } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { CenteredPage } from "@/components/Brand";
import { ComplexOverview } from "@/components/Complex";
import { AppShell } from "@/components/AppShell";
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
import { FOUNDER_WHATSAPP, LIFETIME_TRIAL_DAYS, TRIAL_DAYS } from "@/lib/config";
import { buildAccessRequestMessage, buildWhatsAppUrl } from "@/lib/whatsapp";

const RETRY = { fr: "Réessayer", ar: "إعادة المحاولة", en: "Try again" };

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
    return (
      <CenteredPage>
        <p role="alert" className="text-body">{t.common.syncErrorToast}</p>
        <button type="button" className="btn btn-primary mt-6" onClick={() => window.location.reload()}>
          {RETRY[locale]} ↻
        </button>
      </CenteredPage>
    );
  }

  if (authRequired) {
    return (
      <CenteredPage>
          <div className="ss-animate-fade-up">
            <h1 className="page-title">
              {t.common.authGateTitle}
            </h1>
            <p className="mt-2 leading-relaxed text-body">
              {t.common.authGateDesc}
            </p>
            <div className="mt-8 space-y-2.5">
              <Link
                href="/sign-in"
                className="btn btn-primary w-full"
              >
                {t.common.signInBtn}
              </Link>
              <Link
                href="/sign-up"
                className="btn btn-secondary w-full"
              >
                {t.common.signUpBtn}
              </Link>
              <p className="pt-2 text-sm leading-relaxed text-muted">{t.common.signupAccessSteps}</p>
            </div>
            <Link href="/landing" className="btn btn-ghost -ms-4 mt-4">
              {t.common.viewLandingBtn}
              <ArrowRight className="rtl:rotate-180" />
            </Link>
          </div>
        </CenteredPage>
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
      <CenteredPage
        auth
        actions={
          (isFounder || !cloudConnected) && (
            <Link href="/admin" className="btn btn-sm btn-ghost">
              {t.header.adminLink}
            </Link>
          )
        }
      >
          {canCreate ? (
            <div className="ss-animate-fade-up">
              <span className="tag tag-good">
                {trialDaysLabel >= LIFETIME_TRIAL_DAYS
                  ? locale === "ar"
                    ? "ولوج مجاني مدى الحياة • VIP"
                    : locale === "en" ? "Free lifetime access • VIP" : "Accès gratuit à vie • VIP"
                  : `${t.common.accessApprovedBadge} • ${trialDaysLabel} ${t.banners.trialDaysLeft}`}
              </span>
              <div className="mt-4"><FirstSetup /></div>
            </div>
          ) : accessGrant?.status === "revoked" ? (
            <div className="ss-animate-fade-up">
              <h1 className="page-title">
                {t.common.accessRevokedTitle}
              </h1>
              <p className="mt-2 leading-relaxed text-body">
                {t.common.accessRevokedDesc}
              </p>
              <p className="mt-8 border-t border-line pt-4 text-sm leading-relaxed text-muted">
                {t.common.residentHint}
              </p>
            </div>
          ) : accessGrant?.status === "pending" ? (
            <div className="ss-animate-fade-up">
              <h1 className="page-title">
                {t.common.accessPendingTitle}
              </h1>
              <p className="mt-2 leading-relaxed text-body">
                {t.common.accessPendingDesc}
              </p>
              {accessGrant.buildingName && (
                <div className="notice mt-6">
                  {accessGrant.buildingName} {accessGrant.city ? `— ${accessGrant.city}` : ""}
                </div>
              )}
              <a
                href={whatsappRequestUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary mt-5 w-full"
              >
                <MessageCircle />
                <span>{t.admin.sendWhatsAppInvite}</span>
              </a>
              <p className="mt-8 border-t border-line pt-4 text-sm leading-relaxed text-muted">
                {t.common.residentHint}
              </p>
            </div>
          ) : (
            <div className="ss-animate-fade-up">
              {!kind ? <>
                <h1 className="page-title">{l.title}</h1>
                <p className="mt-2 mb-6 leading-relaxed text-body">{l.hint}</p>
                <PropertyChoices locale={locale} choose={multi=>setKind(multi?"complex":"single")}/>
                <button type="button" onClick={()=>setKind("resident")}
                  className="mt-3 flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-line p-4 text-start hover:border-ink">
                  <Home className="size-5 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1"><strong className="font-semibold">{resident[locale].choose}</strong>
                    <span className="mt-0.5 block text-sm text-muted">{resident[locale].chooseHint}</span></span>
                </button>
              </> : kind==="resident" ? <ResidentHelp locale={locale} onBack={()=>setKind(null)}/> : <>
                <button type="button" className="btn btn-sm btn-ghost -ms-3 mb-3" onClick={()=>setKind(null)}>{setupText(locale)[21]}</button>
                <h1 className="page-title">{kind==="complex"?l.complex:l.building}</h1>
                <p className="mt-2 leading-relaxed text-body">{l.approval}</p>
              <form onSubmit={handleRequestAccess} aria-busy={reqSubmitting} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="access-name" className="field-label">
                    {t.admin.grantNameLabel}
                  </label>
                  <input
                    id="access-name"
                    autoComplete="name"
                    type="text"
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}

                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="access-building" className="field-label">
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

                    className="field"
                  />
                  {buildingInvalid && (
                    <p id="access-building-error" role="alert" className="mt-1 text-sm text-bad">
                      {t.common.accessBuildingRequired}
                    </p>
                  )}
                </div>
                {kind==="complex"&&<label className="block text-sm font-medium text-body">{setupText(locale)[10]} <bdi dir="ltr">(2–50)</bdi>
                  <input type="number" min={2} max={50} required value={count} onChange={e=>setCount(e.target.value)}
                    className="field mt-1.5"/>
                </label>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="access-city" className="field-label">
                      {t.settings.city}
                    </label>
                    <input
                      id="access-city"
                      autoComplete="address-level2"
                      type="text"
                      maxLength={80} required value={reqCity}
                      onChange={(e) => setReqCity(e.target.value)}
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="access-units" className="field-label">
                      {l.units}
                    </label>
                    <input
                      id="access-units"
                      type="number"
                      min={1}
                      max={500} required
                      value={reqUnits}
                      onChange={(e) => setReqUnits(e.target.value)}
                      className="field tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="access-phone" className="field-label">
                    {t.admin.grantPhoneLabel}
                  </label>
                  <input
                    id="access-phone"
                    autoComplete="tel"
                    type="tel"
                    value={reqPhone}
                    onChange={(e) => setReqPhone(e.target.value)}

                    className="field"
                  />
                </div>
                {requestFailed && (
                  <p role="alert" className="text-sm text-bad">{requestFailed}</p>
                )}
                <button
                  type="submit"
                  disabled={reqSubmitting}
                  className="btn btn-primary mt-2 w-full"
                >
                  {reqSubmitting ? t.common.loading : t.common.requestAccessBtn}
                </button>
              </form>
              </>}

              <p className="mt-8 border-t border-line pt-4 text-sm leading-relaxed text-muted">
                {t.common.residentHint}
              </p>
            </div>
          )}
        </CenteredPage>
    );
  }

  if (activeBuildingRole === "tenant") {
    return (
      <CenteredPage auth>
          <div className="ss-animate-fade-up">
            {data.buildings.length > 1 && (
            <select
              aria-label={t.header.switchBuilding}
              value={activeBuilding.id}
              onChange={(e) => setActiveBuildingId(e.target.value)}
              className="field mb-8"
            >
              {data.buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            )}
            <span className="tag">
              {t.header.roleBadge.tenant}
            </span>
            <h1 className="page-title mt-3">
              {activeBuilding.name}
            </h1>
            <p className="mt-1 text-muted">
              {t.common.tenantHubTitle}
            </p>
            <p className="mt-2 leading-relaxed text-body">
              {t.common.tenantHubDesc}
            </p>
            <Link
              href={`/r/${activeBuilding.shareSlug}`}
              className="btn btn-primary mt-6 w-full"
            >
              <span>{t.common.openTenantPortalBtn}</span>
              <ArrowRight className="rtl:rotate-180" />
            </Link>
          </div>
        </CenteredPage>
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
        <div role="status" className="no-print toast ss-animate-toast max-lg:bottom-24">
          {toast}
        </div>
      )}
    </>
  );
}
