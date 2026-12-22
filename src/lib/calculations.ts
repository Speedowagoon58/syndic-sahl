import { FREE_LOT_LIMIT } from "./config";
import { translations } from "./i18n";
import type {
  Apartment,
  BillingCycle,
  Building,
  Expense,
  ExpenseCategory,
  Locale,
  PastFee,
  Payment,
} from "./types";

const MAX_MONTH_SPAN = 120;

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/** Local calendar day (YYYY-MM-DD). Avoids toISOString(), which shifts to UTC near midnight in Morocco. */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Reads a monthly fee. Zero is a real fee (an exempt lot); only an empty or invalid value falls back. */
export function readFee(value: unknown, fallback: number): number {
  const fee = typeof value === "string" ? (value.trim() ? Number(value) : NaN) : Number(value ?? NaN);
  return Number.isFinite(fee) && fee >= 0 ? fee : fallback;
}

/** The current month in Morocco, whatever the server's clock is set to. */
export function getMoroccoMonthKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Casablanca",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const read = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${read("year")}-${read("month")}`;
}

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  const year = Number(match[1]);
  const month = Math.min(12, Math.max(1, Number(match[2])));
  return { year, month };
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function listMonthKeysBetween(startMonth: string, endMonth: string): string[] {
  if (startMonth > endMonth) return [];
  const list: string[] = [];
  let cursor = startMonth;
  let guard = 0;
  while (cursor <= endMonth && guard < MAX_MONTH_SPAN) {
    list.push(cursor);
    cursor = shiftMonthKey(cursor, 1);
    guard += 1;
  }
  return list;
}

export function formatMonthLabel(monthKey: string, locale: Locale): string {
  const { year, month } = parseMonthKey(monthKey);
  const name = translations[locale].months[month - 1] ?? monthKey;
  return `${name} ${year}`;
}

export function formatMAD(amount: number, locale: Locale): string {
  const rounded = Math.round(amount * 100) / 100;
  const formatted = new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-MA", {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rounded);
  return `${formatted} ${locale === "ar" ? "درهم" : "MAD"}`;
}

export function formatDateShort(isoDate: string, locale: Locale): string {
  if (!isoDate) return "";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-MA" : locale === "en" ? "en-GB" : "fr-MA", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function formatDateTimeShort(isoDate: string, locale: Locale): string {
  if (!isoDate) return "";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-MA" : locale === "en" ? "en-GB" : "fr-MA", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(parsed);
}

export const roundMoney = (amount: number) => Math.round(amount * 100) / 100;

type FeeSchedule = Pick<Apartment, "monthlyFee" | "feeHistory">;

/** What the lot owes for one month: the fee that applied then, not today's. */
export function feeForMonth(apartment: FeeSchedule, monthKey: string): number {
  return apartment.feeHistory?.find((past) => monthKey <= past.until)?.fee ?? apartment.monthlyFee;
}

/** The first month a new fee applies to by default: this month, or the one after the last month already paid. */
export function defaultFeeStart(lastPaidMonth: string | null | undefined, currentMonth: string): string {
  return lastPaidMonth && lastPaidMonth >= currentMonth ? shiftMonthKey(lastPaidMonth, 1) : currentMonth;
}

/** The past fees to keep once `newFee` applies from the month `from`. Nothing is kept when it applies from the start. */
export function feeHistoryAfterChange(
  apartment: FeeSchedule,
  newFee: number,
  from: string,
  buildingStartMonth: string
): PastFee[] {
  const lastOldMonth = shiftMonthKey(from, -1);
  if (lastOldMonth < buildingStartMonth) return [];
  const history = [
    ...(apartment.feeHistory ?? []).filter((past) => past.until < lastOldMonth),
    { until: lastOldMonth, fee: feeForMonth(apartment, lastOldMonth) },
  ];
  // An entry followed by the same fee says nothing.
  return history.filter((past, i) => past.fee !== (history[i + 1]?.fee ?? newFee));
}

export interface MonthBalance {
  monthKey: string;
  due: number;
  paid: number;
  remaining: number;
  /** Oldest first. A month can be paid in several parts, each with its own receipt. */
  payments: Payment[];
}

export function getMonthBalance(apartment: Apartment, payments: Payment[], monthKey: string): MonthBalance {
  const own = payments
    .filter((p) => p.apartmentId === apartment.id && p.monthKey === monthKey)
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt) || a.receiptNumber.localeCompare(b.receiptNumber));
  const due = feeForMonth(apartment, monthKey);
  const paid = roundMoney(own.reduce((sum, p) => sum + p.amount, 0));
  return { monthKey, due, paid, remaining: Math.max(0, roundMoney(due - paid)), payments: own };
}

export function isMonthSettled(balance: MonthBalance): boolean {
  return balance.payments.length > 0 && balance.remaining === 0;
}

/**
 * Mirrors the server's rule (see insertReceipts): once a month has a receipt, only what is left can be added.
 * The first receipt of a month may hold any amount, for instance a contribution above the fee.
 */
export function canAddPayment(balance: MonthBalance, amount: number): boolean {
  return balance.payments.length === 0 || amount <= balance.remaining;
}

/** The next `count` months still open to payment, starting at `from`. */
export function listOpenMonths(
  apartment: Apartment,
  payments: Payment[],
  from: string,
  count: number
): MonthBalance[] {
  const open: MonthBalance[] = [];
  for (let i = 0; i < MAX_MONTH_SPAN && open.length < count; i += 1) {
    const balance = getMonthBalance(apartment, payments, shiftMonthKey(from, i));
    if (!isMonthSettled(balance)) open.push(balance);
  }
  return open;
}

/** Spreads what was received over the months, oldest first. `excess` is what none of them can take. */
export function spreadPayment(
  total: number,
  months: Pick<MonthBalance, "monthKey" | "remaining">[]
): { parts: { monthKey: string; amount: number }[]; excess: number } {
  let left = roundMoney(total);
  const parts: { monthKey: string; amount: number }[] = [];
  for (const month of [...months].sort((a, b) => a.monthKey.localeCompare(b.monthKey))) {
    const amount = Math.min(left, month.remaining);
    if (amount <= 0) continue;
    parts.push({ monthKey: month.monthKey, amount });
    left = roundMoney(left - amount);
  }
  return { parts, excess: left };
}

/** Where a month stood once this receipt was issued. Later receipts don't change it. */
export function getReceiptProgress(
  apartment: Apartment,
  payments: Payment[],
  payment: Pick<Payment, "id" | "monthKey">
): { due: number; paidToDate: number; remaining: number } {
  const { due, payments: own } = getMonthBalance(apartment, payments, payment.monthKey);
  const upToThis = own.slice(0, own.findIndex((p) => p.id === payment.id) + 1);
  const paidToDate = roundMoney(upToThis.reduce((sum, p) => sum + p.amount, 0));
  return { due, paidToDate, remaining: Math.max(0, roundMoney(due - paidToDate)) };
}

export interface ApartmentArrears {
  /** Months with something left to pay, partly paid ones included. */
  unpaidMonths: string[];
  totalOwed: number;
  /** What is left on the months already paid in part. */
  partialMonths: Record<string, number>;
}

export function computeApartmentArrears(
  apartment: Apartment,
  payments: Payment[],
  upToMonthKey: string,
  buildingStartMonth: string
): ApartmentArrears {
  const arrears: ApartmentArrears = { unpaidMonths: [], totalOwed: 0, partialMonths: {} };
  if (!apartment.active) return arrears;

  const paidByMonth = new Map<string, number>();
  for (const p of payments) {
    if (p.apartmentId === apartment.id) {
      paidByMonth.set(p.monthKey, (paidByMonth.get(p.monthKey) ?? 0) + p.amount);
    }
  }
  for (const monthKey of listMonthKeysBetween(buildingStartMonth, upToMonthKey)) {
    const paid = paidByMonth.get(monthKey) ?? 0;
    const remaining = roundMoney(feeForMonth(apartment, monthKey) - paid);
    if (remaining <= 0) continue;
    arrears.unpaidMonths.push(monthKey);
    arrears.totalOwed = roundMoney(arrears.totalOwed + remaining);
    if (paid > 0) arrears.partialMonths[monthKey] = remaining;
  }
  return arrears;
}

/** "Janvier 2026", or "Janvier 2026 (reste 150 MAD)" when the month is paid in part. */
export function formatOwedMonth(
  monthKey: string,
  partialMonths: Record<string, number> | undefined,
  locale: Locale
): string {
  const label = formatMonthLabel(monthKey, locale);
  const left = partialMonths?.[monthKey];
  if (!left) return label;
  return `${label} (${translations[locale].payments.leftToPay.replace("{amount}", formatMAD(left, locale))})`;
}

export function emptyCategoryTotals(): Record<ExpenseCategory, number> {
  return {
    gardiennage: 0,
    eau_electricite: 0,
    ascenseur: 0,
    nettoyage: 0,
    reparation: 0,
    autre: 0,
  };
}

export interface BuildingSummary {
  openingBalance: number;
  totalCollectedAllTime: number;
  totalExpensesAllTime: number;
  currentBalance: number;
  monthCollected: number;
  monthExpected: number;
  monthExpensesTotal: number;
  paidCount: number;
  totalActiveUnits: number;
  totalArrears: number;
  expensesByCategory: Record<ExpenseCategory, number>;
}

export function computeBuildingSummary(
  building: Building,
  apartments: Apartment[],
  payments: Payment[],
  expenses: Expense[],
  selectedMonthKey: string
): BuildingSummary {
  const activeApartments = apartments.filter(
    (a) => a.buildingId === building.id && a.active
  );
  const buildingPayments = payments.filter((p) => p.buildingId === building.id);
  const buildingExpenses = expenses.filter((e) => e.buildingId === building.id);

  const totalCollectedAllTime = buildingPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalExpensesAllTime = buildingExpenses.reduce((sum, e) => sum + e.amount, 0);
  const currentBalance =
    building.openingBalance + totalCollectedAllTime - totalExpensesAllTime;

  const monthPayments = buildingPayments.filter((p) => p.monthKey === selectedMonthKey);
  const monthCollected = monthPayments.reduce((sum, p) => sum + p.amount, 0);
  const monthExpected = activeApartments.reduce((sum, a) => sum + feeForMonth(a, selectedMonthKey), 0);

  const paidCount = activeApartments.filter((a) =>
    isMonthSettled(getMonthBalance(a, monthPayments, selectedMonthKey))
  ).length;

  const monthExpenses = buildingExpenses.filter((e) =>
    e.expenseDate.startsWith(selectedMonthKey)
  );
  const monthExpensesTotal = monthExpenses.reduce((sum, e) => sum + e.amount, 0);

  const expensesByCategory = emptyCategoryTotals();
  for (const exp of monthExpenses) {
    expensesByCategory[exp.category] += exp.amount;
  }

  let totalArrears = 0;
  for (const apt of activeApartments) {
    totalArrears += computeApartmentArrears(
      apt,
      buildingPayments,
      selectedMonthKey,
      building.startMonth
    ).totalOwed;
  }

  totalArrears = roundMoney(totalArrears);

  return {
    openingBalance: building.openingBalance,
    totalCollectedAllTime,
    totalExpensesAllTime,
    currentBalance,
    monthCollected,
    monthExpected,
    monthExpensesTotal,
    paidCount,
    totalActiveUnits: activeApartments.length,
    totalArrears,
    expensesByCategory,
  };
}

export function computeAllTimeCategoryTotals(
  expenses: Expense[],
  buildingId: string
): Record<ExpenseCategory, { total: number; count: number }> {
  const result: Record<ExpenseCategory, { total: number; count: number }> = {
    gardiennage: { total: 0, count: 0 },
    eau_electricite: { total: 0, count: 0 },
    ascenseur: { total: 0, count: 0 },
    nettoyage: { total: 0, count: 0 },
    reparation: { total: 0, count: 0 },
    autre: { total: 0, count: 0 },
  };

  for (const exp of expenses) {
    if (exp.buildingId !== buildingId) continue;
    result[exp.category].total += exp.amount;
    result[exp.category].count += 1;
  }

  return result;
}

export interface PlanAccessInfo {
  mode: "trial" | "active" | "expired";
  isReadOnly: boolean;
  daysRemaining: number;
}

export function getPlanAccess(
  building: Building,
  _activeUnitCount: number = 0,
  nowMs: number = Date.now()
): PlanAccessInfo {
  void _activeUnitCount;
  void FREE_LOT_LIMIT;
  const msPerDay = 1000 * 60 * 60 * 24;

  if (building.planStatus === "active" && building.planExpiresAt) {
    const expiresMs = new Date(building.planExpiresAt).getTime();
    if (expiresMs > nowMs) {
      return {
        mode: "active",
        isReadOnly: false,
        daysRemaining: Math.max(1, Math.ceil((expiresMs - nowMs) / msPerDay)),
      };
    }
  }

  if (building.planStatus === "trial" && building.trialEndsAt) {
    const trialMs = new Date(building.trialEndsAt).getTime();
    if (trialMs > nowMs) {
      return {
        mode: "trial",
        isReadOnly: false,
        daysRemaining: Math.max(1, Math.ceil((trialMs - nowMs) / msPerDay)),
      };
    }
  }

  return { mode: "expired", isReadOnly: true, daysRemaining: 0 };
}

export function generateReceiptNumber(
  existingPayments: Payment[],
  monthKey: string
): string {
  const year = monthKey.slice(0, 4) || String(new Date().getFullYear());
  const prefix = `REC-${year}-`;
  let maxSeq = 0;
  for (const p of existingPayments) {
    if (p.receiptNumber.startsWith(prefix)) {
      const seq = Number.parseInt(p.receiptNumber.slice(prefix.length), 10);
      if (!Number.isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

export function slugifyBuildingName(name: string, existingSlugs: string[]): string {
  const base =
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "residence";

  if (!existingSlugs.includes(base)) return base;
  let suffix = 2;
  while (existingSlugs.includes(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function getBuildingReferenceCode(buildingId: string): string {
  const cleaned = buildingId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return `SYN-${cleaned.slice(-5).padStart(4, "0")}`;
}

/** Normalizes any string/CSV token into a supported resident billing cycle. */
export function normalizeBillingCycle(value: unknown): BillingCycle {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  if (
    raw === "quarterly" ||
    raw.startsWith("trimestr") ||
    raw === "trim" ||
    raw === "3" ||
    raw === "3m" ||
    raw.includes("ربع")
  ) {
    return "quarterly";
  }
  if (
    raw === "annual" ||
    raw === "yearly" ||
    raw.startsWith("annuel") ||
    raw === "12" ||
    raw === "12m" ||
    raw === "1y" ||
    raw.includes("سنو")
  ) {
    return "annual";
  }
  return "monthly";
}

/** Returns how many months a resident billing cycle covers per installment. */
export function getBillingCycleMonths(cycle?: BillingCycle): number {
  if (cycle === "quarterly") return 3;
  if (cycle === "annual") return 12;
  return 1;
}
