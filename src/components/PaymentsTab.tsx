"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  LayoutGrid,
  MessageCircle,
  RotateCcw,
  Search,
} from "lucide-react";
import { PaymentModal } from "@/components/PaymentModal";
import { useApp } from "@/context/AppContext";
import {
  computeApartmentArrears,
  computeBuildingSummary,
  formatMAD,
  formatMonthLabel,
  getBillingCycleMonths,
  getMonthBalance,
  getReceiptProgress,
  isMonthSettled,
  normalizeBillingCycle,
  shiftMonthKey,
} from "@/lib/calculations";
import { exportPaymentsCsv } from "@/lib/export-csv";
import {
  buildReceiptMessage,
  buildReminderMessage,
  buildWhatsAppUrl,
} from "@/lib/whatsapp";
import type { Apartment, Payment, WhatsAppLang } from "@/lib/types";

const PREVIOUS = { fr: "Précédent", ar: "السابق", en: "Previous" };
const NEXT = { fr: "Suivant", ar: "التالي", en: "Next" };

export function PaymentsTab() {
  const router = useRouter();
  const {
    t,
    locale,
    whatsappLang,
    setWhatsappLang,
    activeBuilding,
    buildingApartments,
    buildingPayments,
    buildingExpenses,
    selectedMonthKey,
    setSelectedMonthKey,
    cancelPayment,
  } = useApp();

  const [viewMode, setViewMode] = useState<"monthly" | "matrix">("monthly");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "paid" | "unpaid">("all");

  const [paying, setPaying] = useState<{ apt: Apartment; monthKey: string } | null>(null);
  const closeModal = useCallback(() => setPaying(null), []);

  const selectedYear = selectedMonthKey.slice(0, 4);
  const yearMonthKeys = useMemo(
    () =>
      Array.from({ length: 12 }, (_, idx) => {
        const m = String(idx + 1).padStart(2, "0");
        return `${selectedYear}-${m}`;
      }),
    [selectedYear]
  );

  const summary = useMemo(
    () =>
      computeBuildingSummary(
        activeBuilding,
        buildingApartments,
        buildingPayments,
        buildingExpenses,
        selectedMonthKey
      ),
    [
      activeBuilding,
      buildingApartments,
      buildingPayments,
      buildingExpenses,
      selectedMonthKey,
    ]
  );

  const activeApartments = useMemo(
    () => buildingApartments.filter((a) => a.active),
    [buildingApartments]
  );

  const paymentsByApartment = useMemo(() => {
    const map = new Map<string, Payment[]>();
    for (const p of buildingPayments) {
      const own = map.get(p.apartmentId);
      if (own) own.push(p);
      else map.set(p.apartmentId, [p]);
    }
    return map;
  }, [buildingPayments]);

  const allRows = useMemo(
    () =>
      activeApartments.map((apt) => {
        const payments = paymentsByApartment.get(apt.id) ?? [];
        const balance = getMonthBalance(apt, payments, selectedMonthKey);
        const arrears = computeApartmentArrears(apt, payments, selectedMonthKey, activeBuilding.startMonth);
        const isPaid = isMonthSettled(balance);
        return { apt, payments, balance, arrears, isPaid, isLate: !isPaid && arrears.unpaidMonths.length > 0 };
      }),
    [activeApartments, paymentsByApartment, selectedMonthKey, activeBuilding.startMonth]
  );
  const unpaidCount = allRows.filter((row) => row.isLate).length;

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter(({ apt, isPaid, isLate }) => {
      if (viewMode === "monthly") {
        if (filter === "paid" && !isPaid) return false;
        if (filter === "unpaid" && !isLate) return false;
      }
      return (
        !q ||
        apt.unitLabel.toLowerCase().includes(q) ||
        apt.residentName.toLowerCase().includes(q) ||
        apt.phone.toLowerCase().includes(q)
      );
    });
  }, [allRows, filter, search, viewMode]);

  const collectionPct =
    summary.monthExpected > 0
      ? Math.min(
          100,
          Math.round((summary.monthCollected / summary.monthExpected) * 100)
        )
      : 0;

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";
  const portalUrl = `${origin}/r/${activeBuilding.shareSlug}`;

  const receiptWaUrl = (apt: Apartment, payment: Payment) =>
    buildWhatsAppUrl(
      apt.phone,
      buildReceiptMessage({
        lang: whatsappLang,
        buildingName: activeBuilding.name,
        unitLabel: apt.unitLabel,
        residentName: apt.residentName,
        monthKey: payment.monthKey,
        amount: payment.amount,
        remaining: getReceiptProgress(apt, buildingPayments, payment).remaining,
        receiptNumber: payment.receiptNumber,
        receiptUrl: `${origin}/receipt/${payment.id}`,
      })
    );

  const undoPayment = (payment: Payment) => {
    const details = `${payment.receiptNumber} • ${formatMAD(payment.amount, locale)}`;
    if (window.confirm(`${t.payments.confirmUndo}\n${details}`)) cancelPayment(payment.id);
  };

  const step = viewMode === "matrix" ? 12 : 1;
  const unitName = (apt: Apartment) => (
    <>
      <div className="font-medium text-ink">{apt.unitLabel}</div>
      <div className="truncate text-muted">{apt.residentName || "—"}</div>
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="page-title">{t.payments.title}</h1>
          <p className="page-hint">
            <bdi>{activeBuilding.name}</bdi> · <span className="tabular-nums">{summary.totalActiveUnits}</span>{" "}
            {t.header.lotActivePlural}
          </p>
        </div>

        <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-between">
          <button
            type="button"
            onClick={() => setSelectedMonthKey(shiftMonthKey(selectedMonthKey, -step))}
            className="btn btn-icon btn-secondary"
            aria-label={PREVIOUS[locale]}
          >
            <ChevronLeft className="rtl:rotate-180" />
          </button>
          <span className="min-w-36 text-center text-base font-medium text-ink tabular-nums">
            {viewMode === "matrix" ? selectedYear : formatMonthLabel(selectedMonthKey, locale)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedMonthKey(shiftMonthKey(selectedMonthKey, step))}
            className="btn btn-icon btn-secondary"
            aria-label={NEXT[locale]}
          >
            <ChevronRight className="rtl:rotate-180" />
          </button>
        </div>
      </div>

      {/* The balance first, then the month's three figures */}
      <dl className="grid grid-cols-3 gap-x-4 gap-y-5 border-y border-line py-5 lg:grid-cols-4 lg:gap-x-8">
        <div className="col-span-3 lg:col-span-1">
          <dt className="stat-label">{t.kpi.treasuryBalance}</dt>
          <dd className="mt-1 text-3xl font-semibold tracking-tight text-ink tabular-nums">
            {formatMAD(summary.currentBalance, locale)}
          </dd>
          <dd className="mt-1 text-sm text-muted tabular-nums">
            {t.kpi.openingShort} : {formatMAD(summary.openingBalance, locale)}
          </dd>
        </div>

        <div>
          <dt className="stat-label max-sm:text-xs">{t.kpi.collectedMonth}</dt>
          <dd className="stat-value max-sm:text-base">{formatMAD(summary.monthCollected, locale)}</dd>
          <dd className="mt-2 flex items-center gap-2 text-xs text-muted tabular-nums sm:text-sm">
            <span className="h-1 min-w-6 flex-1 overflow-hidden rounded-full bg-subtle sm:max-w-28">
              <span className="block h-full rounded-full bg-good" style={{ width: `${collectionPct}%` }} />
            </span>
            {collectionPct}%
          </dd>
        </div>

        <div>
          <dt className="stat-label max-sm:text-xs">{t.kpi.expensesMonth}</dt>
          <dd className="stat-value max-sm:text-base">{formatMAD(summary.monthExpensesTotal, locale)}</dd>
          <dd className="mt-1 text-sm text-muted tabular-nums max-sm:hidden">
            {t.expenses.totalAllTime} : {formatMAD(summary.totalExpensesAllTime, locale)}
          </dd>
        </div>

        <div>
          <dt className="stat-label max-sm:text-xs">{t.kpi.cumulativeArrears}</dt>
          <dd className={`stat-value max-sm:text-base ${summary.totalArrears > 0 ? "!text-bad" : ""}`}>
            {formatMAD(summary.totalArrears, locale)}
          </dd>
          <dd className="mt-1 text-sm text-muted max-sm:hidden">{t.kpi.arrearsHint}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative order-1 w-full sm:order-2 sm:w-64">
          <Search className="pointer-events-none absolute start-3 top-3.5 size-4 text-muted sm:top-3" />
          <input
            type="search"
            aria-label={t.payments.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.payments.searchPlaceholder}
            className="field ps-9"
          />
        </div>

        <div className="order-2 flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 sm:order-1 sm:justify-start">
          {viewMode === "monthly" && (
            <div className="seg">
              {(
                [
                  { id: "all", label: t.payments.filterAll, count: activeApartments.length },
                  { id: "paid", label: t.payments.filterPaid, count: summary.paidCount },
                  { id: "unpaid", label: t.payments.filterUnpaid, count: unpaidCount },
                ] as const
              ).map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label}
                  <span className="text-xs text-muted tabular-nums">{f.count}</span>
                </button>
              ))}
            </div>
          )}
          <div className="seg">
            {(
              [
                { id: "monthly", label: t.payments.viewMonthly, Icon: CalendarDays },
                { id: "matrix", label: t.payments.viewMatrix, Icon: LayoutGrid },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={viewMode === id}
                aria-label={label}
                title={label}
                onClick={() => setViewMode(id)}
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {viewMode === "matrix" && <p className="text-sm text-muted">{t.payments.matrixHint}</p>}

      {rows.length === 0 ? (
        <p className="border-y border-line py-12 text-center text-sm text-muted">{t.payments.noResults}</p>
      ) : viewMode === "matrix" ? (
        <div key="matrix" className="ss-animate-tab -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full border-collapse text-sm">
            <thead className="table-head">
              <tr>
                <th className="sticky start-0 bg-canvas py-3 pe-3 text-start">{t.report.unitCol}</th>
                {t.monthsShort.map((label, idx) => (
                  <th
                    key={label}
                    className={`px-1 py-3 text-center ${
                      yearMonthKeys[idx] === selectedMonthKey ? "!font-semibold text-ink" : ""
                    }`}
                  >
                    {label}
                  </th>
                ))}
                <th className="py-3 ps-3 text-end">{t.report.amountOwedCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ apt, payments, arrears }) => (
                <tr key={apt.id}>
                  <td className="sticky start-0 max-w-32 bg-canvas py-2.5 pe-3 sm:max-w-44">{unitName(apt)}</td>

                  {yearMonthKeys.map((mk) => {
                    const cell = getMonthBalance(apt, payments, mk);
                    const cellPayment = isMonthSettled(cell) ? cell.payments.at(-1) : undefined;
                    const isPartial = !cellPayment && cell.payments.length > 0;
                    const cellTitle = isPartial
                      ? `${formatMonthLabel(mk, locale)} — ${t.payments.leftToPay.replace("{amount}", formatMAD(cell.remaining, locale))}`
                      : formatMonthLabel(mk, locale);
                    const isBeforeStart = mk < activeBuilding.startMonth;
                    return (
                      <td key={mk} className="px-0.5 py-2 text-center">
                        {cellPayment ? (
                          <button
                            type="button"
                            onClick={() => router.push(`/receipt/${cellPayment.id}`)}
                            title={`${formatMonthLabel(mk, locale)} — ${cellPayment.receiptNumber}`}
                            aria-label={`${apt.unitLabel} — ${cellTitle} — ${t.payments.statusPaid}`}
                            className="mx-auto grid size-9 cursor-pointer place-items-center rounded-lg bg-good-soft text-good hover:opacity-75"
                          >
                            <Check className="size-4" strokeWidth={2.4} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPaying({ apt, monthKey: mk })}
                            title={cellTitle}
                            aria-label={`${apt.unitLabel} — ${cellTitle}`}
                            className={`mx-auto grid size-9 cursor-pointer place-items-center rounded-lg ${
                              isPartial
                                ? "bg-warn-soft font-medium text-warn hover:opacity-75"
                                : isBeforeStart
                                  ? "text-line-strong hover:bg-subtle"
                                  : "bg-subtle text-muted hover:text-ink"
                            }`}
                          >
                            {isPartial ? "½" : isBeforeStart ? "·" : "—"}
                          </button>
                        )}
                      </td>
                    );
                  })}

                  <td className="py-2.5 ps-3 text-end font-medium whitespace-nowrap tabular-nums">
                    {arrears.totalOwed > 0 ? (
                      <span className="text-bad">{formatMAD(arrears.totalOwed, locale)}</span>
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div key="monthly" className="ss-animate-tab">
          {/* On a phone each row becomes two lines, so nothing runs off the side */}
          <table className="block w-full border-collapse text-sm md:table">
            <thead className="table-head hidden md:table-header-group">
              <tr>
                <th className="py-3 pe-3 text-start">{t.report.residentCol}</th>
                <th className="px-3 py-3 text-end">{t.payments.colFee}</th>
                <th className="px-3 py-3 text-start md:ps-10">{t.payments.colStatus}</th>
                <th className="py-3 ps-3 text-end">{t.payments.colActions}</th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-line border-t border-line md:table-row-group md:border-t-0">
              {rows.map(({ apt, balance, arrears, isPaid }) => {
                const receipts = balance.payments;
                const isPartial = receipts.length > 0 && !isPaid;
                // The usual month has one receipt: it gets buttons. Several are listed one by one.
                const listReceipts = isPartial || receipts.length > 1;
                const payment = isPaid ? receipts[receipts.length - 1] : null;
                const waUrl = payment
                  ? receiptWaUrl(apt, payment)
                  : buildWhatsAppUrl(
                      apt.phone,
                      buildReminderMessage({
                        lang: whatsappLang,
                        buildingName: activeBuilding.name,
                        unitLabel: apt.unitLabel,
                        residentName: apt.residentName,
                        unpaidMonths: arrears.unpaidMonths,
                        partialMonths: arrears.partialMonths,
                        totalOwed: arrears.totalOwed,
                        rib: activeBuilding.rib,
                        portalUrl,
                        billingCycle: apt.billingCycle,
                        monthlyFee: apt.monthlyFee,
                      })
                    );
                const cycle = normalizeBillingCycle(apt.billingCycle);
                const cycleMonths = getBillingCycleMonths(cycle);
                const upToDate = !isPaid && !isPartial && arrears.unpaidMonths.length === 0;

                return (
                  <tr
                    key={apt.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3.5 md:table-row md:py-0"
                  >
                    <td className="min-w-0 md:max-w-56 md:py-3 md:pe-3">
                      {unitName(apt)}
                      <div dir="ltr" className="hidden text-xs text-muted tabular-nums md:block rtl:text-end">
                        {apt.phone || t.payments.noPhone}
                      </div>
                    </td>

                    <td className="text-end whitespace-nowrap text-ink tabular-nums md:px-3 md:py-3">
                      {formatMAD(balance.due, locale)}
                      {cycle !== "monthly" && (
                        <div className="text-xs text-muted">
                          {t.payments.cycleShort[cycle]} · {formatMAD(apt.monthlyFee * cycleMonths, locale)}
                        </div>
                      )}
                    </td>

                    <td className={`min-w-0 md:px-3 md:py-3 md:ps-10 ${listReceipts ? "max-md:col-span-2" : ""}`}>
                      <div
                        className={`flex flex-wrap items-center gap-x-2 font-medium ${
                          isPaid || upToDate ? "text-good" : isPartial ? "text-warn" : "text-bad"
                        }`}
                      >
                        <span className="size-1.5 shrink-0 rounded-full bg-current" />
                        {isPaid
                          ? t.payments.statusPaid
                          : isPartial
                            ? `${t.payments.statusPartial} · ${t.payments.leftToPay.replace("{amount}", formatMAD(balance.remaining, locale))}`
                            : upToDate
                              ? t.payments.upToDate
                              : t.payments.statusLate}
                        {payment && !listReceipts && (
                          <span className="font-normal text-muted tabular-nums">{payment.receiptNumber}</span>
                        )}
                      </div>

                      {arrears.unpaidMonths.length > 0 && (
                        <div className="mt-0.5 text-muted tabular-nums">
                          {arrears.unpaidMonths.length}{" "}
                          {arrears.unpaidMonths.length === 1 ? t.payments.monthLateSingular : t.payments.monthsLate} ·{" "}
                          <span className="whitespace-nowrap">{formatMAD(arrears.totalOwed, locale)}</span>
                        </div>
                      )}

                      {listReceipts &&
                        receipts.map((r) => (
                          <div key={r.id} className="mt-1 flex items-center text-muted">
                            <Link
                              href={`/receipt/${r.id}`}
                              title={t.payments.viewReceipt}
                              className="me-1 whitespace-nowrap tabular-nums underline-offset-4 hover:text-ink hover:underline"
                            >
                              {r.receiptNumber} · {formatMAD(r.amount, locale)}
                            </Link>
                            <a
                              href={receiptWaUrl(apt, r)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={t.payments.sendReceiptWa}
                              aria-label={`${t.payments.sendReceiptWa} ${r.receiptNumber}`}
                              className="btn btn-sm btn-icon btn-ghost"
                            >
                              <MessageCircle />
                            </a>
                            <button
                              type="button"
                              onClick={() => undoPayment(r)}
                              title={t.payments.cancelPayment}
                              aria-label={`${t.payments.cancelPayment} ${r.receiptNumber}`}
                              className="btn btn-sm btn-icon btn-danger"
                            >
                              <RotateCcw />
                            </button>
                          </div>
                        ))}
                    </td>

                    <td className={`text-end whitespace-nowrap md:py-3 md:ps-3 ${listReceipts ? "max-md:col-span-2" : ""}`}>
                      <div className="inline-flex items-center justify-end gap-1">
                        {payment ? (
                          <>
                            <Link
                              href={`/receipt/${payment.id}`}
                              title={t.payments.viewReceipt}
                              className="btn btn-sm btn-ghost"
                            >
                              <FileText />
                              <span className="max-sm:sr-only">{t.payments.viewReceipt}</span>
                            </Link>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={t.payments.sendReceiptWa}
                              aria-label={t.payments.sendReceiptWa}
                              className="btn btn-sm btn-icon btn-ghost"
                            >
                              <MessageCircle />
                            </a>
                            {!listReceipts && (
                              <button
                                type="button"
                                onClick={() => undoPayment(payment)}
                                title={t.payments.cancelPayment}
                                aria-label={t.payments.cancelPayment}
                                className="btn btn-sm btn-icon btn-danger"
                              >
                                <RotateCcw />
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {arrears.unpaidMonths.length > 0 && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={t.payments.remindWa}
                                aria-label={t.payments.remindWa}
                                className="btn btn-sm btn-ghost max-xl:w-9 max-xl:px-0"
                              >
                                <MessageCircle />
                                <span className="hidden xl:inline">{t.payments.remindWa}</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => setPaying({ apt, monthKey: selectedMonthKey })}
                              className="btn btn-sm btn-primary"
                            >
                              {isPartial ? t.payments.payRest : t.payments.markPaid}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-muted">
        <label className="flex items-center gap-2">
          {t.payments.waTemplateLang}
          <select
            value={whatsappLang}
            onChange={(e) => setWhatsappLang(e.target.value as WhatsAppLang)}
            className="field !h-9 !w-auto"
          >
            <option value="darija">{t.payments.waDarija}</option>
            <option value="fr">{t.payments.waFrench}</option>
            <option value="ar">{t.payments.waArabic}</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => exportPaymentsCsv(activeBuilding, buildingApartments, buildingPayments, locale)}
          className="btn btn-sm btn-ghost"
        >
          <Download />
          {t.payments.exportCsv}
        </button>
      </div>

      {paying && <PaymentModal apt={paying.apt} monthKey={paying.monthKey} onClose={closeModal} />}
    </div>
  );
}
