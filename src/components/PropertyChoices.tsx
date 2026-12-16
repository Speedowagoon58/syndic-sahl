import {Building2,Blocks,ChevronRight} from "lucide-react";
import {signup} from "@/lib/signup";
import {setupText,type SetupLocale} from "@/lib/use-setup";

export function PropertyChoices({locale,choose}:{locale:SetupLocale;choose:(multi:boolean)=>void}){
 const l=signup[locale],t=setupText(locale);
 return <div className="grid gap-3">
   {[Building2,Blocks].map((Icon,i)=><button key={i} type="button" onClick={()=>choose(i===1)}
     className="group flex w-full items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-4 text-start transition-colors hover:border-emerald-600 focus-visible:outline-emerald-600 dark:border-zinc-700 dark:bg-zinc-900">
     <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Icon size={23}/></span>
     <span className="min-w-0 flex-1"><strong className="text-base">{i?l.complex:l.building}</strong>
       <span className="mt-1 block text-sm leading-5 text-zinc-600 dark:text-zinc-400">{t[i?5:3]}</span></span>
     <ChevronRight className="shrink-0 text-zinc-400 rtl:rotate-180" size={18}/>
   </button>)}
 </div>;
}
