"use client";
import { Blocks, Unlink } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { complexKey } from "@/lib/allocation";

const copy = {
  en: { title: "Complex", inComplex: "This building is part of", remove: "Remove from complex", ungroup: "Ungroup complex",
    removeConfirm: "Remove this building from the complex? It keeps all its data and becomes a standalone building.",
    ungroupConfirm: (n: number) => `Ungroup the complex? Your ${n} ${n === 1 ? "building keeps" : "buildings keep"} all their data and become standalone buildings.` },
  fr: { title: "Ensemble immobilier", inComplex: "Cet immeuble fait partie de", remove: "Retirer de l’ensemble", ungroup: "Dissocier l’ensemble",
    removeConfirm: "Retirer cet immeuble de l’ensemble ? Il garde toutes ses données et devient un immeuble indépendant.",
    ungroupConfirm: (n: number) => `Dissocier l’ensemble ? ${n === 1 ? "Votre immeuble garde" : `Vos ${n} immeubles gardent`} toutes leurs données et deviennent indépendants.` },
  ar: { title: "المجمع السكني", inComplex: "هذه العمارة جزء من", remove: "إخراج من المجمع", ungroup: "فك المجمع",
    removeConfirm: "إخراج هذه العمارة من المجمع؟ ستحتفظ بكل بياناتها وتصبح عمارة مستقلة.",
    ungroupConfirm: (n: number) => `فك المجمع؟ ستحتفظ عماراتك (${n}) بكل بياناتها وتصبح مستقلة.` },
};
const button = "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-900";

/** Take the active building out of its complex, or split the whole complex into standalone buildings. */
export function ComplexMembership({ onCleared }: { onCleared: () => void }) {
  const { data, locale, activeBuilding, updateBuildingSettings } = useApp();
  const l = copy[locale];
  const key = complexKey(activeBuilding.complexName);
  if (!key || activeBuilding.ownedByMe === false) return null;
  const members = data.buildings.filter(b => complexKey(b.complexName) === key && b.ownedByMe !== false);
  const clear = (ids: string[]) => { ids.forEach(id => updateBuildingSettings(id, { complexName: "" })); onCleared(); };
  return (
    <div className="rounded-xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800 dark:bg-[#111113]">
      <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-600 dark:text-zinc-400">
        <Blocks className="h-3.5 w-3.5" />{l.title}
      </h3>
      <p className="mt-2 text-sm">{l.inComplex} <strong>{activeBuilding.complexName}</strong></p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => window.confirm(l.removeConfirm) && clear([activeBuilding.id])}>
          <Unlink className="h-3.5 w-3.5" />{l.remove}
        </button>
        {members.length > 1 && (
          <button type="button" className={button} onClick={() => window.confirm(l.ungroupConfirm(members.length)) && clear(members.map(b => b.id))}>
            <Blocks className="h-3.5 w-3.5" />{l.ungroup}
          </button>
        )}
      </div>
    </div>
  );
}
