import { useState } from "react";
import { useApp } from "@/context/AppContext";
import { allocate, categories, cents, complexKey, methods, type Method } from "@/lib/allocation";
import type { complexRows } from "@/lib/complex";

const labels = {
  en: {
    expense: "Shared expense", notice: "Announcement", title: "Title", message: "Message",
    methods: ["Equal", "Active units", "Ownership shares", "Percentages"],
    select: "Select buildings", save: "Record expense", send: "Publish announcement", cancel: "Cancel",
    invalid: "Check the total and weights. Percentages must add up to 100%. Each selected building needs a positive share.",
    saved: "Saved", expired: "A selected building has an expired subscription.",
    error: "Check the ledger and refresh before trying again.", confirm: "Confirm for the selected buildings?",
    amount: "Amount", date: "Date", category: "Category", basis: "Allocation", all: "All",
  },
  fr: {
    expense: "Dépense commune", notice: "Annonce", title: "Titre", message: "Message",
    methods: ["À parts égales", "Lots actifs", "Tantièmes", "Pourcentages"],
    select: "Choisir les immeubles", save: "Enregistrer la dépense", send: "Publier l’annonce", cancel: "Annuler",
    invalid: "Vérifiez le montant et les parts. Le total des pourcentages doit être de 100 %. Chaque immeuble sélectionné doit avoir une part positive.",
    saved: "Enregistré", expired: "L’abonnement d’un immeuble sélectionné a expiré.",
    error: "Vérifiez le journal et actualisez avant de réessayer.", confirm: "Confirmer pour les immeubles sélectionnés ?",
    amount: "Montant", date: "Date", category: "Catégorie", basis: "Répartition", all: "Tous",
  },
  ar: {
    expense: "مصروف مشترك", notice: "إعلان", title: "العنوان", message: "الرسالة",
    methods: ["بالتساوي", "الوحدات النشطة", "حصص الملكية", "النسب المئوية"],
    select: "اختيار العمارات", save: "تسجيل المصروف", send: "نشر الإعلان", cancel: "إلغاء",
    invalid: "تحقق من المبلغ والحصص. يجب أن يكون مجموع النسب 100٪ وحصة كل عمارة مختارة موجبة.",
    saved: "تم الحفظ", expired: "انتهى اشتراك إحدى العمارات المحددة.",
    error: "تحقق من السجل وحدّث الصفحة قبل المحاولة مجدداً.", confirm: "تأكيد العملية للعمارات المختارة؟",
    amount: "المبلغ", date: "التاريخ", category: "الفئة", basis: "التوزيع", all: "الكل",
  },
};
const field = "mt-1 block w-full rounded-lg border border-zinc-300 bg-white p-2 dark:border-zinc-700 dark:bg-zinc-950";
const button = "rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold dark:border-zinc-700";

export function ComplexActions({ rows }: { rows: ReturnType<typeof complexRows> }) {
  const { t, locale, activeBuilding, refreshWorkspace, selectedMonthKey } = useApp();
  const l = labels[locale];
  const [kind, setKind] = useState<"expense" | "notice" | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Method>("equal");
  const [weights, setWeights] = useState<Record<string,string>>({});
  const [excluded, setExcluded] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [requestId, setRequestId] = useState("");
  const chosen = rows.filter(r => !excluded.includes(r.id));
  const total = cents(amount);
  const expense = kind === "expense";
  const parts = chosen.map(r => ({
    id: r.id, weight: method === "equal" ? 1 : method === "units" ? r.values[0] : cents(weights[r.id]),
  }));
  const preview = allocate(total, method, parts);
  const today = new Date();
  const localDay = new Date(today.getTime() - today.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const day = localDay.startsWith(selectedMonthKey) ? localDay : selectedMonthKey + "-01";

  if (!kind) return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {(["expense","notice"] as const).map(k =>
        <button className={button} type="button" key={k} onClick={() => {
          setStatus(""); setRequestId(crypto.randomUUID()); setKind(k);
          setAmount(""); setWeights({}); setExcluded([]); setMethod("equal");
        }}>+ {l[k]}</button>)}
      <span role="status" className="text-emerald-700 dark:text-emerald-400">{status}</span>
    </div>
  );

  return (
    <form className="mt-4 rounded-xl bg-zinc-50 p-3 text-xs dark:bg-zinc-900" onSubmit={async e => {
      e.preventDefault();
      if (pending || !chosen.length || (expense && !preview) || !window.confirm(l.confirm)) return;
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      setPending(true); setStatus("");
      try {
        const res = await fetch("/api/workspace", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "post_complex", payload: {
            ...fields, kind, requestId, complex: complexKey(activeBuilding.complexName),
            parts: expense ? preview : parts, method, total,
          } }),
        });
        if (!res.ok || (await res.json()).count !== chosen.length) {
          setStatus(res.status === 402 ? l.expired : l.error);
          return;
        }
        setKind(null); setStatus(l.saved);
        await refreshWorkspace();
      } catch { setStatus(l.error); } finally { setPending(false); }
    }}>
      <fieldset disabled={pending} className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">{l[kind]}</legend>
        <label className="block">{l.title}<input className={field} required name="title" maxLength={120} /></label>
        {expense ? <div className="grid gap-3 sm:grid-cols-2">
          <label>{l.amount} · MAD<input className={field} required inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>
          <label>{l.date}<input className={field} type="date" name="date" required defaultValue={day} /></label>
          <label>{l.category}<select className={field} name="category" defaultValue="autre">
            {categories.map(c => <option key={c} value={c}>{t.expenses.categories[c]}</option>)}
          </select></label>
          <label>{l.basis}<select className={field} value={method} onChange={e => {
            setMethod(e.target.value as Method); setWeights({});
          }}>{methods.map((m,i) => <option key={m} value={m}>{l.methods[i]}</option>)}</select></label>
        </div> : <label className="block">{l.message}<textarea className={field} required name="body" maxLength={2000} /></label>}
        <div className="flex items-center justify-between">
          <strong>{l.select} ({chosen.length})</strong>
          <label><input type="checkbox" checked={!excluded.length} onChange={e => setExcluded(e.target.checked ? [] : rows.map(r => r.id))} /> {l.all}</label>
        </div>
        {rows.map(r => {
          const checked = !excluded.includes(r.id);
          const share = preview?.find(p => p.id === r.id);
          return <div key={r.id} className="flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-2 dark:border-zinc-700">
            <label className="flex flex-1 items-center gap-2">
              <input type="checkbox" checked={checked} onChange={() => setExcluded(checked ? [...excluded,r.id] : excluded.filter(id => id !== r.id))} />
              <bdi>{r.name}</bdi> {expense && method === "units" && " · " + r.values[0]}
            </label>
            {checked && expense && (method === "shares" || method === "percent") &&
              <input aria-label={r.name + " " + l.methods[methods.indexOf(method)]} inputMode="decimal" placeholder={method === "percent" ? "%" : "0"}
                className="w-20 rounded border border-zinc-300 bg-transparent p-2" required value={weights[r.id] ?? ""}
                onChange={e => setWeights({...weights,[r.id]:e.target.value})} />}
            {expense && share && <bdi className="font-semibold tabular-nums">{(share.amount/100).toFixed(2)} MAD</bdi>}
          </div>;
        })}
        {expense && amount && !preview && <p role="alert">{l.invalid}</p>}
        <p role="status">{status}</p>
        <div className="flex flex-wrap gap-2">
          <button className="rounded-lg bg-zinc-900 px-3 py-2 font-semibold text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
            disabled={!chosen.length || (expense && !preview)}>{pending ? "…" : expense ? l.save : l.send}</button>
          <button className={button} type="button" onClick={() => setKind(null)}>{l.cancel}</button>
        </div>
      </fieldset>
    </form>
  );
}

export function ReverseShared({ id }: { id: string }) {
  const { data, locale, refreshWorkspace, activeBuilding } = useApp();
  const [pending, setPending] = useState(false);
  const ref = id.slice(0,40);
  const entries = data.expenses.filter(e => e.id.startsWith(ref));
  const buildings = entries.map(e => data.buildings.find(b => b.id === e.buildingId));
  const label = {
    fr: "Annuler toute la dépense commune",
    ar: "إلغاء المصروف المشترك بالكامل",
    en: "Reverse entire shared expense",
  }[locale];
  if (!activeBuilding.ownedByMe || buildings.some(b => !b?.ownedByMe)) return <bdi>#{id.slice(3,11)}</bdi>;
  return <button type="button" className="text-xs underline" disabled={pending} onClick={async () => {
    const details = entries.map((e,i) => buildings[i]?.name + " · " + e.amount.toFixed(2) + " MAD");
    if (!window.confirm([label + "?", ...details].join("\n"))) return;
    setPending(true);
    try {
      const response = await fetch("/api/workspace", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({action:"post_complex",payload:{kind:"reverse",ref,ids:entries.map(e=>e.buildingId)}}),
      });
      if (!response.ok || (await response.json()).count !== entries.length) throw Error();
      await refreshWorkspace();
    } catch { window.alert(labels[locale].error); } finally { setPending(false); }
  }}>{label} · <bdi>#{id.slice(3,11)}</bdi></button>;
}
