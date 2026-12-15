import { ComplexActions } from "./ComplexActions";
import { useId, useRef } from "react";
import { useApp } from "@/context/AppContext";
import { complexRows } from "@/lib/complex";

const copy = {
  fr: ["Ensemble immobilier", "Facultatif. Utilisez le même nom pour regrouper vos immeubles. Effacez-le pour retirer cet immeuble.", "Immeuble", "Lots actifs", "Prévu", "Encaissé", "Dépenses", "Solde actuel", "Impayés", "Total", "Dépenses communes", "Dépenses propres", "Imprimer / PDF"],
  ar: ["المجمع السكني", "اختياري. استخدم نفس الاسم لجمع العمارات، أو امسحه لفصل هذه العمارة.", "العمارة", "الوحدات النشطة", "المتوقع", "المحصّل", "المصاريف", "الرصيد الحالي", "المتأخرات", "المجموع", "مصاريف مشتركة", "مصاريف خاصة", "طباعة / PDF"],
  en: ["Complex", "Optional. Use the same name to group buildings. Clear it to remove this building.", "Building", "Active units", "Expected", "Collected", "Expenses", "Current balance", "Arrears", "Total", "Shared expenses", "Individual expenses", "Print / PDF"],
};

export function ComplexField({ value, change }: { value: string; change: (name: string) => void }) {
  const { data, locale } = useApp();
  const id = useId();
  const labels = copy[locale];
  const names = new Set(data.buildings.map(b => b.complexName).filter(Boolean));
  return (
    <label className="block text-xs font-medium">
      {labels[0]}
      <input list={id} maxLength={100} value={value} onChange={e => change(e.target.value)}
        className="mt-1.5 block w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
      <datalist id={id}>{Array.from(names, name => <option key={name} value={name} />)}</datalist>
      <span className="mt-1 block font-normal text-zinc-600 dark:text-zinc-400">{labels[1]}</span>
    </label>
  );
}

export function ComplexOverview() {
  const { data, activeBuilding, selectedMonthKey, locale, setActiveBuildingId } = useApp();
  const report = useRef<HTMLDivElement>(null);
  const rows = complexRows(data, activeBuilding, selectedMonthKey);
  if (!rows.length) return null;
  const labels = copy[locale];
  const ids = new Set(rows.map(row => row.id));
  const expenses = data.expenses.filter(e => ids.has(e.buildingId) && e.expenseDate.startsWith(selectedMonthKey));
  const totals = rows[0].values.map((_, i) => rows.reduce((sum, row) => sum + row.values[i], 0));
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const cells = (values: number[]) => values.map((v, i) =>
    <td key={i} className="p-2 text-end tabular-nums">{format.format(v)}</td>);
  return (
    <details className="mb-4 rounded-xl border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-800 dark:bg-zinc-900">
      <summary className="cursor-pointer font-semibold break-words">
        {labels[0]} · <bdi>{activeBuilding.complexName}</bdi> ({rows.length})
      </summary>
      <div ref={report}>
      <h2 className="hidden">{activeBuilding.complexName} · {selectedMonthKey} · MAD</h2>
      <div className="overflow-x-auto">
        <table className="mt-3 w-full whitespace-nowrap text-xs">
          <caption className="text-start"><bdi>{selectedMonthKey} · MAD</bdi></caption>
          <thead><tr>{labels.slice(2, 9).map(label =>
            <th key={label} className="p-2 text-end first:text-start">{label}</th>)}</tr></thead>
          <tbody>{rows.map(row => (
            <tr key={row.id} className="border-t border-zinc-200 dark:border-zinc-700">
              <th scope="row" className="p-2 text-start">
                <button type="button" aria-current={row.id === activeBuilding.id}
                  className="underline underline-offset-4 aria-current:text-emerald-600"
                  onClick={() => setActiveBuildingId(row.id)}>{row.name}</button>
              </th>
              {cells(row.values)}
            </tr>
          ))}</tbody>
          <tfoot className="border-t font-bold"><tr><th className="p-2 text-start">{labels[9]}</th>{cells(totals)}</tr></tfoot>
        </table>
      </div>
      {[true,false].map(shared => {
        const list = expenses.filter(e => e.id.startsWith("cx-") === shared);
        if (!list.length) return null;
        return <details key={String(shared)} className="mt-3 text-xs">
          <summary className="cursor-pointer font-semibold">
            {labels[shared ? 10 : 11]} · {format.format(list.reduce((sum,e) => sum + e.amount, 0))} MAD
          </summary>
          <table className="mt-2 w-full text-start"><tbody>
            {list.map(e => <tr key={e.id}>
              <td className="p-1">{e.expenseDate}</td>
              <td className="p-1">{rows.find(r => r.id === e.buildingId)?.name}</td>
              <td className="p-1">{e.description} {shared && <bdi>#{e.id.slice(3,11)}</bdi>}</td>
              <td className="p-1 text-end">{e.amount.toFixed(2)}</td>
            </tr>)}
          </tbody></table>
        </details>;
      })}
      </div>
      <button type="button" className="mt-3 text-xs font-semibold underline" onClick={() => {
        const frame = document.createElement("iframe");
        frame.style.cssText = "position:fixed;width:1px;height:1px;bottom:0;border:0";
        document.body.append(frame);
        const doc = frame.contentDocument!;
        doc.dir = locale === "ar" ? "rtl" : "ltr";
        doc.title = activeBuilding.complexName + " " + selectedMonthKey;
        const style = doc.createElement("style");
        style.textContent = "@page{size:landscape}body{font:12px Arial}table{width:100%;border-collapse:collapse;margin:12px 0}td,th{padding:6px;border-bottom:1px solid #ddd;text-align:end}td:first-child,th:first-child{text-align:start}button{border:0;background:none}summary,tfoot{font-weight:bold}tr{break-inside:avoid}";
        doc.head.append(style);
        doc.body.append(report.current!.cloneNode(true));
        doc.querySelectorAll("details").forEach(d => d.open = true);
        frame.contentWindow!.addEventListener("afterprint", () => frame.remove(), {once:true});
        frame.contentWindow!.print();
      }}>{labels[12]}</button>
      {activeBuilding.ownedByMe && <ComplexActions key={activeBuilding.id + selectedMonthKey} rows={rows} />}
    </details>
  );
}
