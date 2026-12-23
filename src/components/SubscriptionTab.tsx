"use client";

import React, { useState } from "react";
import {
  Camera,
  Check,
  Copy,
  MessageCircle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  FOUNDER_ACCOUNT_HOLDER,
  FOUNDER_BANK_NAME,
  FOUNDER_CASHPLUS_NAME,
  FOUNDER_RIB,
  FOUNDER_WHATSAPP,
  isLifetimeExpiry,
  PLANS,
} from "@/lib/config";
import {
  formatDateShort,
  formatMAD,
  getBuildingReferenceCode,
} from "@/lib/calculations";
import { readChosenPhoto } from "@/lib/image";
import {
  buildUpgradeConfirmationMessage,
  buildWhatsAppUrl,
} from "@/lib/whatsapp";
import type { PlanDuration, SubscriptionChannel } from "@/lib/types";

export function SubscriptionTab() {
  const {
    t,
    locale,
    data,
    activeBuilding,
    planAccess,
    submitSubscriptionRequest,
    showToast,
  } = useApp();

  const [selectedPlan, setSelectedPlan] = useState<PlanDuration>("annual");
  const [channel, setChannel] = useState<SubscriptionChannel>("virement");
  const [note, setNote] = useState("");
  const [proofUrl, setProofUrl] = useState<string | null>(null);

  const referenceCode = getBuildingReferenceCode(activeBuilding.id);
  const buildingRequests = data.subscriptionRequests.filter(
    (r) => r.buildingId === activeBuilding.id
  );

  const handleCopy = (value: string) => {
    if (typeof window === "undefined") return;
    navigator.clipboard?.writeText(value);
    showToast(t.subscription.copied);
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const photo = await readChosenPhoto(e, () => showToast(t.common.photoUnreadable));
    if (photo) setProofUrl(photo);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ref = submitSubscriptionRequest({
      plan: selectedPlan,
      channel,
      proofPhotoUrl: proofUrl,
      note,
    });
    const msg = buildUpgradeConfirmationMessage({
      buildingName: activeBuilding.name,
      referenceCode: ref,
      plan: selectedPlan,
      channel,
      note,
    });
    const url = buildWhatsAppUrl(FOUNDER_WHATSAPP, msg);
    window.open(url, "_blank", "noopener,noreferrer");
    setNote("");
    setProofUrl(null);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="page-title">
          {t.subscription.title}
        </h1>
        <p className="page-hint">
          {t.subscription.subtitle}
        </p>
      </div>

      {/* Pricing Cards — Restrained Linear / Stripe aesthetic */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* 30-Day Trial Card */}
        <div className="card flex flex-col justify-between p-5">
          <div>
            <span className="text-sm text-body">
              {t.subscription.trialTierName}
            </span>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-ink">
              {t.subscription.trialTierPrice}
            </p>
            <p className="mt-1 text-sm text-muted">
              {t.subscription.trialTierLimit}
            </p>
          </div>
          <div className="mt-6 text-sm">
            {planAccess.mode === "active" ? (
              <span className="font-medium text-good">
                {isLifetimeExpiry(activeBuilding.planExpiresAt)
                  ? locale === "ar"
                    ? "مجاني مدى الحياة • VIP"
                    : locale === "en" ? "Free for life • VIP" : "Offert à vie • VIP"
                  : t.banners.activePlanTitle}
              </span>
            ) : planAccess.mode === "trial" ? (
              <span className="font-medium text-warn">
                {planAccess.daysRemaining} {t.banners.trialDaysLeft}
              </span>
            ) : (
              <span className="font-medium text-bad">
                {t.banners.expiredTitle}
              </span>
            )}
          </div>
        </div>

        {/* Semi-Annual */}
        <div
          onClick={() => setSelectedPlan("semi_annual")}
          className={`cursor-pointer flex flex-col justify-between rounded-2xl border p-5 ${
            selectedPlan === "semi_annual"
              ? "border-ink bg-surface"
              : "border-line bg-surface hover:border-line-strong"
          }`}
        >
          <div>
            <span className="text-sm text-body">
              {t.subscription.semiAnnualName}
            </span>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-semibold tracking-tight text-ink tabular-nums">
                {t.subscription.semiAnnualPrice}
              </span>
              <span className="text-sm text-muted">
                {t.subscription.semiAnnualPeriod}
              </span>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-body">
              {t.subscription.featuresList.slice(0, 3).map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-muted" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPlan("semi_annual")}
            aria-pressed={selectedPlan === "semi_annual"}
            className="btn btn-secondary mt-6 w-full aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-on-ink"
          >
            {selectedPlan === "semi_annual"
              ? t.subscription.selectedPlan
              : t.subscription.choosePlan}
          </button>
        </div>

        {/* Annual Recommended */}
        <div
          onClick={() => setSelectedPlan("annual")}
          className={`cursor-pointer flex flex-col justify-between rounded-2xl border p-5 ${
            selectedPlan === "annual"
              ? "border-ink bg-surface"
              : "border-line bg-surface hover:border-line-strong"
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-body">
                {t.subscription.annualName}
              </span>
              <span className="tag">
                {t.subscription.recommendedBadge}
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-semibold tracking-tight text-ink tabular-nums">
                {t.subscription.annualPrice}
              </span>
              <span className="text-sm text-muted">
                {t.subscription.annualPeriod}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">
              {t.subscription.perAptNote}
            </p>
            <ul className="mt-4 space-y-2 text-sm text-body">
              {t.subscription.featuresList.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-muted" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPlan("annual")}
            aria-pressed={selectedPlan === "annual"}
            className="btn btn-secondary mt-6 w-full aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-on-ink"
          >
            {selectedPlan === "annual"
              ? t.subscription.selectedPlan
              : t.subscription.choosePlan}
          </button>
        </div>
      </div>

      {/* Moroccan Payment Box: Virement / CashPlus */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">
              {t.subscription.paymentTitle} —{" "}
              <span className="tabular-nums text-ink">
                {formatMAD(PLANS[selectedPlan].priceMAD, locale)}
              </span>
            </h2>

            <div className="seg">
              <button
                type="button"
                onClick={() => setChannel("virement")}
                aria-pressed={channel === "virement"}
              >
                {t.subscription.tabVirement}
              </button>
              <button
                type="button"
                onClick={() => setChannel("cashplus")}
                aria-pressed={channel === "cashplus"}
              >
                {t.subscription.tabCashplus}
              </button>
            </div>
          </div>

          {channel === "virement" ? (
            <div className="mt-4 space-y-2.5 rounded-2xl bg-subtle p-4 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted">
                  {t.subscription.bankNameLabel}
                </span>
                <span className="font-medium text-ink">
                  {FOUNDER_BANK_NAME}
                </span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted">
                  {t.subscription.holderLabel}
                </span>
                <span className="font-medium text-ink">
                  {FOUNDER_ACCOUNT_HOLDER}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                <div>
                  <span className="block text-muted">
                    {t.subscription.ribLabel}
                  </span>
                  <span className="tabular-nums text-sm font-semibold text-ink">
                    {FOUNDER_RIB}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(FOUNDER_RIB)}
                  className="btn btn-sm btn-secondary"
                >
                  <Copy />
                  {t.subscription.copyRib}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                <span className="text-muted">
                  {t.subscription.refLabel}
                </span>
                <span className="font-semibold text-ink tabular-nums">
                  {referenceCode}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5 rounded-2xl bg-subtle p-4 text-sm">
              <p className="text-body">
                {t.subscription.cashplusInstructions}
              </p>
              <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-2.5">
                <span className="text-muted">
                  {t.subscription.cashplusRecipient}
                </span>
                <span className="font-medium text-ink">
                  {FOUNDER_CASHPLUS_NAME}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted">
                  {t.subscription.refLabel}
                </span>
                <span className="font-semibold text-ink tabular-nums">
                  {referenceCode}
                </span>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label className="field-label">
                {t.subscription.proofLabel}
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong p-4 text-sm font-medium text-body hover:border-ink">
                <Camera />
                <span>
                  {proofUrl ? t.expenses.photoReady : t.expenses.photoHint}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleProofUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="field-label">
                {t.subscription.noteLabel}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.subscription.notePlaceholder}
                className="field"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary w-full"
            >
              <MessageCircle />
              {t.subscription.submitBtn}
            </button>
          </form>
        </div>

        {/* Request History */}
        <div className="space-y-4">
          {buildingRequests.length > 0 && (
            <section>
              <h2 className="section-title mb-3">
                {t.subscription.requestsHistory}
              </h2>
              <div className="divide-y divide-line border-y border-line">
                {buildingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="tabular-nums font-medium text-ink">
                        {formatMAD(req.amountMAD, locale)} • {req.referenceCode}
                      </p>
                      <p className="text-xs text-muted">
                        {formatDateShort(req.createdAt, locale)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        req.status === "approved"
                          ? "text-good"
                          : req.status === "rejected"
                          ? "text-bad"
                          : "text-warn"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          req.status === "approved"
                            ? "bg-good"
                            : req.status === "rejected"
                            ? "bg-bad"
                            : "bg-warn"
                        }`}
                      />
                      {req.status === "approved"
                        ? t.subscription.statusApproved
                        : req.status === "rejected"
                        ? t.subscription.statusRejected
                        : t.subscription.statusPending}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
