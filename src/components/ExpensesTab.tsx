"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  Camera,
  Download,
  Plus,
  Receipt,
  Trash2,
  X,
} from "lucide-react";
import { ReverseShared } from "./ComplexActions";
import { useApp } from "@/context/AppContext";
import {
  computeAllTimeCategoryTotals,
  formatDateShort,
  formatMAD,
  getLocalDateKey,
} from "@/lib/calculations";
import { exportExpensesCsv } from "@/lib/export-csv";
import { readChosenPhoto } from "@/lib/image";
import { Stat, Stats } from "@/components/Stat";
import { ReceiptLightbox } from "@/components/ReceiptLightbox";
import type { ExpenseCategory } from "@/lib/types";

const CATEGORIES: ExpenseCategory[] = [
  "gardiennage",
  "eau_electricite",
  "ascenseur",
  "nettoyage",
  "reparation",
  "autre",
];

export function ExpensesTab() {
  const {
    t,
    locale,
    activeBuilding,
    buildingExpenses,
    selectedMonthKey,
    addExpense,
    showToast,
    deleteExpense,
  } = useApp();

  const [showModal, setShowModal] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>("eau_electricite");
  const [amount, setAmount] = useState<string>("");
  const [expenseDate, setExpenseDate] = useState<string>(() =>
    getLocalDateKey()
  );
  const [description, setDescription] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    url: string;
    caption: string;
  } | null>(null);

  useEffect(() => {
    if (!showModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowModal(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [showModal]);

  const categoryTotals = useMemo(
    () => computeAllTimeCategoryTotals(buildingExpenses, activeBuilding.id),
    [buildingExpenses, activeBuilding.id]
  );

  const totalAllTime = useMemo(
    () => buildingExpenses.reduce((sum, e) => sum + e.amount, 0),
    [buildingExpenses]
  );

  const totalThisMonth = useMemo(
    () =>
      buildingExpenses
        .filter((e) => e.expenseDate.startsWith(selectedMonthKey))
        .reduce((sum, e) => sum + e.amount, 0),
    [buildingExpenses, selectedMonthKey]
  );

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const photo = await readChosenPhoto(e, () => showToast(t.common.photoUnreadable));
    if (photo) setPhotoUrl(photo);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) return;

    const ok = addExpense({
      category,
      amount: numAmount,
      expenseDate,
      description,
      receiptPhotoUrl: photoUrl,
    });
    if (ok) {
      setAmount("");
      setDescription("");
      setPhotoUrl(null);
      setShowModal(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header + Add button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title">
            {t.expenses.title}
          </h1>
          <p className="page-hint">
            {t.expenses.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportExpensesCsv(activeBuilding, buildingExpenses, locale)
            }
            className="btn btn-secondary"
          >
            <Download />
            <span>{t.expenses.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="btn btn-primary"
          >
            <Plus />
            <span>{t.expenses.addExpense}</span>
          </button>
        </div>
      </div>

      <Stats columns="grid-cols-2 sm:grid-cols-3">
        <Stat label={t.expenses.totalThisMonth} value={formatMAD(totalThisMonth, locale)} />
        <Stat label={t.expenses.totalAllTime} value={formatMAD(totalAllTime, locale)} />
        <Stat
          label={t.expenses.receiptsCountLabel}
          value={
            <>
              {buildingExpenses.filter((e) => e.receiptPhotoUrl).length}
              <span className="text-base font-normal text-muted"> / {buildingExpenses.length}</span>
            </>
          }
        />
      </Stats>

      {totalAllTime > 0 && (
        <ul className="grid gap-x-10 gap-y-3 text-sm sm:grid-cols-2">
          {CATEGORIES.map((cat) => ({ cat, total: categoryTotals[cat].total }))
            .filter((c) => c.total > 0)
            .sort((a, b) => b.total - a.total)
            .map(({ cat, total }) => (
              <li key={cat} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3">
                <span className="truncate text-body">{t.expenses.categories[cat]}</span>
                <span className="h-1 overflow-hidden rounded-full bg-subtle">
                  <span
                    className="block h-full rounded-full bg-ink"
                    style={{ width: `${(total / totalAllTime) * 100}%` }}
                  />
                </span>
                <span className="min-w-20 text-end font-medium text-ink tabular-nums">{formatMAD(total, locale)}</span>
              </li>
            ))}
        </ul>
      )}

      {buildingExpenses.length === 0 ? (
        <p className="border-y border-line py-12 text-center text-sm text-muted">{t.expenses.noExpenses}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {buildingExpenses.map((exp) => (
            <li key={exp.id} className="flex items-center gap-3 py-3 text-sm">
              {exp.receiptPhotoUrl ? (
                <button
                  type="button"
                  aria-label={`${t.expenses.viewPhoto} — ${exp.description}`}
                  title={t.expenses.viewPhoto}
                  onClick={() => setLightbox({ url: exp.receiptPhotoUrl!, caption: exp.description })}
                  className="size-11 shrink-0 cursor-pointer overflow-hidden rounded-[10px] bg-subtle hover:opacity-75"
                >
                  <Image
                    src={exp.receiptPhotoUrl}
                    alt=""
                    width={44}
                    height={44}
                    unoptimized
                    className="size-full object-cover"
                  />
                </button>
              ) : (
                <span
                  title={t.expenses.noPhoto}
                  className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-subtle text-muted"
                >
                  <Receipt className="size-4" />
                  <span className="sr-only">{t.expenses.noPhoto}</span>
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words text-ink">{exp.description}</p>
                <p className="text-muted">
                  {t.expenses.categories[exp.category]} ·{" "}
                  <span className="whitespace-nowrap tabular-nums">{formatDateShort(exp.expenseDate, locale)}</span>
                </p>
              </div>
              <span className="font-medium whitespace-nowrap text-ink tabular-nums">
                {formatMAD(exp.amount, locale)}
              </span>
              {exp.id.startsWith("cx-") ? (
                <ReverseShared id={exp.id} />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(t.expenses.confirmDelete)) deleteExpense(exp.id);
                  }}
                  title={t.expenses.deleteExpense}
                  aria-label={`${t.expenses.deleteExpense} — ${exp.description}`}
                  className="btn btn-sm btn-icon btn-danger -me-2"
                >
                  <Trash2 />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Add Expense Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
          className="ss-animate-backdrop dialog-back"
          onClick={() => setShowModal(false)}
        >
          <div
            className="dialog ss-animate-modal max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 pt-5">
              <h3
                id="expense-modal-title"
                className="section-title"
              >
                {t.expenses.addExpense}
              </h3>
              <button
                type="button"
                aria-label={t.payments.cancel}
                onClick={() => setShowModal(false)}
                className="btn btn-icon btn-ghost -me-2"
              >
                <X />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="expe-field-1" className="field-label">
                    {t.expenses.amountLabel} *
                  </label>
                  <input
                    id="expe-field-1"
                    type="number"
                    min={1}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="450"
                    className="field tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="expe-field-2" className="field-label">
                    {t.expenses.dateLabel}
                  </label>
                  <input
                    id="expe-field-2"
                    type="date"
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="field"
                  />
                </div>
              </div>

              <div>
                <label className="field-label">
                  {t.expenses.categoryLabel}
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      aria-pressed={category === cat}
                      className="choice"
                    >
                      {t.expenses.categories[cat]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="field-label">
                  {t.expenses.descLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t.expenses.descPlaceholder}
                  className="field"
                />
              </div>

              <div>
                <label className="field-label">
                  {t.expenses.photoLabel}
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong p-4 text-sm font-medium text-body hover:border-ink">
                  <Camera />
                  <span>{t.expenses.photoHint}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </label>
                {photoUrl && (
                  <div className="notice mt-2 flex items-center justify-between">
                    <span className="font-medium">{t.expenses.photoReady}</span>
                    <button
                      type="button"
                      onClick={() => setPhotoUrl(null)}
                      className="font-medium text-bad hover:underline"
                    >
                      {t.expenses.removePhoto}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn btn-secondary"
                >
                  {t.payments.cancel}
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                >
                  {t.expenses.saveExpense}
                </button>
              </div>
            </form>
          </div>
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
