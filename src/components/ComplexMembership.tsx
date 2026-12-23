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
const button = "btn btn-secondary";

/** Take the active building out of its complex, or split the whole complex into standalone buildings. */
export function ComplexMembership({ onCleared }: { onCleared: () => void }) {
  const { data, locale, activeBuilding, updateBuildingSettings } = useApp();
  const l = copy[locale];
  const key = complexKey(activeBuilding.complexName);
  if (!key || activeBuilding.ownedByMe === false) return null;
  const members = data.buildings.filter(b => complexKey(b.complexName) === key && b.ownedByMe !== false);
  const clear = (ids: string[]) => { ids.forEach(id => updateBuildingSettings(id, { complexName: "" })); onCleared(); };
  return (
    <section>
      <h2 className="section-title">{l.title}</h2>
      <p className="mt-1 text-sm text-body">{l.inComplex} <strong>{activeBuilding.complexName}</strong></p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => window.confirm(l.removeConfirm) && clear([activeBuilding.id])}>
          <Unlink />{l.remove}
        </button>
        {members.length > 1 && (
          <button type="button" className={button} onClick={() => window.confirm(l.ungroupConfirm(members.length)) && clear(members.map(b => b.id))}>
            <Blocks />{l.ungroup}
          </button>
        )}
      </div>
    </section>
  );
}
