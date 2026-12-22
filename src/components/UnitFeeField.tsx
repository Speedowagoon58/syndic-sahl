"use client";

import React, { useState } from "react";
import { useApp } from "@/context/AppContext";
import {
  defaultFeeStart,
  formatMAD,
  formatMonthLabel,
  getCurrentMonthKey,
  listMonthKeysBetween,
  readFee,
  shiftMonthKey,
} from "@/lib/calculations";
import type { Apartment } from "@/lib/types";

/** The fee box of a unit's row. A new fee asks which month it starts from, so past months keep the old one. */
export function UnitFeeField({ apt }: { apt: Apartment }) {
  const { t, locale, activeBuilding, buildingPayments, updateApartment } = useApp();
  const [draft, setDraft] = useState<string | null>(null);
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);

  const startMonth = activeBuilding.startMonth;
  const lastPaidMonth = buildingPayments.reduce(
    (last, p) => (p.apartmentId === apt.id && p.monthKey > last ? p.monthKey : last),
    ""
  );
  const defaultMonth = defaultFeeStart(lastPaidMonth, getCurrentMonthKey());
  // In a building that has just started there is no past month to protect.
  const asksMonth = defaultMonth > startMonth;
  const from = chosenMonth ?? (asksMonth ? defaultMonth : startMonth);
  const newFee = draft === null ? apt.monthlyFee : readFee(draft, apt.monthlyFee);
  const changed = newFee !== apt.monthlyFee;

  const oldest = shiftMonthKey(defaultMonth, -100);
  const months = asksMonth
    ? listMonthKeysBetween(startMonth > oldest ? startMonth : oldest, shiftMonthKey(defaultMonth, 11))
    : [];

  const reset = () => {
    setDraft(null);
    setChosenMonth(null);
  };
  const apply = () => {
    if (changed) updateApartment(apt.id, { monthlyFee: newFee }, from);
    reset();
  };

  return (
    <>
      <div className="sm:col-span-2">
        <input
          type="number"
          min={0}
          aria-label={`${t.settings.customFee} — ${apt.unitLabel}`}
          value={draft ?? apt.monthlyFee}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (!changed || !asksMonth) apply();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") apply();
            if (e.key === "Escape") reset();
          }}
          className="w-full rounded-md border border-zinc-200/80 bg-white px-2.5 py-1 tabular-nums text-xs font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-400"
        />
      </div>
      {changed && asksMonth && (
        <div className="order-last flex flex-wrap items-center gap-2 rounded-md border border-zinc-200/80 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 sm:col-span-12">
          <label className="flex flex-wrap items-center gap-2">
            <span className="font-medium">
              {t.settings.feeFrom.replace("{fee}", formatMAD(newFee, locale))}
            </span>
            <select
              value={from}
              onChange={(e) => setChosenMonth(e.target.value)}
              className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m, locale)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={apply}
            className="rounded-md bg-zinc-900 px-3 py-1 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {t.settings.feeApply}
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-md px-2 py-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            {t.payments.cancel}
          </button>
          <span className="w-full text-[11px] text-zinc-500 dark:text-zinc-400">
            {t.settings.feeFromHint}
          </span>
        </div>
      )}
    </>
  );
}
