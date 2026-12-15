import { complexKey } from "./allocation";
import { computeBuildingSummary } from "./calculations";
import type { AppData, Building } from "./types";

export function complexRows(data: Pick<AppData, "buildings" | "apartments" | "payments" | "expenses">, active: Building, month: string) {
  const key = (b: Building) => complexKey(b.complexName);
  const name = key(active);
  if (!name || active.ownedByMe === false) return [];
  return data.buildings
    .filter(b => b.ownedByMe !== false && key(b) === name)
    .map(b => {
      const s = computeBuildingSummary(b, data.apartments, data.payments, data.expenses, month);
      return { id: b.id, name: b.name, values: [
        s.totalActiveUnits, s.monthExpected, s.monthCollected, s.monthExpensesTotal, s.currentBalance, s.totalArrears
      ] };
    });
}
