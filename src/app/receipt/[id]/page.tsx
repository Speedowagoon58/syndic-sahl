"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Lock, Printer } from "lucide-react";
import { ThemeToggle } from "@/components/Brand";
import { useApp } from "@/context/AppContext";
import { LoadingScreen } from "@/components/LoadingScreen";
import { APP_NAME } from "@/lib/config";
import {
  formatDateShort,
  formatMAD,
  formatMonthLabel,
  getReceiptProgress,
} from "@/lib/calculations";
import type { MemberRole, Payment } from "@/lib/types";

interface CloudReceiptPayload {
  payment: Payment;
  building: { id: string; name: string; city: string; shareSlug?: string };
  apartment: { id: string; unitLabel: string; residentName: string };
  viewerRole?: MemberRole;
  month?: ReturnType<typeof getReceiptProgress>;
}

export default function ReceiptPage() {
  const params = useParams<{ id: string }>();
  const paymentId = typeof params?.id === "string" ? params.id : "";

  const { hydrated, data, locale, t } = useApp();
  const [cloudLoading, setCloudLoading] = useState(true);
  const [cloudMode, setCloudMode] = useState<"unknown" | "local" | "cloud">(
    "unknown"
  );
  const [cloudReceipt, setCloudReceipt] = useState<CloudReceiptPayload | null>(
    null
  );
  const [cloudError, setCloudError] = useState<
    "none" | "auth_required" | "forbidden"
  >("none");
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!hydrated || !paymentId) return;
    let active = true;
    fetch(`/api/receipt/${encodeURIComponent(paymentId)}`)
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setCloudMode("cloud");
          setCloudError("auth_required");
          setCloudLoading(false);
          return;
        }
        if (res.status === 403) {
          setCloudMode("cloud");
          setCloudError("forbidden");
          setCloudLoading(false);
          return;
        }
        if (res.status === 404) {
          setCloudMode("cloud");
          setCloudReceipt(null);
          setCloudLoading(false);
          return;
        }
        const json = await res.json();
        if (!active) return;
        if (json.mode === "local") {
          setCloudMode("local");
        } else if (res.ok && json.payment) {
          setCloudMode("cloud");
          setCloudReceipt({
            payment: json.payment,
            building: json.building,
            apartment: json.apartment,
            viewerRole: json.viewerRole,
            month: json.month,
          });
        } else {
          setLoadFailed(true);
        }
        setCloudLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoadFailed(true);
        setCloudLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hydrated, paymentId]);

  if (!hydrated || (cloudLoading && cloudMode === "unknown")) {
    return <LoadingScreen locale={locale} statusText={t.common.loading} />;
  }

  if (cloudError !== "none") {
    const redirectParam = encodeURIComponent(`/receipt/${paymentId}`);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-6 text-center">
        <div className="card ss-animate-fade-up w-full max-w-md p-7">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink">
            <Lock className="h-4 w-4" />
          </div>
          <h1 className="mt-4 text-sm font-semibold text-ink">
            {cloudError === "auth_required"
              ? t.receipt.authRequiredTitle
              : t.receipt.forbiddenTitle}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {cloudError === "auth_required"
              ? t.receipt.authRequiredDesc
              : t.receipt.forbiddenDesc}
          </p>
          {cloudError === "auth_required" ? (
            <Link
              href={`/sign-in?redirect_url=${redirectParam}`}
              className="btn btn-primary mt-5 w-full"
            >
              {t.common.signInBtn}
            </Link>
          ) : (
            <Link
              href="/"
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-on-ink"
            >
              <ArrowLeft />
              {t.portal.backHome}
            </Link>
          )}
        </div>
      </div>
    );
  }

  const localPayment = data.payments.find((p) => p.id === paymentId);
  const localBuilding = localPayment
    ? data.buildings.find((b) => b.id === localPayment.buildingId)
    : null;
  const localApartment = localPayment
    ? data.apartments.find((a) => a.id === localPayment.apartmentId)
    : null;

  const payment =
    cloudMode === "cloud" ? cloudReceipt?.payment ?? null : localPayment ?? null;
  const building =
    cloudMode === "cloud"
      ? cloudReceipt?.building ?? null
      : localBuilding ?? null;
  const apartment =
    cloudMode === "cloud"
      ? cloudReceipt?.apartment ?? null
      : localApartment ?? null;

  const month =
    cloudMode === "cloud"
      ? cloudReceipt?.month
      : localPayment && localApartment
        ? getReceiptProgress(localApartment, data.payments, localPayment)
        : undefined;

  if (!payment || !building || !apartment) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-6 text-center">
        <div className="card max-w-md p-8">
          <p className="section-title">
            {loadFailed ? t.portal.loadFailed : t.receipt.notFound}
          </p>
          {loadFailed && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="me-2 mt-4 rounded-lg border border-line px-3.5 py-2 text-sm font-medium text-ink"
            >
              {t.common.retryBtn}
            </button>
          )}
          <Link
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-sm font-medium text-on-ink"
          >
            <ArrowLeft />
            {t.receipt.backBtn}
          </Link>
        </div>
      </div>
    );
  }

  const fromPortal =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("from") === "portal";
  const isPortalReturn =
    Boolean(building.shareSlug) &&
    (fromPortal ||
      (cloudMode === "cloud" && cloudReceipt?.viewerRole === "tenant"));
  const backHref = isPortalReturn ? `/r/${building.shareSlug}` : "/";
  const backLabel = isPortalReturn ? t.receipt.backToPortal : t.receipt.backBtn;

  return (
    <div className="min-h-screen bg-canvas px-4 pt-3 pb-12 text-ink">
      <div className="no-print mx-auto mb-4 flex max-w-xl items-center justify-between gap-2">
        <Link href={backHref} aria-label={backLabel} className="btn btn-ghost -ms-3 min-w-0 shrink">
          <ArrowLeft className="rtl:rotate-180" />
          <span className="truncate max-sm:hidden">{backLabel}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
          <button type="button" onClick={() => window.print()} className="btn btn-primary">
            <Printer />
            {t.receipt.printBtn}
          </button>
        </div>
      </div>

      {/* Printable Quittance Sheet */}
      <div className="paper print-sheet mx-auto max-w-xl rounded-2xl border border-line p-5 sm:p-10">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b border-line pb-6">
          <div>
            <p className="stat-label">
              {t.receipt.subtitleAr}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
              {t.receipt.title}
            </h1>
            <p className="mt-1 text-body">
              {building.name} — {building.city}
            </p>
          </div>
          <div className="sm:text-end">
            <span className="stat-label block">
              {t.receipt.receiptNo}
            </span>
            <span className="mt-0.5 block tabular-nums text-sm font-semibold text-ink">
              {payment.receiptNumber}
            </span>
            <span className="mt-1 block tabular-nums text-sm text-muted">
              {formatDateShort(payment.paidAt, locale)}
            </span>
          </div>
        </div>

        <div className="divide-y divide-line py-3 text-sm">
          <div className="flex justify-between gap-6 py-3">
            <span className="text-muted">
              {t.receipt.unit}
            </span>
            <span className="text-end font-medium text-ink">
              {apartment.unitLabel}
            </span>
          </div>
          <div className="flex justify-between gap-6 py-3">
            <span className="text-muted">
              {t.receipt.resident}
            </span>
            <span className="text-end font-medium text-ink">
              {apartment.residentName || "—"}
            </span>
          </div>
          <div className="flex justify-between gap-6 py-3">
            <span className="text-muted">
              {t.receipt.period}
            </span>
            <span className="text-end font-medium text-ink">
              {formatMonthLabel(payment.monthKey, locale)}
            </span>
          </div>
          <div className="flex justify-between gap-6 py-3">
            <span className="text-muted">
              {t.receipt.method}
            </span>
            <span className="text-end font-medium text-ink">
              {t.payments.methods[payment.method]}
            </span>
          </div>
          {payment.note && (
            <div className="flex justify-between gap-6 py-3">
              <span className="text-muted">
                {t.receipt.note}
              </span>
              <span className="min-w-0 text-end break-words text-body">
                {payment.note}
              </span>
            </div>
          )}
        </div>

        {/* Amount Paid Box */}
        <div className="flex items-baseline justify-between gap-4 border-y border-line py-5">
          <span className="stat-label">
            {t.receipt.amount}
          </span>
          <span className="tabular-nums text-2xl font-semibold text-ink">
            {formatMAD(payment.amount, locale)}
          </span>
        </div>

        {/* A month paid in several parts: where it stood after this receipt */}
        {month && (month.remaining > 0 || month.paidToDate !== payment.amount) && (
          <dl className="divide-y divide-line border-b border-line text-sm">
            {[
              [t.receipt.monthDue, month.due],
              [t.receipt.monthPaid, month.paidToDate],
              [t.receipt.monthLeft, month.remaining],
            ].map(([label, amount]) => (
              <div key={label} className="flex justify-between py-2.5">
                <dt className="text-muted">{label}</dt>
                <dd className="tabular-nums font-semibold text-ink">
                  {formatMAD(Number(amount), locale)}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-good">
            <span className="h-1.5 w-1.5 rounded-full bg-good" />
            {t.receipt.certified}
          </span>
          <span>{APP_NAME} • Maroc</span>
        </div>
      </div>
    </div>
  );
}
