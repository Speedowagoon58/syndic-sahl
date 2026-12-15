export const methods = ["equal", "units", "shares", "percent"] as const;
export type Method = typeof methods[number];
export const categories = ["gardiennage", "eau_electricite", "ascenseur", "nettoyage", "reparation", "autre"] as const;

export function cents(value: string) {
  if (typeof value !== "string" || !/^\d{1,10}([.,]\d{1,2})?$/.test(value)) return 0;
  return Math.round(Number(value.replace(",", ".")) * 100);
}

// Largest remainders, with building ID as a stable tie breaker.
export function allocate(total: number, method: Method, parts: { id: string; weight: number }[]) {
  if (!Number.isSafeInteger(total) || total <= 0 || total > 999999999999 ||
      !methods.includes(method) || !parts.length || parts.length > 250 ||
      new Set(parts.map(p => p.id)).size !== parts.length ||
      parts.some(p => !p.id || !Number.isSafeInteger(p.weight) || p.weight <= 0 ||
        p.weight > 999999999999 || (method === "equal" && p.weight !== 1))) return null;
  const sum = parts.reduce((s, p) => s + BigInt(p.weight), BigInt(0));
  if (method === "percent" && sum !== BigInt(10000)) return null;
  const rows = parts.map(({ id, weight }) => {
    const product = BigInt(total) * BigInt(weight);
    return { id, weight, amount: Number(product / sum), remainder: product % sum };
  });
  const extra = total - rows.reduce((s, row) => s + row.amount, 0);
  [...rows].sort((a,b) => a.remainder === b.remainder ? (a.id < b.id ? -1 : 1) :
    a.remainder > b.remainder ? -1 : 1).slice(0, extra).forEach(row => row.amount++);
  return rows.every(row => row.amount > 0) ?
    rows.map(({id, weight, amount}) => ({id, weight, amount})) : null;
}

export function complexKey(value?: string) {
  return value?.normalize().trim().toLowerCase() ?? "";
}
