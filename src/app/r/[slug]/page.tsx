"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  FileText,
  Lock,
  Pin,
  Plus,
  Receipt,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/Brand";
import { Stat, Stats } from "@/components/Stat";
import { AuthControls } from "@/components/AuthControls";
import { LoadingScreen } from "@/components/LoadingScreen";
import { APP_NAME, APP_NAME_AR, SAMPLE_PORTAL_SLUG } from "@/lib/config";
import { createSeedData } from "@/lib/seed";
import {
  computeApartmentArrears,
  computeBuildingSummary,
  formatDateShort,
  formatMAD,
  formatMonthLabel,
  formatOwedMonth,
  getCurrentMonthKey,
  getMonthBalance,
  isMonthSettled,
  shiftMonthKey,
} from "@/lib/calculations";
import { readChosenPhoto } from "@/lib/image";
import { ReceiptLightbox } from "@/components/ReceiptLightbox";
import type {
  AnnouncementCategory,
  Apartment,
  Building,
  BuildingAnnouncement,
  Expense,
  MaintenanceTicket,
  MemberRole,
  Payment,
  TicketCategory,
  TicketStatus,
} from "@/lib/types";

interface CloudPortalPayload {
  building: Building;
  apartments: Apartment[];
  payments: Payment[];
  expenses: Expense[];
  announcements?: BuildingAnnouncement[];
  tickets?: MaintenanceTicket[];
  viewerRole?: MemberRole;
  viewerApartmentId?: string | null;
}

const PORTAL_TICKET_CATEGORIES: TicketCategory[] = [
  "plomberie",
  "electricite",
  "ascenseur",
  "nettoyage",
  "securite",
  "autre",
];

function getAnnouncementBadgeClass(cat: AnnouncementCategory): string {
  switch (cat) {
    case "urgence":
      return "tag-bad";
    case "ag":
      return "bg-ink text-on-ink border-ink";
    case "travaux":
      return "tag-warn";
    default:
      return "bg-subtle text-body border-line";
  }
}

function getTicketStatusClass(status: TicketStatus): string {
  switch (status) {
    case "resolved":
      return "tag-good";
    case "in_progress":
      return "tag-warn";
    default:
      return "tag-bad";
  }
}

const SHOW_ALL = { fr: "Tout afficher", ar: "عرض الكل", en: "Show all" };

export default function PublicResidentPortalPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === "string" ? params.slug : "";

  const [allReceipts, setAllReceipts] = useState(false);
  const { hydrated, data: workspace, locale, t, createTicket } =
    useApp();
  // The public sample linked from the landing page: made-up data, nothing is fetched or saved.
  const isSample = slug === SAMPLE_PORTAL_SLUG;
  const data = useMemo(() => (isSample ? createSeedData() : workspace), [isSample, workspace]);

  const [monthKey, setMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [pinInput, setPinInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [pinError, setPinError] = useState(false);
  const [lightbox, setLightbox] = useState<{
    url: string;
    caption: string;
  } | null>(null);

  const [showIssueForm, setShowIssueForm] = useState(false);
  const [issueTitle, setIssueTitle] = useState("");
  const [issueDesc, setIssueDesc] = useState("");
  const [issueCat, setIssueCat] = useState<TicketCategory>("plomberie");
  const [issueUnitLabel, setIssueUnitLabel] = useState("");
  const [issuePhoto, setIssuePhoto] = useState<string | null>(null);
  const [issueBusy, setIssueBusy] = useState(false);
  const [portalToast, setPortalToast] = useState<string | null>(null);

  const [cloudLoading, setCloudLoading] = useState(true);
  const [cloudMode, setCloudMode] = useState<"unknown" | "local" | "cloud">(
    "unknown"
  );
  const [cloudData, setCloudData] = useState<CloudPortalPayload | null>(null);
  const [cloudNotFound, setCloudNotFound] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [cloudAuthGate, setCloudAuthGate] = useState<{
    kind: "auth_required" | "access_denied";
    buildingName: string;
    city: string;
    userEmail?: string;
  } | null>(null);
  const [cloudPinRequired, setCloudPinRequired] = useState<{
    buildingName: string;
    city: string;
  } | null>(null);

  const verifyCloudPin = useCallback(
    async (pin: string) => {
      if (!slug) return;
      try {
        const res = await fetch(`/api/public/${encodeURIComponent(slug)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin }),
        });
        if (res.status === 404) {
          setCloudMode("cloud");
          setCloudNotFound(true);
          setCloudPinRequired(null);
          return;
        }
        const json = await res.json();
        if (json.mode === "local") {
          setCloudMode("local");
          return;
        }
        if (res.status === 401 && json.requiresPin) {
          setCloudMode("cloud");
          setCloudPinRequired({
            buildingName: json.buildingName ?? slug,
            city: json.city ?? "",
          });
          setPinError(Boolean(json.pinInvalid ?? true));
          return;
        }
        if (res.ok && json.building) {
          setCloudMode("cloud");
          setCloudPinRequired(null);
          setCloudNotFound(false);
          setUnlocked(true);
          setPinError(false);
          setCloudData({
            building: json.building,
            apartments: json.apartments ?? [],
            payments: json.payments ?? [],
            expenses: json.expenses ?? [],
            announcements: json.announcements ?? [],
            tickets: json.tickets ?? [],
            viewerRole: json.viewerRole,
            viewerApartmentId: json.viewerApartmentId ?? null,
          });
          return;
        }
        setLoadFailed(true);
      } catch {
        setLoadFailed(true);
      } finally {
        setCloudLoading(false);
      }
    },
    [slug]
  );

  useEffect(() => {
    if (!hydrated || !slug || isSample) return;
    let active = true;
    fetch(`/api/public/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!active) return;
        if (res.status === 404) {
          setCloudMode("cloud");
          setCloudNotFound(true);
          setCloudLoading(false);
          return;
        }
        const json = await res.json();
        if (!active) return;
        if (json.mode === "local") {
          setCloudMode("local");
          setCloudLoading(false);
          return;
        }
        if (json.requiresAuth) {
          setCloudMode("cloud");
          setCloudAuthGate({
            kind: "auth_required",
            buildingName: json.buildingName ?? slug,
            city: json.city ?? "",
          });
          setCloudLoading(false);
          return;
        }
        if (res.status === 403 && json.accessDenied) {
          setCloudMode("cloud");
          setCloudAuthGate({
            kind: "access_denied",
            buildingName: json.buildingName ?? slug,
            city: json.city ?? "",
            userEmail: json.userEmail ?? "",
          });
          setCloudLoading(false);
          return;
        }
        if (json.requiresPin) {
          setCloudMode("cloud");
          setCloudPinRequired({
            buildingName: json.buildingName ?? slug,
            city: json.city ?? "",
          });
          setCloudLoading(false);
          return;
        }
        if (res.ok && json.building) {
          setCloudMode("cloud");
          setUnlocked(true);
          setCloudData({
            building: json.building,
            apartments: json.apartments ?? [],
            payments: json.payments ?? [],
            expenses: json.expenses ?? [],
            announcements: json.announcements ?? [],
            tickets: json.tickets ?? [],
            viewerRole: json.viewerRole,
            viewerApartmentId: json.viewerApartmentId ?? null,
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
  }, [hydrated, isSample, slug]);

  const localBuilding = useMemo(
    () => (isSample ? data.buildings[0] : data.buildings.find((b) => b.shareSlug === slug)) ?? null,
    [data.buildings, isSample, slug]
  );

  const building =
    cloudMode === "cloud" ? cloudData?.building ?? null : localBuilding;

  const apartments = useMemo(() => {
    if (cloudMode === "cloud") {
      return cloudData?.apartments ?? [];
    }
    if (!localBuilding) return [];
    return data.apartments
      .filter((a) => a.buildingId === localBuilding.id && a.active)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [cloudMode, cloudData, data.apartments, localBuilding]);

  const payments = useMemo(() => {
    if (cloudMode === "cloud") {
      return cloudData?.payments ?? [];
    }
    if (!localBuilding) return [];
    return data.payments.filter((p) => p.buildingId === localBuilding.id);
  }, [cloudMode, cloudData, data.payments, localBuilding]);

  const expenses = useMemo(() => {
    if (cloudMode === "cloud") {
      return cloudData?.expenses ?? [];
    }
    if (!localBuilding) return [];
    return data.expenses
      .filter((e) => e.buildingId === localBuilding.id)
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  }, [cloudMode, cloudData, data.expenses, localBuilding]);

  const announcements = useMemo(() => {
    if (cloudMode === "cloud") {
      return cloudData?.announcements ?? [];
    }
    if (!localBuilding) return [];
    return (data.announcements ?? [])
      .filter((a) => a.buildingId === localBuilding.id)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [cloudMode, cloudData, data.announcements, localBuilding]);

  const tickets = useMemo(() => {
    if (cloudMode === "cloud") {
      return cloudData?.tickets ?? [];
    }
    if (!localBuilding) return [];
    return (data.tickets ?? [])
      .filter((tkt) => tkt.buildingId === localBuilding.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [cloudMode, cloudData, data.tickets, localBuilding]);

  const viewerUnit = useMemo(() => {
    const id = cloudData?.viewerApartmentId;
    if (!id) return null;
    return apartments.find((a) => a.id === id) ?? null;
  }, [apartments, cloudData?.viewerApartmentId]);

  const viewerPayments = useMemo(() => {
    const id = cloudData?.viewerApartmentId;
    if (!id) return [];
    return payments
      .filter((p) => p.apartmentId === id)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey) || b.paidAt.localeCompare(a.paidAt));
  }, [cloudData?.viewerApartmentId, payments]);

  const viewerArrears = useMemo(() => {
    if (!building || !viewerUnit) return null;
    return computeApartmentArrears(
      viewerUnit,
      payments,
      monthKey,
      building.startMonth
    );
  }, [building, monthKey, payments, viewerUnit]);

  const summary = useMemo(() => {
    if (!building) return null;
    return computeBuildingSummary(
      building,
      apartments,
      payments,
      expenses,
      monthKey
    );
  }, [building, apartments, payments, expenses, monthKey]);

  if (!hydrated || (!isSample && cloudLoading && cloudMode === "unknown")) {
    return <LoadingScreen locale={locale} statusText={t.common.loading} />;
  }

  if (loadFailed) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas p-6 text-center">
        <div role="alert" className="card max-w-md p-8">
          <p className="section-title">{t.portal.loadFailed}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn btn-primary mt-5"
          >
            {t.common.retryBtn}
          </button>
        </div>
      </main>
    );
  }

  if (cloudMode === "cloud" && cloudAuthGate) {
    const redirectParam = encodeURIComponent(`/r/${slug}`);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4">
        <div className="card ss-animate-fade-up w-full max-w-md p-6 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink">
            <Lock className="h-4 w-4" />
          </div>
          <p className="mt-3 text-sm font-medium text-muted">
            {cloudAuthGate.buildingName}
            {cloudAuthGate.city ? ` • ${cloudAuthGate.city}` : ""}
          </p>
          <h1 className="mt-1 text-base font-semibold text-ink">
            {cloudAuthGate.kind === "auth_required"
              ? t.portal.privateLockTitle
              : t.portal.accessDeniedTitle}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {cloudAuthGate.kind === "auth_required"
              ? t.portal.privateLockDesc
              : t.portal.accessDeniedDesc}
          </p>

          {cloudAuthGate.kind === "auth_required" ? (
            <div className="mt-5 space-y-2">
              <Link
                href={`/sign-in?redirect_url=${redirectParam}`}
                className="btn btn-primary w-full"
              >
                {t.portal.privateLockBtn}
              </Link>
              <Link
                href={`/sign-up?redirect_url=${redirectParam}`}
                className="btn btn-secondary w-full"
              >
                {t.common.signUpBtn}
              </Link>
            </div>
          ) : (
            <div className="mt-5 flex flex-col items-center gap-3">
              {cloudAuthGate.userEmail && (
                <p className="tabular-nums text-xs text-muted">
                  {cloudAuthGate.userEmail}
                </p>
              )}
              <AuthControls variant="header" />
              <Link
                href="/"
                className="text-sm font-medium text-body underline hover:text-ink"
              >
                {t.portal.backHome}
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (cloudMode === "cloud" && cloudPinRequired && !unlocked) {
    const handleCloudPinSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      void verifyCloudPin(pinInput.trim());
    };

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4">
        <div className="card ss-animate-fade-up w-full max-w-sm p-6">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink">
            <Lock className="h-4 w-4" />
          </div>
          <h1 className="mt-4 text-center text-sm font-semibold text-ink">
            {cloudPinRequired.buildingName}
          </h1>
          <p className="mt-1 text-center text-sm text-muted">
            {t.portal.pinDesc}
          </p>

          <form onSubmit={handleCloudPinSubmit} className="mt-5 space-y-3">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={t.portal.pinPlaceholder}
              className="field"
            />
            {pinError && (
              <p className="text-center text-sm font-medium text-bad">
                {t.portal.pinError}
              </p>
            )}
            <button
              type="submit"
              className="btn btn-primary w-full"
            >
              {t.portal.unlockBtn}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (cloudNotFound || !building || !summary) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-6 text-center">
        <div className="card max-w-md p-8">
          <h1 className="text-base font-semibold text-ink">
            {t.portal.notFoundTitle}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {t.portal.notFoundDesc}
          </p>
          <Link
            href="/"
            className="btn btn-primary mt-5"
          >
            {t.portal.backHome}
          </Link>
        </div>
      </div>
    );
  }

  const requiresLocalPin =
    cloudMode !== "cloud" && Boolean(building.sharePin.trim());
  if (requiresLocalPin && !unlocked) {
    const handlePinSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (pinInput.trim() === building.sharePin.trim()) {
        setUnlocked(true);
        setPinError(false);
      } else {
        setPinError(true);
      }
    };

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4">
        <div className="card ss-animate-fade-up w-full max-w-sm p-6">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink">
            <Lock className="h-4 w-4" />
          </div>
          <h1 className="mt-4 text-center text-sm font-semibold text-ink">
            {building.name}
          </h1>
          <p className="mt-1 text-center text-sm text-muted">
            {t.portal.pinDesc}
          </p>

          <form onSubmit={handlePinSubmit} className="mt-5 space-y-3">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={t.portal.pinPlaceholder}
              className="field"
            />
            {pinError && (
              <p className="text-center text-sm font-medium text-bad">
                {t.portal.pinError}
              </p>
            )}
            <button
              type="submit"
              className="btn btn-primary w-full"
            >
              {t.portal.unlockBtn}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const collectionPct =
    summary.monthExpected > 0
      ? Math.min(
          100,
          Math.round((summary.monthCollected / summary.monthExpected) * 100)
        )
      : 0;

  const lateLabel = (months: number) =>
    `${months} ${months === 1 ? t.payments.monthLateSingular : t.payments.monthsLate}`;

  const showPortalToast = (msg: string) => {
    setPortalToast(msg);
    window.setTimeout(() => setPortalToast(null), 3500);
  };

  const handleIssuePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const photo = await readChosenPhoto(e, () => showPortalToast(t.common.photoUnreadable));
    if (photo) setIssuePhoto(photo);
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTitle.trim()) return;
    if (isSample) {
      showPortalToast(t.portal.sampleNotice);
      return;
    }
    setIssueBusy(true);

    if (cloudMode === "cloud") {
      try {
        const res = await fetch(
          `/api/public/${encodeURIComponent(slug)}/tickets`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: issueTitle.trim(),
              description: issueDesc.trim(),
              category: issueCat,
              unitLabel: viewerUnit?.unitLabel || issueUnitLabel.trim(),
              photoUrl: issuePhoto,
            }),
          }
        );
        const json = await res.json();
        if (res.ok && json.ticket) {
          setCloudData((prev) =>
            prev
              ? { ...prev, tickets: [json.ticket, ...(prev.tickets ?? [])] }
              : prev
          );
          setIssueTitle("");
          setIssueDesc("");
          setIssueUnitLabel("");
          setIssuePhoto(null);
          setShowIssueForm(false);
          showPortalToast(t.portal.issueSubmittedToast);
        } else {
          showPortalToast(json?.message || t.common.syncErrorToast);
        }
      } catch {
        showPortalToast(t.common.syncErrorToast);
      } finally {
        setIssueBusy(false);
      }
      return;
    }

    const ok = await createTicket({
      title: issueTitle.trim(),
      description: issueDesc.trim(),
      category: issueCat,
      unitLabel: issueUnitLabel.trim(),
      photoUrl: issuePhoto,
    });
    setIssueBusy(false);
    if (ok) {
      setIssueTitle("");
      setIssueDesc("");
      setIssueUnitLabel("");
      setIssuePhoto(null);
      setShowIssueForm(false);
      showPortalToast(t.portal.issueSubmittedToast);
    }
  };

  return (
    <div className="min-h-screen bg-canvas pb-12 text-ink">
      {isSample && (
        <p className="bg-warn-soft px-4 py-2 text-center text-sm font-medium text-warn">
          {t.portal.sampleNotice}
        </p>
      )}
      <PageHeader auth width="max-w-4xl">
        {(cloudMode !== "cloud" ||
          cloudData?.viewerRole === "syndic" ||
          cloudData?.viewerRole === "assistant") && (
          <Link href="/" className="btn btn-sm btn-ghost max-sm:hidden">
            {t.portal.manageBtn}
          </Link>
        )}
      </PageHeader>

      <main className="mx-auto max-w-4xl space-y-10 px-4 pt-4 sm:px-6 sm:pt-8">
        <div>
          <h1 className="page-title">{building.name}</h1>
          <p className="page-hint">{building.city}</p>
        </div>

        {/* Personal Receipts & History Card (Invited linked unit) */}
        {viewerUnit ? (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="section-title">
                    {t.portal.myReceiptsTitle}
                  </h2>
                  <span className="tag">
                    {viewerUnit.unitLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-muted">{t.portal.myReceiptsDesc}</p>
              </div>
              {viewerArrears && (
                <span
                  className={`tag ${
                    viewerArrears.unpaidMonths.length === 0
                      ? "tag-good"
                      : "tag-bad"
                  }`}
                >
                  {viewerArrears.unpaidMonths.length === 0
                    ? t.payments.upToDate
                    : `${lateLabel(viewerArrears.unpaidMonths.length)} (${formatMAD(
                        viewerArrears.totalOwed,
                        locale
                      )})`}
                </span>
              )}
            </div>

            {viewerArrears && viewerArrears.unpaidMonths.length > 0 && (
              <p className="border-b border-line py-3 text-sm text-body">
                <span className="font-semibold">{t.payments.stillOwed} :</span>{" "}
                {viewerArrears.unpaidMonths
                  .map((m) => formatOwedMonth(m, viewerArrears.partialMonths, locale))
                  .join(locale === "ar" ? "، " : ", ")}
              </p>
            )}

            {viewerPayments.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted">
                {t.portal.myReceiptsEmpty}
              </p>
            ) : (
              <div className="divide-y divide-line">
                {(allReceipts ? viewerPayments : viewerPayments.slice(0, 3)).map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">
                          {formatMonthLabel(p.monthKey, locale)}
                        </span>
                        <span className="tabular-nums text-xs text-muted">
                          #{p.receiptNumber}
                        </span>
                        <span className="tag">
                          {t.payments.methods[p.method]}
                        </span>
                      </div>
                      {p.note && (
                        <p className="mt-0.5 text-xs text-muted">
                          {p.note}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="tabular-nums text-sm font-semibold text-ink">
                        {formatMAD(p.amount, locale)}
                      </span>
                      <Link
                        href={`/receipt/${p.id}?from=portal`}
                        className="btn btn-sm btn-secondary"
                      >
                        <FileText />
                        <span>{t.portal.viewReceiptPdf}</span>
                      </Link>
                    </div>
                  </div>
                ))}
                {!allReceipts && viewerPayments.length > 3 && (
                  <button type="button" onClick={() => setAllReceipts(true)} className="btn btn-ghost w-full">
                    {SHOW_ALL[locale]} ({viewerPayments.length})
                  </button>
                )}
              </div>
            )}
          </section>
        ) : cloudData?.viewerRole === "tenant" ? (
          <div className="notice">
            {t.portal.myReceiptsLinkHint}
          </div>
        ) : null}

        <Stats columns="grid-cols-2 sm:grid-cols-3">
          <div className="max-sm:col-span-2">
            <Stat
              label={t.kpi.treasuryBalance}
              value={formatMAD(summary.currentBalance, locale)}
              hint={`${t.kpi.openingShort} : ${formatMAD(summary.openingBalance, locale)}`}
            />
          </div>
          <Stat
            label={t.kpi.collectedMonth}
            value={formatMAD(summary.monthCollected, locale)}
            hint={
              <span className="flex items-center gap-2">
                <span className="h-1 min-w-6 flex-1 overflow-hidden rounded-full bg-subtle sm:max-w-28">
                  <span className="block h-full rounded-full bg-good" style={{ width: `${collectionPct}%` }} />
                </span>
                {summary.paidCount}/{summary.totalActiveUnits}
              </span>
            }
          />
          <Stat
            label={t.expenses.totalAllTime}
            value={formatMAD(summary.totalExpensesAllTime, locale)}
            hint={`${expenses.length} ${t.report.countUnit}`}
          />
        </Stats>

        {/* Building Announcements */}
        {announcements.length > 0 && (
          <section>
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <h2 className="section-title">
                {t.portal.announcementsTitle}
              </h2>
            </div>
            <div className="divide-y divide-line">
              {announcements.map((ann) => (
                <div key={ann.id} className="space-y-1.5 py-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ann.pinned && (
                      <span className="tag">
                        <Pin className="size-3" />
                        <span>{t.community.pinnedBadge}</span>
                      </span>
                    )}
                    <span
                      className={`tag ${getAnnouncementBadgeClass(
                        ann.category
                      )}`}
                    >
                      {t.community.categories[ann.category]}
                    </span>
                    <span className="tabular-nums text-xs text-muted">
                      {formatDateShort(ann.createdAt, locale)}
                    </span>
                  </div>
                  <h3 className="font-medium text-ink">
                    {ann.title}
                  </h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-body">
                    {ann.body}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">
              {t.payments.title}
            </h2>
            <div className="inline-flex items-center">
              <button
                type="button"
                aria-label={locale === "ar" ? "الشهر السابق" : locale === "en" ? "Previous month" : "Mois précédent"}
                onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
                className="btn btn-sm btn-icon btn-ghost"
              >
                <ChevronLeft className="rtl:rotate-180" />
              </button>
              <span className="min-w-32 text-center text-sm font-medium text-ink">
                {formatMonthLabel(monthKey, locale)}
              </span>
              <button
                type="button"
                aria-label={locale === "ar" ? "الشهر التالي" : locale === "en" ? "Next month" : "Mois suivant"}
                onClick={() => setMonthKey(shiftMonthKey(monthKey, 1))}
                className="btn btn-sm btn-icon btn-ghost"
              >
                <ChevronRight className="rtl:rotate-180" />
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-x-6 border-t border-line sm:grid-cols-3 md:grid-cols-4">
            {apartments.map((apt) => {
              const balance = getMonthBalance(apt, payments, monthKey);
              const monthPayment = balance.payments.at(-1);
              const isPaid = isMonthSettled(balance);
              const isViewerUnit = cloudData?.viewerApartmentId === apt.id;
              const canViewReceipt =
                Boolean(monthPayment) &&
                (isViewerUnit ||
                  cloudData?.viewerRole === "syndic" ||
                  cloudData?.viewerRole === "assistant");
              const arrears = computeApartmentArrears(
                apt,
                payments,
                monthKey,
                building.startMonth
              );
              const nothingOwed = arrears.unpaidMonths.length === 0;
              return (
                <div
                  key={apt.id}
                  className="border-b border-line py-3"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate text-sm font-semibold text-ink">
                        {apt.unitLabel}
                      </span>
                      {isViewerUnit && (
                        <span className="tag">
                          {t.portal.yourUnitBadge}
                        </span>
                      )}
                    </div>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isPaid || nothingOwed ? "bg-good" : "bg-bad"
                      }`}
                    />
                  </div>
                  {building.showNamesPublicly && apt.residentName && (
                    <p className="mt-1 truncate text-sm text-muted">
                      {apt.residentName}
                    </p>
                  )}
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <p
                      className={`text-xs font-medium ${
                        isPaid || nothingOwed
                          ? "text-good"
                          : "text-bad"
                      }`}
                    >
                      {isPaid
                        ? t.payments.statusPaid
                        : nothingOwed
                        ? t.payments.upToDate
                        : monthPayment && arrears.unpaidMonths.length === 1
                        ? t.payments.statusPartial
                        : lateLabel(arrears.unpaidMonths.length)}
                    </p>
                    {canViewReceipt && monthPayment && (
                      <Link
                        href={`/receipt/${monthPayment.id}?from=portal`}
                        className="text-xs font-semibold text-body underline hover:text-ink"
                      >
                        {t.portal.viewReceiptPdf}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="size-4 shrink-0" />
            {t.portal.privacyNote}
          </p>
        </section>

        <section>
          <div className="border-b border-line pb-3">
            <h2 className="section-title">
              {t.portal.expensesFeed}
            </h2>
            <p className="text-sm text-muted">{t.portal.tapPhoto}</p>
          </div>

          {expenses.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              {t.expenses.noExpenses}
            </p>
          ) : (
            <div className="divide-y divide-line">
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {exp.receiptPhotoUrl ? (
                      <button
                        type="button"
                        aria-label={`${t.expenses.viewPhoto} — ${exp.description}`}
                        onClick={() => setLightbox({ url: exp.receiptPhotoUrl!, caption: exp.description })}
                        className="size-11 shrink-0 cursor-pointer overflow-hidden rounded-[10px] bg-subtle hover:opacity-75"
                      >
                        <Image
                          src={exp.receiptPhotoUrl}
                          alt={exp.description}
                          width={40}
                          height={40}
                          unoptimized
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-subtle text-muted">
                        <Receipt className="h-4 w-4" />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-medium text-ink">
                        {exp.description}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2 text-sm text-muted">
                        <span>{t.expenses.categories[exp.category]}</span>
                        <span>•</span>
                        <span className="tabular-nums">
                          {formatDateShort(exp.expenseDate, locale)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-medium whitespace-nowrap text-ink tabular-nums">
                      {formatMAD(exp.amount, locale)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Maintenance Reports & Issues */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div>
              <h2 className="section-title">
                <span>{t.portal.ticketsTitle}</span>
              </h2>
              <p className="text-sm text-muted">{t.portal.ticketsDesc}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowIssueForm((v) => !v)}
              className="btn btn-sm btn-primary"
            >
              {showIssueForm ? (
                <X />
              ) : (
                <Plus />
              )}
              <span>{showIssueForm ? t.common.close : t.portal.reportIssueBtn}</span>
            </button>
          </div>

          {showIssueForm && (
            <form
              onSubmit={handleIssueSubmit}
              className="space-y-4 border-b border-line py-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label htmlFor="p-field-1" className="field-label">
                    {t.community.ticketTitleLabel} *
                  </label>
                  <input
                    id="p-field-1"
                    type="text"
                    required
                    value={issueTitle}
                    onChange={(e) => setIssueTitle(e.target.value)}
                    placeholder={t.portal.issueTitlePlaceholder}
                    className="field"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="p-field-2" className="field-label">
                    {t.community.ticketCategoryLabel}
                  </label>
                  <select
                    id="p-field-2"
                    value={issueCat}
                    onChange={(e) => setIssueCat(e.target.value as TicketCategory)}
                    className="field"
                  >
                    {PORTAL_TICKET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t.community.ticketCategories[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="p-field-3" className="field-label">
                    {t.community.ticketUnitLabel}
                  </label>
                  <input
                    id="p-field-3"
                    type="text"
                    value={viewerUnit ? viewerUnit.unitLabel : issueUnitLabel}
                    disabled={Boolean(viewerUnit)}
                    onChange={(e) => setIssueUnitLabel(e.target.value)}
                    placeholder="Apt..."
                    className="field"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="p-field-4" className="field-label">
                  {t.community.ticketDescLabel}
                </label>
                <textarea
                  id="p-field-4"
                  rows={2}
                  value={issueDesc}
                  onChange={(e) => setIssueDesc(e.target.value)}
                  placeholder={t.portal.issueDescPlaceholder}
                  className="field"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <label className="btn btn-sm btn-secondary cursor-pointer">
                    <Camera />
                    <span>{t.portal.issuePhotoLabel}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleIssuePhoto}
                    />
                  </label>
                  {issuePhoto && (
                    <button
                      type="button"
                      onClick={() => setIssuePhoto(null)}
                      className="text-sm font-medium text-bad underline"
                    >
                      {t.expenses.removePhoto}
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={issueBusy}
                  className="btn btn-primary"
                >
                  {t.portal.issueSubmitBtn}
                </button>
              </div>
            </form>
          )}

          {tickets.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              {t.portal.noTicketsYet}
            </p>
          ) : (
            <div className="divide-y divide-line">
              {tickets.map((tkt) => (
                <div
                  key={tkt.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-4"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {tkt.photoUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({ url: tkt.photoUrl!, caption: tkt.title })
                        }
                        className="size-11 shrink-0 cursor-pointer overflow-hidden rounded-[10px] bg-subtle hover:opacity-75"
                      >
                        <Image
                          src={tkt.photoUrl}
                          alt={tkt.title}
                          width={40}
                          height={40}
                          unoptimized
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-subtle text-muted">
                        <Wrench className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`tag ${getTicketStatusClass(
                            tkt.status
                          )}`}
                        >
                          {t.community.ticketStatuses[tkt.status]}
                        </span>
                        <span className="tag">
                          {t.community.ticketCategories[tkt.category]}
                        </span>
                        {tkt.unitLabel && (
                          <span className="text-xs font-medium text-muted">
                            • {tkt.unitLabel}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-sm font-medium text-ink">
                        {tkt.title}
                      </h3>
                      {tkt.description && (
                        <p className="mt-0.5 text-sm text-muted">
                          {tkt.description}
                        </p>
                      )}
                      {tkt.adminNote && (
                        <p className="notice mt-2">
                          <span className="font-semibold">{t.portal.adminResponseLabel}:</span>{" "}
                          {tkt.adminNote}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="tabular-nums text-xs text-muted">
                    {formatDateShort(tkt.createdAt, locale)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm">
          <span className="text-muted">
            {t.portal.poweredBy}{" "}
            <strong className="font-semibold text-ink">
              {locale === "ar" ? APP_NAME_AR : APP_NAME}
            </strong>
          </span>
          <Link
            href="/"
            className="font-medium text-ink underline hover:text-body"
          >
            {t.portal.tryFree} →
          </Link>
        </footer>
      </main>

      {portalToast && (
        <div role="status" className="toast ss-animate-toast">
          {portalToast}
        </div>
      )}

      <ReceiptLightbox
        imageUrl={lightbox?.url ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
