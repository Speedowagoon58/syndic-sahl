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
          className="field tabular-nums"
        />
      </div>
      {changed && asksMonth && (
        <div className="order-last flex flex-wrap items-center gap-2 col-span-2 rounded-xl bg-subtle px-3 py-2 text-sm text-body sm:col-span-12">
          <label className="flex flex-wrap items-center gap-2">
            <span className="font-medium">
              {t.settings.feeFrom.replace("{fee}", formatMAD(newFee, locale))}
            </span>
            <select
              value={from}
              onChange={(e) => setChosenMonth(e.target.value)}
              className="field !w-auto"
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
            className="btn btn-sm btn-primary"
          >
            {t.settings.feeApply}
          </button>
          <button
            type="button"
            onClick={reset}
            className="btn btn-sm btn-ghost"
          >
            {t.payments.cancel}
          </button>
          <span className="w-full text-xs text-muted">
            {t.settings.feeFromHint}
          </span>
        </div>
      )}
    </>
  );
}
