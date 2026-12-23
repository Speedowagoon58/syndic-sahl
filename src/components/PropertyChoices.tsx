import {Building2,Blocks,ChevronRight} from "lucide-react";
import {signup} from "@/lib/signup";
import {setupText,type SetupLocale} from "@/lib/use-setup";

export function PropertyChoices({locale,choose}:{locale:SetupLocale;choose:(multi:boolean)=>void}){
 const l=signup[locale],t=setupText(locale);
 return <div className="grid gap-3">
   {[Building2,Blocks].map((Icon,i)=><button key={i} type="button" onClick={()=>choose(i===1)}
     className="flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-line p-4 text-start hover:border-ink">
     <Icon className="size-5 shrink-0 text-muted"/>
     <span className="min-w-0 flex-1"><strong className="font-semibold">{i?l.complex:l.building}</strong>
       <span className="mt-0.5 block text-sm text-muted">{t[i?5:3]}</span></span>
     <ChevronRight className="shrink-0 text-muted rtl:rotate-180" size={18}/>
   </button>)}
 </div>;
}
