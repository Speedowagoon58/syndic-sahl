import type { NeonQueryFunction } from "@neondatabase/serverless";
import type { Payment } from "./types";

export function validReceipt(p: Payment | undefined): p is Payment {
  return !!p && [p.id, p.buildingId, p.apartmentId, p.receiptNumber, p.method]
    .every(v => typeof v === "string" && !!v.trim()) &&
    typeof p.monthKey === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(p.monthKey) &&
    typeof p.paidAt === "string" && Number.isFinite(Date.parse(p.paidAt)) &&
    typeof p.note === "string" && Number.isFinite(p.amount) && p.amount > 0 &&
    p.amount < 1e10 && Math.round(p.amount * 100) / 100 === p.amount;
}

// A single statement lets PostgreSQL roll back every row on a monthly or ID conflict.
// Never use ON CONFLICT DO NOTHING here: it could commit only part of a batch.
export async function insertReceipts(sql: NeonQueryFunction<false, false>, payments: Payment[]) {
  const rows = JSON.stringify(payments.map(p => ({
    id: p.id, building_id: p.buildingId, apartment_id: p.apartmentId,
    month_key: p.monthKey, amount: p.amount, method: p.method,
    receipt_number: p.receiptNumber, note: p.note, paid_at: new Date(p.paidAt).toISOString(),
  })));
  try {
    await sql`
      insert into syndic_payments
        (id, building_id, apartment_id, month_key, amount, method, receipt_number, note, paid_at)
      select id, building_id, apartment_id, month_key, amount, method, receipt_number, note, paid_at
      from jsonb_populate_recordset(null::syndic_payments, ${rows}::jsonb)
      order by apartment_id, month_key, id
    `;
    return "inserted";
  } catch (error) {
    if ((error as {code?: string})?.code !== "23505") throw error;
    const matches = await sql`
      select count(*)::int as matched
      from jsonb_populate_recordset(null::syndic_payments, ${rows}::jsonb) requested
      join syndic_payments stored using
        (id, building_id, apartment_id, month_key, amount, method, receipt_number, note, paid_at)
    `;
    return Number(matches[0]?.matched) === payments.length ? "replayed" : "conflict";
  }
}
