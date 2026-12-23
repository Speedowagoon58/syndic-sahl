"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  computeApartmentArrears,
  formatMAD,
  formatMonthLabel,
  getBillingCycleMonths,
  getMonthBalance,
  isMonthSettled,
  listOpenMonths,
  roundMoney,
  spreadPayment,
} from "@/lib/calculations";
import type { Apartment, PaymentMethod } from "@/lib/types";

const METHODS: PaymentMethod[] = ["cash", "virement", "cheque"];

/** Records what a resident handed over, spread over one or more months, oldest first. */
export function PaymentModal({
  apt,
  monthKey,
  onClose,
}: {
  apt: Apartment;
  monthKey: string;
  onClose: () => void;
}) {
  const { t, locale, activeBuilding, buildingPayments, selectedMonthKey, recordPayments } = useApp();
  const [period, setPeriod] = useState<number | "arrears">(getBillingCycleMonths(apt.billingCycle));
  // null until someone types: the box then follows what the chosen months owe.
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const { unpaidMonths } = computeApartmentArrears(
    apt,
    buildingPayments,
    selectedMonthKey,
    activeBuilding.startMonth
  );
  const target = getMonthBalance(apt, buildingPayments, monthKey);
  const months =
    period === "arrears"
      ? unpaidMonths.map((m) => getMonthBalance(apt, buildingPayments, m))
      : period === 1
        ? [target]
        : listOpenMonths(apt, buildingPayments, monthKey, period);

  const due = roundMoney(months.reduce((sum, m) => sum + m.remaining, 0));
  const amount = typedAmount === null ? due : Number(typedAmount);
  const left = roundMoney(due - amount);
  // The first receipt of a month may hold any amount; otherwise only what is owed can be recorded.
  const anyAmount = months.length === 1 && months[0].payments.length === 0;
  const parts = anyAmount
    ? [{ monthKey: months[0].monthKey, amount: roundMoney(amount) }]
    : spreadPayment(amount, months).parts;
  // Someone else may settle the month while this box is open.
  const canSave = amount > 0 && (left >= 0 || anyAmount) && !isMonthSettled(target);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !canSave) return;
    setSubmitting(true);
    const period =
      parts.length > 1
        ? `${parts.length} ${t.payments.monthsLabel} : ${formatMonthLabel(parts[0].monthKey, locale)} → ${formatMonthLabel(
            parts[parts.length - 1].monthKey,
            locale
          )} — ${formatMAD(amount, locale)}`
        : "";
    const saved = await recordPayments({
      apartmentId: apt.id,
      parts,
      method,
      note: note.trim() || period,
    });
    setSubmitting(false);
    if (saved) onClose();
  };

  const labelClass = "field-label";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      className="ss-animate-backdrop dialog-back"
      onClick={onClose}
    >
      <div
        className="dialog ss-animate-modal max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <div>
            <h3 id="payment-modal-title" className="section-title">
              {t.payments.modalTitle}
            </h3>
            <p className="mt-0.5 text-sm text-muted">
              {apt.unitLabel} — {apt.residentName || "—"} ({formatMonthLabel(monthKey, locale)})
            </p>
          </div>
          <button
            type="button"
            aria-label={t.payments.cancel}
            onClick={onClose}
            className="btn btn-icon btn-ghost -me-2"
          >
            <X />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {target.payments.length > 0 && (
            <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
              {t.payments.alreadyPaidHint
                .replace("{paid}", formatMAD(target.paid, locale))
                .replace("{due}", formatMAD(target.due, locale))}
            </p>
          )}

          <div>
            <span className={labelClass}>{t.payments.monthsCountLabel}</span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { count: 1, label: `1 ${t.payments.monthsLabel}` },
                { count: 3, label: t.payments.presetTrimestriel },
                { count: 6, label: t.payments.presetSemestriel },
                { count: 12, label: t.payments.presetAnnuel },
              ].map((preset) => (
                <button
                  key={preset.count}
                  type="button"
                  aria-pressed={period === preset.count}
                  onClick={() => setPeriod(preset.count)}
                  className="choice"
                >
                  {preset.label}
                </button>
              ))}
              {unpaidMonths.length > 1 && (
                <button
                  type="button"
                  aria-pressed={period === "arrears"}
                  onClick={() => setPeriod("arrears")}
                  className="choice"
                >
                  {t.payments.payAllArrears} ({unpaidMonths.length})
                </button>
              )}
            </div>
          </div>

          <div className="notice">
            <div className="flex items-center justify-between">
              <span className="font-medium text-muted">
                {t.payments.totalLabel} ({months.length} {t.payments.monthsLabel})
              </span>
              <span className="tabular-nums text-sm font-semibold text-ink">
                {formatMAD(due, locale)}
              </span>
            </div>
            {months.length > 1 && (
              <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto border-t border-line pt-2 text-xs text-muted">
                {months.map((m) => {
                  const part = parts.find((p) => p.monthKey === m.monthKey)?.amount ?? 0;
                  const stillDue = roundMoney(m.remaining - part);
                  return (
                    <li key={m.monthKey} className="flex justify-between gap-3">
                      <span>{formatMonthLabel(m.monthKey, locale)}</span>
                      <span className="tabular-nums">
                        {part > 0 ? formatMAD(part, locale) : "—"}
                        {stillDue > 0 && (
                          <span className="text-warn">
                            {" "}
                            ({t.payments.leftToPay.replace("{amount}", formatMAD(stillDue, locale))})
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div>
            <label htmlFor="payment-amount" className={labelClass}>
              {t.payments.amountLabel}
            </label>
            <input
              id="payment-amount"
              type="number"
              inputMode="decimal"
              min={0.01}
              step={0.01}
              required
              value={typedAmount ?? (due || "")}
              onChange={(e) => setTypedAmount(e.target.value)}
              className="field tabular-nums"
            />
            {amount > 0 && left !== 0 && (
              <p role="status" className="mt-1.5 text-xs font-medium text-warn">
                {(left > 0 ? t.payments.partialHint : t.payments.excessHint).replace(
                  "{amount}",
                  formatMAD(Math.abs(left), locale)
                )}
              </p>
            )}
          </div>

          <div>
            <span className={labelClass}>{t.payments.methodLabel}</span>
            <div className="grid grid-cols-3 gap-2">
              {METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={method === m}
                  onClick={() => setMethod(m)}
                  className="choice"
                >
                  {t.payments.methods[m]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="payment-note" className={labelClass}>
              {t.payments.noteLabel}
            </label>
            <input
              id="payment-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.payments.notePlaceholder}
              className="field"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
            >
              {t.payments.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || !canSave}
              className="btn btn-primary"
            >
              {t.payments.confirmPayment}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
