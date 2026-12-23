"use client";

import {useEffect,useRef} from "react";
import {PropertyChoices} from "./PropertyChoices";
import {X} from "lucide-react";
import {useApp} from "@/context/AppContext";
import {monthly, numberOf, unitCount, unitsFor, type Block} from "@/lib/quick-start";
import {useSetup} from "@/lib/use-setup";

const input="field mt-1.5";
type Props={open:boolean;onClose:()=>void};

export function OnboardingModal({open,onClose}:Props){
  return open?<Wizard onClose={onClose}/>:null;
}

export function FirstSetup(){
  return <Wizard inline onClose={()=>{}}/>;
}

function Wizard({onClose,inline=false}:Pick<Props,"onClose"> & {inline?:boolean}){
  const {locale,data,cloudConnected,isFounder,ownedBuildingsCount,accessGrant,refreshWorkspace,setActiveBuildingId,createBuilding}=useApp();
  const limit=!cloudConnected||isFounder?Infinity:Math.max(0,(accessGrant?.maxBuildings??1)-ownedBuildingsCount);
  const w=useSetup(locale,limit,data.buildings.map(b=>b.complexName||""),()=>crypto.randomUUID(),async(setup,requestId)=>{
    if(!cloudConnected){
      const created=setup.blocks.map(b=>createBuilding({name:b.name,city:setup.city,complexName:setup.complex,
        defaultMonthlyFee:numberOf(b.fee),openingBalance:numberOf(b.balance),rib:b.rib,units:unitsFor(b)}));
      setActiveBuildingId(created[0].id);
    }else{
      const response=await fetch("/api/workspace",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"create_property",payload:{requestId,setup}})});
      if(!response.ok)return response.status;
      const result=await response.json();
      if(!result.ok||result.count!==setup.blocks.length||!result.buildingId)return 500;
      await refreshWorkspace();
      setActiveBuildingId(result.buildingId);
    }
    onClose();return 200;
  },inline?accessGrant:null);
  const {t,step}=w;
  const dialog=useRef<HTMLDialogElement>(null);
  const content=useRef<HTMLDivElement>(null);
  useEffect(()=>{dialog.current?.showModal()},[]);
  useEffect(()=>{content.current?.scrollTo(0,0);content.current?.focus()},[step]);
  function field(label:string,value:string,set:(v:string)=>void,mode:"text"|"numeric"|"decimal"="text",max=100){
    return <label className="block min-w-0 text-sm font-medium text-body">{label}
      <input className={input} value={value} inputMode={mode} maxLength={max} onChange={e=>set(e.target.value)}/>
    </label>;
  }
  const form=<form className={inline?"flex flex-col":"flex max-h-[88dvh] flex-col"} onSubmit={e=>{e.preventDefault();if(step)void w.next()}}>
      <header className={inline?"pb-2":"p-5 pb-2"}>
        <div className="flex items-center justify-between text-sm text-muted">
          <span>{t[0]} · {step+1}/4</span>{!inline&&<button type="button" disabled={w.busy} aria-label={t[27]} onClick={onClose} className="btn btn-icon btn-ghost -my-2 -me-2"><X/></button>}
        </div>
        <div className="my-3 flex gap-1">{[0,1,2,3].map(i=><span key={i} className={"h-1 flex-1 rounded-full "+(i<=step?"bg-ink":"bg-line")}/>)}</div>
        <h2 id="setup-title" className="page-title">{w.title}</h2>
      </header>
            <div ref={content} tabIndex={-1} className={inline?"space-y-4 py-3 outline-none":"space-y-4 overflow-y-auto p-5 outline-none"}>
        {step===0&&<PropertyChoices locale={locale} choose={w.choose}/>}
        {step===1&&<>
          {field(t[w.multi?7:8],w.name,w.setName)}
          {field(t[9],w.city,w.setCity)}
          {w.multi&&<>
            {field(t[10]+" \u2066(2–100)\u2069",w.count,w.setCount,"numeric",3)}
            <p className="text-sm">{t[33]} {Number.isFinite(limit)&&t[28]+" "+limit}</p>
          </>}
        </>}
        {step===2&&w.blocks.map((b,i)=>{
          const edit=(k:keyof Block)=>(v:string)=>w.change(i,k,v);
          return <fieldset key={i} className="min-w-0 space-y-4 rounded-2xl border border-line p-4">
            <legend className="px-2 font-semibold">{w.multi?t[12]+" "+(i+1):w.name}</legend>
            {w.multi&&field(t[8],b.name,edit("name"))}
            <div className="grid items-end gap-3 sm:grid-cols-2">
              {field(t[13]+" \u2066(1–500)\u2069",b.units,edit("units"),"numeric",3)}
              {field(t[14],b.fee,edit("fee"),"decimal")}
            </div>
            <details><summary className="cursor-pointer text-sm">{t[34]}</summary>
              <div className="mt-3 grid gap-3">{field(t[15],b.balance,edit("balance"))}{field(t[16],b.prefix,edit("prefix"),"text",24)}
                {field(t[17],b.rib,edit("rib"))}{field(t[18],b.shop,edit("shop"),"decimal")}</div>
            </details>
            {i===0&&w.multi&&<button type="button" className="btn btn-secondary !h-auto min-h-10 py-2 text-start !whitespace-normal" onClick={w.copy}>{t[19]}</button>}
          </fieldset>;
        })}
        {step===3&&<>
          <p className="font-semibold">{w.name} · {w.city}</p>
          {w.blocks.map(b=><div key={b.name} className="border-b border-line pb-3 text-sm">
            <strong>{b.name}</strong> · {unitCount(b)} {t[25]} · {monthly(b).toFixed(2)} MAD
            <div>{t[15]} · {b.balance}</div>
          </div>)}
          <p className="notice font-medium text-ink">{w.units} {t[25]} · {t[26]} · {w.total} MAD</p>
          {w.multi&&<p className="text-sm">{t[33]}</p>}
        </>}
      </div>
      {!!w.error&&<p role="alert" className="px-5 py-2 text-sm text-bad">{w.error}</p>}
      {step>0&&<footer className={"flex flex-wrap justify-between gap-2 "+(inline?"pt-4":"border-t border-line p-5")}>
        <button type="button" disabled={w.busy} className="btn btn-ghost -ms-3" onClick={w.back}>{t[21]}</button>
        <button disabled={w.busy} type="submit" className="btn btn-primary">{w.action}</button>
      </footer>}
    </form>;
  if(inline)return form;
  return <dialog ref={dialog} aria-labelledby="setup-title" className="m-auto w-[94vw] max-w-xl rounded-2xl bg-surface text-ink shadow-2xl backdrop:bg-black/50"
    onCancel={e=>{e.preventDefault();if(!w.busy)onClose()}}>
{form}</dialog>;
}
