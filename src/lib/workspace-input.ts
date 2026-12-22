import { normalizeBillingCycle } from "./calculations";
import type { BillingCycle, PastFee } from "./types";

const MAX_AMOUNT = 1e9;
const MAX_UNITS = 500;

/** Reads a finite number, or returns null. Unlike Number(), "" and null are not zero. */
export function readNumber(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && Math.abs(n) < MAX_AMOUNT ? n : null;
}

export function readText(value: unknown, max: number): string {
  return value == null ? "" : String(value).trim().slice(0, max);
}

export function isMonthKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Reads the past fees stored with a lot, oldest first. */
export function readFeeHistory(value: unknown): PastFee[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((past) => ({ until: past?.until, fee: readNumber(past?.fee) }))
    .filter((past): past is PastFee => isMonthKey(past.until) && past.fee !== null && past.fee >= 0)
    .sort((a, b) => a.until.localeCompare(b.until));
}

/** True for a calendar date that exists, written YYYY-MM-DD. */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function isoOrNow(value: unknown): string {
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  return new Date(Number.isFinite(time) ? time : Date.now()).toISOString();
}

export interface UnitInput {
  id: string;
  unit_label: string;
  resident_name: string;
  phone: string;
  monthly_fee: number;
  billing_cycle: BillingCycle;
  active: boolean;
  sort_order: number;
}

/** Validates a whole list of units at once, so a bad row is refused before anything is written. */
export function readUnits(value: unknown): UnitInput[] | null {
  if (!Array.isArray(value) || value.length > MAX_UNITS) return null;
  const units: UnitInput[] = [];
  for (const [index, raw] of value.entries()) {
    const a = (raw ?? {}) as Record<string, unknown>;
    const id = readText(a.id, 120);
    const unit_label = readText(a.unitLabel, 60);
    const monthly_fee = readNumber(a.monthlyFee);
    if (!id || !unit_label || monthly_fee === null || monthly_fee < 0) return null;
    units.push({
      id,
      unit_label,
      resident_name: readText(a.residentName, 120),
      phone: readText(a.phone, 40),
      monthly_fee,
      billing_cycle: normalizeBillingCycle(a.billingCycle),
      active: a.active !== false,
      sort_order: Math.trunc(readNumber(a.sortOrder) ?? index + 1),
    });
  }
  return new Set(units.map((u) => u.id)).size === units.length ? units : null;
}
