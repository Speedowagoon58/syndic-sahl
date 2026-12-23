"use client";

import React, { useMemo, useState } from "react";
import { Download, MessageCircle, Printer } from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  computeAllTimeCategoryTotals,
  computeApartmentArrears,
  computeBuildingSummary,
  formatDateShort,
  formatMAD,
  formatMonthLabel,
  formatOwedMonth,
} from "@/lib/calculations";
import { exportArrearsCsv, exportPaymentsCsv } from "@/lib/export-csv";
import { buildReportSummaryMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import type { ExpenseCategory } from "@/lib/types";

const CATEGORIES: ExpenseCategory[] = [
  "gardiennage",
  "eau_electricite",
  "ascenseur",
  "nettoyage",
  "reparation",
  "autre",
];

// Official 7-class copropriété chart of accounts codes (Décret n° 2.23.700)
const DECRET_ACCOUNT_CODES: Record<ExpenseCategory, string> = {
  gardiennage: "6171",
  eau_electricite: "6125",
  ascenseur: "6133",
  nettoyage: "6136",
  reparation: "6131",
  autre: "6180",
};

export function ReportTab() {
  const {
    t,
    locale,
    whatsappLang,
    activeBuilding,
    buildingApartments,
    buildingPayments,
    buildingExpenses,
    selectedMonthKey,
  } = useApp();

  const [mode, setMode] = useState<"decret" | "all" | "month">("decret");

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

  const allTimeCategories = useMemo(
    () => computeAllTimeCategoryTotals(buildingExpenses, activeBuilding.id),
    [buildingExpenses, activeBuilding.id]
  );

  const totalCollected =
    mode === "month" ? summary.monthCollected : summary.totalCollectedAllTime;
  const totalExpenses =
    mode === "month"
      ? summary.monthExpensesTotal
      : summary.totalExpensesAllTime;

  const arrearsRows = useMemo(() => {
    return buildingApartments
      .filter((a) => a.active)
      .map((apt) => {
        const arr = computeApartmentArrears(
          apt,
          buildingPayments,
          selectedMonthKey,
          activeBuilding.startMonth
        );
        return { apt, ...arr };
      })
      .filter((r) => r.unpaidMonths.length > 0);
  }, [
    buildingApartments,
    buildingPayments,
    selectedMonthKey,
    activeBuilding.startMonth,
  ]);

  const periodLabel =
    mode === "month"
      ? formatMonthLabel(selectedMonthKey, locale)
      : `${formatMonthLabel(activeBuilding.startMonth, locale)} → ${formatMonthLabel(
          selectedMonthKey,
          locale
        )}`;

  const expectedAnnualReceipts = summary.monthExpected * 12;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const portalUrl = `${origin}/r/${activeBuilding.shareSlug}`;

  const waSummaryUrl = buildWhatsAppUrl(
    null,
    buildReportSummaryMessage({
      lang: whatsappLang,
      buildingName: activeBuilding.name,
      periodLabel,
      totalCollected,
      totalExpenses,
      closingBalance: summary.currentBalance,
      portalUrl,
    })
  );

  return (
    <div className="space-y-8">
      {/* Top Action Header */}
      <div className="no-print space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="page-title">{t.report.title}</h1>
            <p className="page-hint">{t.report.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={waSummaryUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              <MessageCircle />
              <span>{t.report.shareWaBtn}</span>
            </a>
            <button type="button" onClick={() => window.print()} className="btn btn-primary">
              <Printer />
              <span>{t.report.printBtn}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="seg max-sm:grid max-sm:w-full">
            {(
              [
                ["decret", t.report.modeDecret],
                ["all", t.report.modeAll],
                ["month", t.report.modeMonth],
              ] as const
            ).map(([value, label]) => (
              <button key={value} type="button" onClick={() => setMode(value)} aria-pressed={mode === value}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 max-sm:-ms-3">
            <button
              type="button"
              onClick={() => exportPaymentsCsv(activeBuilding, buildingApartments, buildingPayments, locale)}
              className="btn btn-sm btn-ghost"
            >
              <Download />
              <span>{t.report.exportPaymentsCsv}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportArrearsCsv(activeBuilding, buildingApartments, buildingPayments, selectedMonthKey, locale)
              }
              className="btn btn-sm btn-ghost"
            >
              <Download />
              <span>{t.report.exportArrearsCsv}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Formal Accounting Sheet */}
      <div className="paper print-sheet rounded-2xl border border-line p-4 sm:p-10">
        {/* Document Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <div>
            <p className="stat-label">
              {t.report.buildingLabel}
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
              {activeBuilding.name}
            </h2>
            <p className="text-sm text-muted">{activeBuilding.city}</p>
            {mode === "decret" && (
              <p className="mt-2 max-w-sm text-sm text-muted">{t.report.decretBadge}</p>
            )}
          </div>

          <div className="space-y-0.5 text-sm text-muted sm:text-end">
            <p className="stat-label">
              {mode === "decret" ? t.report.modeDecret : t.report.title}
            </p>
            <p>
              <span className="text-muted">{t.report.periodLabel} :</span>{" "}
              <span className="font-medium text-ink">{periodLabel}</span>
            </p>
            <p>
              <span className="text-muted">{t.report.generatedOn} :</span>{" "}
              <span className="tabular-nums font-medium text-ink">
                {formatDateShort(new Date().toISOString(), locale)}
              </span>
            </p>
          </div>
        </div>

        {/* 4-Column Financial Balance Strip */}
        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
          <div>
            <span className="stat-label">
              {t.report.openingBalance}
            </span>
            <p className="mt-1 text-lg font-semibold text-ink tabular-nums">
              {formatMAD(summary.openingBalance, locale)}
            </p>
          </div>

          <div>
            <span className="stat-label">
              {t.report.totalCollected}
            </span>
            <p className="mt-1 text-lg font-semibold text-ink tabular-nums">
              +{formatMAD(totalCollected, locale)}
            </p>
          </div>

          <div>
            <span className="stat-label">
              {t.report.totalExpenses}
            </span>
            <p className="mt-1 text-lg font-semibold text-ink tabular-nums">
              -{formatMAD(totalExpenses, locale)}
            </p>
          </div>

          <div>
            <span className="stat-label">
              {t.report.closingBalance}
            </span>
            <p className="mt-1 text-lg font-semibold text-ink tabular-nums">
              {formatMAD(summary.currentBalance, locale)}
            </p>
          </div>
        </div>

        {/* Expenses Breakdown Table (with Décret 2.23.700 4-digit codes) */}
        <div className="mt-8">
          <h3 className="section-title mb-3">
            {t.report.expensesBreakdown}
          </h3>
          <div className="border-y border-line">
            <table className="w-full text-start text-sm">
              {mode === "decret" && (
                <thead className="table-head">
                  <tr>
                    <th className="w-14 py-2 pe-2 text-start sm:w-20">
                      {t.report.codeCol}
                    </th>
                    <th className="py-2 pe-3 text-start">{t.report.postCol}</th>
                    <th className="px-3 py-2 text-end">%</th>
                    <th className="py-2 ps-3 pe-0 text-end">{t.report.colAmount}</th>
                  </tr>
                </thead>
              )}
              <tbody className="divide-y divide-line">
                {mode === "decret" && (
                  <tr>
                    <td className="py-2.5 pe-2 tabular-nums text-sm font-medium text-good">
                      7111
                    </td>
                    <td className="py-2.5 pe-3 font-medium text-ink">
                      {t.report.totalCollected}
                    </td>
                    <td className="px-3 py-2.5 text-end tabular-nums text-muted">
                      100%
                    </td>
                    <td className="py-2.5 ps-3 pe-0 text-end whitespace-nowrap tabular-nums font-medium text-good">
                      +{formatMAD(totalCollected, locale)}
                    </td>
                  </tr>
                )}
                {CATEGORIES.map((cat) => {
                  const amount =
                    mode === "month"
                      ? summary.expensesByCategory[cat]
                      : allTimeCategories[cat].total;
                  const pct =
                    totalExpenses > 0
                      ? Math.round((amount / totalExpenses) * 100)
                      : 0;
                  return (
                    <tr key={cat}>
                      {mode === "decret" && (
                        <td className="py-2.5 pe-2 tabular-nums text-sm text-muted">
                          {DECRET_ACCOUNT_CODES[cat]}
                        </td>
                      )}
                      <td className={`py-2.5 pe-3 font-medium text-ink ${mode === "decret" ? "" : "w-1/3"}`}>
                        {t.expenses.categories[cat]}
                      </td>
                      {mode !== "decret" && (
                        <td className="px-3 py-2.5 w-1/3">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                            <div
                              className="h-full rounded-full bg-ink"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-end tabular-nums text-muted">
                        {pct}%
                      </td>
                      <td className="py-2.5 ps-3 pe-0 text-end whitespace-nowrap tabular-nums font-semibold text-ink">
                        {formatMAD(amount, locale)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Arrears Table (Annexe des créances copropriétaires) */}
        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="section-title">
              {t.report.unpaidSummaryTitle}
            </h3>
            <span className="tabular-nums text-sm font-semibold text-bad">
              {formatMAD(summary.totalArrears, locale)}
            </span>
          </div>

          {arrearsRows.length === 0 ? (
            <div className="notice">
              {t.report.allPaidMessage}
            </div>
          ) : (
            <div className="overflow-x-auto border-y border-line">
              <table className="w-full text-start text-sm">
                <thead className="table-head">
                  <tr>
                    <th className="py-2.5 pe-3 text-start">
                      {t.report.unitCol}
                    </th>
                    <th className="py-2.5 pe-3 text-start">
                      {t.report.residentCol}
                    </th>
                    <th className="py-2.5 pe-3 text-start">
                      {t.report.lateMonthsCol}
                    </th>
                    <th className="py-2.5 ps-3 text-end">
                      {t.report.amountOwedCol}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {arrearsRows.map(({ apt, unpaidMonths, partialMonths, totalOwed }) => (
                    <tr key={apt.id}>
                      <td className="py-2.5 pe-3 font-semibold text-ink">
                        {apt.unitLabel}
                      </td>
                      <td className="py-2.5 pe-3 text-body">
                        {apt.residentName || "—"}
                      </td>
                      <td className="py-2.5 pe-3 text-muted">
                        {unpaidMonths
                          .map((m) => formatOwedMonth(m, partialMonths, locale))
                          .join(", ")}
                      </td>
                      <td className="py-2.5 ps-3 text-end whitespace-nowrap tabular-nums font-semibold text-bad">
                        {formatMAD(totalOwed, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Budget Prévisionnel N+1 (Mandatory under Loi 18-00 & Décret 2.23.700) */}
        {mode === "decret" && (
          <div className="mt-8">
            <h3 className="section-title mb-3">
              {t.report.budgetNextYearTitle}
            </h3>
            <div className="grid grid-cols-2 gap-6 border-y border-line">
              <div className="py-4">
                <span className="text-sm text-muted">
                  {t.report.expectedAnnualReceipts}
                </span>
                <p className="mt-1 tabular-nums text-base font-semibold text-ink">
                  {formatMAD(expectedAnnualReceipts, locale)}
                </p>
              </div>
              <div className="py-4">
                <span className="text-sm text-muted">
                  {t.report.estimatedAnnualCharges}
                </span>
                <p className="mt-1 tabular-nums text-base font-semibold text-ink">
                  {formatMAD(
                    Math.round(expectedAnnualReceipts * 0.9),
                    locale
                  )}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Signatures block for AG */}
        <div className="mt-10 grid grid-cols-2 gap-6 text-sm">
          <div className="h-24 border-b border-line-strong">
            <p className="font-medium text-body">
              {t.report.syndicSignature}
            </p>
          </div>
          <div className="h-24 border-b border-line-strong">
            <p className="font-medium text-body">
              {t.report.councilSignature}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
