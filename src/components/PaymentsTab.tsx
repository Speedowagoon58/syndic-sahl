"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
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

  return (
    <div className="space-y-6">
      {/* Page Title, View Switcher & Month Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-100">
            {t.payments.title}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <bdi className="font-medium">{activeBuilding.name}</bdi>
            <span>•</span>
            <span className="tabular-nums">
              {summary.totalActiveUnits} {t.header.lotActivePlural}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              exportPaymentsCsv(
                activeBuilding,
                buildingApartments,
                buildingPayments,
                locale
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5 text-zinc-400" />
            <span className="hidden sm:inline">{t.payments.exportCsv}</span>
          </button>

          {/* Monthly vs 12-Month Matrix View Switcher */}
          <div className="inline-flex rounded-lg border border-zinc-200/90 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setViewMode("monthly")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === "monthly"
                  ? "bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>{t.payments.viewMonthly}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === "matrix"
                  ? "bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{t.payments.viewMatrix}</span>
            </button>
          </div>

          {/* Month / Year Navigator */}
          <div className="inline-flex items-center rounded-lg border border-zinc-200/90 bg-white p-0.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() =>
                setSelectedMonthKey(
                  shiftMonthKey(selectedMonthKey, viewMode === "matrix" ? -12 : -1)
                )
              }
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition-colors"
              aria-label="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-28 px-3 text-center text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {viewMode === "matrix"
                ? selectedYear
                : formatMonthLabel(selectedMonthKey, locale)}
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedMonthKey(
                  shiftMonthKey(selectedMonthKey, viewMode === "matrix" ? 12 : 1)
                )
              }
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition-colors"
              aria-label="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Unified Financial Metrics Ledger Strip */}
      <div className="ss-animate-fade-up grid grid-cols-1 divide-y divide-zinc-200/80 overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-2xs dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#111113] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-5">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-400 dark:text-zinc-500">
            {t.kpi.treasuryBalance}
          </span>
          <p className="mt-2 tabular-nums text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-100">
            {formatMAD(summary.currentBalance, locale)}
          </p>
          <p className="mt-1.5 tabular-nums text-xs text-zinc-400 dark:text-zinc-500">
            {t.kpi.openingShort} : {formatMAD(summary.openingBalance, locale)}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-400 dark:text-zinc-500">
              {t.kpi.collectedMonth}
            </span>
            <span className="tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {collectionPct}%
            </span>
          </div>
          <p className="mt-2 tabular-nums text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-100">
            {formatMAD(summary.monthCollected, locale)}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${collectionPct}%` }}
              />
            </div>
            <span className="tabular-nums text-[11px] text-zinc-500 dark:text-zinc-400">
              {summary.paidCount}/{summary.totalActiveUnits}
            </span>
          </div>
        </div>

        <div className="p-5">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-400 dark:text-zinc-500">
            {t.kpi.expensesMonth}
          </span>
          <p className="mt-2 tabular-nums text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-100">
            {formatMAD(summary.monthExpensesTotal, locale)}
          </p>
          <p className="mt-1.5 tabular-nums text-xs text-zinc-400 dark:text-zinc-500">
            {t.expenses.totalAllTime} :{" "}
            {formatMAD(summary.totalExpensesAllTime, locale)}
          </p>
        </div>

        <div className="p-5">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-400 dark:text-zinc-500">
            {t.kpi.cumulativeArrears}
          </span>
          <p
            className={`mt-2 tabular-nums text-2xl font-semibold tracking-tight ${
              summary.totalArrears > 0
                ? "text-red-600 dark:text-red-400"
                : "text-zinc-950 dark:text-zinc-100"
            }`}
          >
            {formatMAD(summary.totalArrears, locale)}
          </p>
          <p className="mt-1.5 text-xs text-zinc-400 dark:text-zinc-500">
            {t.kpi.arrearsHint}
          </p>
        </div>
      </div>

      {/* Main Ledger Container */}
      <div className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-2xs dark:border-zinc-800 dark:bg-[#111113]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 bg-zinc-50/50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/50">
          {viewMode === "monthly" ? (
            <div className="inline-flex items-center rounded-lg border border-zinc-200/80 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
              {(
                [
                  {
                    id: "all",
                    label: t.payments.filterAll,
                    count: activeApartments.length,
                  },
                  {
                    id: "paid",
                    label: t.payments.filterPaid,
                    count: summary.paidCount,
                  },
                  {
                    id: "unpaid",
                    label: t.payments.filterUnpaid,
                    count: unpaidCount,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    filter === f.id
                      ? "bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
                  }`}
                >
                  <span>{f.label}</span>
                  <span
                    className={`tabular-nums rounded-xs px-1 text-[10px] ${
                      filter === f.id
                        ? "bg-zinc-100 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-200"
                        : "text-zinc-400 dark:text-zinc-500"
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t.payments.matrixHint}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-52 sm:w-64">
              <Search className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.payments.searchPlaceholder}
                className="w-full rounded-lg border border-zinc-200/90 bg-white ps-8 pe-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-400"
              />
            </div>

            <div className="inline-flex items-center rounded-lg border border-zinc-200/80 bg-white p-0.5 dark:border-zinc-700 dark:bg-zinc-950">
              <span className="px-2 text-[11px] font-medium text-zinc-400 hidden sm:inline">
                WA:
              </span>
              {(
                [
                  { id: "darija", label: t.payments.waDarija },
                  { id: "fr", label: "FR" },
                  { id: "ar", label: "ع" },
                ] as { id: WhatsAppLang; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWhatsappLang(opt.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    whatsappLang === opt.id
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Content: Monthly Table OR Annual 12-Month Matrix */}
        {rows.length === 0 ? (
          <div className="p-12 text-center text-xs text-zinc-400">
            {t.payments.noResults}
          </div>
        ) : viewMode === "matrix" ? (
          <div key="matrix" className="ss-animate-tab overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-zinc-200/80 bg-zinc-50/40 text-[11px] font-medium uppercase tracking-[0.04em] text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-500">
                  <th className="py-2.5 ps-4 pe-3 text-start sticky start-0 bg-zinc-50 dark:bg-zinc-900">
                    {t.report.unitCol}
                  </th>
                  {t.monthsShort.map((label, idx) => (
                    <th key={label} className="px-1.5 py-2.5 text-center">
                      <span
                        className={
                          yearMonthKeys[idx] === selectedMonthKey
                            ? "text-zinc-950 font-bold underline dark:text-zinc-100"
                            : ""
                        }
                      >
                        {label}
                      </span>
                    </th>
                  ))}
                  <th className="py-2.5 ps-3 pe-4 text-end">
                    {t.report.amountOwedCol}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800/80">
                {rows.map(({ apt, payments, arrears }) => (
                  <tr
                    key={apt.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50"
                  >
                    <td className="py-2.5 ps-4 pe-3 whitespace-nowrap sticky start-0 bg-white dark:bg-[#111113]">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {apt.unitLabel}
                      </div>
                      <div className="max-w-32 truncate text-[11px] text-zinc-400">
                        {apt.residentName || "—"}
                      </div>
                    </td>

                    {yearMonthKeys.map((mk) => {
                      const cell = getMonthBalance(apt, payments, mk);
                      const cellPayment = isMonthSettled(cell) ? cell.payments.at(-1) : undefined;
                      const isPartial = !cellPayment && cell.payments.length > 0;
                      const cellTitle = isPartial
                        ? `${formatMonthLabel(mk, locale)} — ${t.payments.leftToPay.replace("{amount}", formatMAD(cell.remaining, locale))}`
                        : formatMonthLabel(mk, locale);
                      const isBeforeStart = mk < activeBuilding.startMonth;
                      return (
                        <td key={mk} className="px-1 py-2 text-center">
                          {cellPayment ? (
                            <button
                              type="button"
                              onClick={() =>
                                router.push(`/receipt/${cellPayment.id}`)
                              }
                              title={`${formatMonthLabel(mk, locale)} — ${cellPayment.receiptNumber}`}
                              className="mx-auto flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-400"
                            >
                              <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPaying({ apt, monthKey: mk })}
                              title={cellTitle}
                              aria-label={`${apt.unitLabel} — ${cellTitle}`}
                              className={`mx-auto flex h-7 w-7 items-center justify-center rounded-md border text-[11px] transition-colors ${
                                isPartial
                                  ? "border-amber-300 bg-amber-100/70 text-amber-700 hover:border-amber-600 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-400"
                                  : isBeforeStart
                                  ? "border-transparent text-zinc-300 hover:border-zinc-300 dark:text-zinc-700"
                                  : "border-zinc-200/80 bg-zinc-50 text-zinc-400 hover:border-zinc-900 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500 dark:hover:border-zinc-400 dark:hover:text-zinc-100"
                              }`}
                            >
                              {isPartial ? "½" : "—"}
                            </button>
                          )}
                        </td>
                      );
                    })}

                    <td className="py-2.5 ps-3 pe-4 text-end tabular-nums whitespace-nowrap font-semibold">
                      {arrears.totalOwed > 0 ? (
                        <span className="text-red-600 dark:text-red-400">
                          {formatMAD(arrears.totalOwed, locale)}
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          0
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div key="monthly" className="ss-animate-tab overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-zinc-200/80 bg-zinc-50/40 text-[11px] font-medium uppercase tracking-[0.05em] text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-500">
                  <th className="py-2.5 ps-4 pe-3 text-start">
                    {t.report.unitCol}
                  </th>
                  <th className="px-3 py-2.5 text-start">
                    {t.report.residentCol}
                  </th>
                  <th className="px-3 py-2.5 text-end">{t.payments.colFee}</th>
                  <th className="px-3 py-2.5 text-start">{t.payments.colStatus}</th>
                  <th className="py-2.5 ps-3 pe-4 text-end">{t.payments.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800/80">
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

                  return (
                    <tr
                      key={apt.id}
                      className="group transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50"
                    >
                      <td className="py-3 ps-4 pe-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                          {apt.unitLabel}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                          {apt.residentName || "—"}
                        </div>
                        <div
                          dir="ltr"
                          className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500"
                        >
                          {apt.phone || t.payments.noPhone}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-end tabular-nums whitespace-nowrap font-medium text-zinc-700 dark:text-zinc-300">
                        <div>{formatMAD(balance.due, locale)}</div>
                        {cycle !== "monthly" && (
                          <div className="mt-0.5 inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            <span>{t.payments.cycleShort[cycle]}</span>
                            <span>•</span>
                            <span>{formatMAD(apt.monthlyFee * cycleMonths, locale)}</span>
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          {isPaid ? (
                            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                              <span>{t.payments.statusPaid}</span>
                              {payment && !listReceipts && (
                                <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                                  • {payment.receiptNumber}
                                </span>
                              )}
                            </div>
                          ) : isPartial ? (
                            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                              <span>
                                {t.payments.statusPartial} •{" "}
                                {t.payments.leftToPay.replace("{amount}", formatMAD(balance.remaining, locale))}
                              </span>
                            </div>
                          ) : arrears.unpaidMonths.length === 0 ? (
                            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              {t.payments.upToDate}
                            </span>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                              <span>{t.payments.statusLate}</span>
                            </div>
                          )}

                          {arrears.unpaidMonths.length > 0 && (
                            <span className="tabular-nums text-[11px] text-zinc-500 dark:text-zinc-400">
                              {arrears.unpaidMonths.length}{" "}
                              {arrears.unpaidMonths.length === 1
                                ? t.payments.monthLateSingular
                                : t.payments.monthsLate}{" "}
                              ({formatMAD(arrears.totalOwed, locale)})
                            </span>
                          )}

                          {listReceipts &&
                            receipts.map((r) => (
                              <div key={r.id} className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <Link
                                  href={`/receipt/${r.id}`}
                                  title={t.payments.viewReceipt}
                                  className="underline-offset-2 hover:text-zinc-950 hover:underline dark:hover:text-zinc-100"
                                >
                                  <span className="font-mono">{r.receiptNumber}</span>
                                  <span className="tabular-nums"> • {formatMAD(r.amount, locale)}</span>
                                </Link>
                                <a
                                  href={receiptWaUrl(apt, r)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={t.payments.sendReceiptWa}
                                  aria-label={`${t.payments.sendReceiptWa} ${r.receiptNumber}`}
                                  className="rounded-md p-1 text-emerald-600 hover:bg-zinc-100 dark:text-emerald-400 dark:hover:bg-zinc-800"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => undoPayment(r)}
                                  title={t.payments.cancelPayment}
                                  aria-label={`${t.payments.cancelPayment} ${r.receiptNumber}`}
                                  className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                        </div>
                      </td>

                      <td className="py-3 ps-3 pe-4 text-end whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {payment ? (
                            <>
                              <Link
                                href={`/receipt/${payment.id}`}
                                title={t.payments.viewReceipt}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                              >
                                <FileText className="h-3.5 w-3.5 text-zinc-400" />
                                <span>{t.payments.viewReceipt}</span>
                              </Link>
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={t.payments.sendReceiptWa}
                                aria-label={t.payments.sendReceiptWa}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-400"
                              >
                                <MessageCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span className="hidden xl:inline">
                                  {t.payments.sendReceiptWa}
                                </span>
                              </a>
                              {!listReceipts && <button
                                type="button"
                                onClick={() => undoPayment(payment)}
                                title={t.payments.cancelPayment}
                                aria-label={t.payments.cancelPayment}
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setPaying({ apt, monthKey: selectedMonthKey })}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white shadow-2xs hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors"
                              >
                                <span>{isPartial ? t.payments.payRest : t.payments.markPaid}</span>
                              </button>
                              {arrears.unpaidMonths.length > 0 && <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={t.payments.remindWa}
                                aria-label={t.payments.remindWa}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                              >
                                <MessageCircle className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                                <span className="hidden xl:inline">
                                  {t.payments.remindWa}
                                </span>
                              </a>}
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
      </div>

      {paying && <PaymentModal apt={paying.apt} monthKey={paying.monthKey} onClose={closeModal} />}
    </div>
  );
}
