"use client";

import {useEffect,useRef} from "react";
import {Building2, Blocks, X} from "lucide-react";
import {useApp} from "@/context/AppContext";
import {monthly, numberOf, unitCount, unitsFor, type Block} from "@/lib/quick-start";
import {useSetup} from "@/lib/use-setup";

const input="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base font-normal dark:border-zinc-700 dark:bg-zinc-950";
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
  });
  const {t,step}=w;
  const dialog=useRef<HTMLDialogElement>(null);
  const content=useRef<HTMLDivElement>(null);
  useEffect(()=>{dialog.current?.showModal()},[]);
  useEffect(()=>{content.current?.scrollTo(0,0);content.current?.focus()},[step]);
  function field(label:string,value:string,set:(v:string)=>void,mode:"text"|"numeric"|"decimal"="text",max=100){
    return <label className="block min-w-0 text-sm font-medium">{label}
      <input className={input} value={value} inputMode={mode} maxLength={max} onChange={e=>set(e.target.value)}/>
    </label>;
  }
  const form=<form className="flex max-h-[88dvh] flex-col" onSubmit={e=>{e.preventDefault();if(step)void w.next()}}>
      <header className="p-5 pb-2">
        <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
          <span>{t[0]} · {step+1}/4</span>{!inline&&<button type="button" disabled={w.busy} aria-label={t[27]} onClick={onClose}><X size={20}/></button>}
        </div>
        <div className="my-3 flex gap-1">{[0,1,2,3].map(i=><span key={i} className={"h-1 flex-1 rounded "+(i<=step?"bg-emerald-600":"bg-zinc-200")}/>)}</div>
        <h2 id="setup-title" className="text-xl font-semibold">{w.title}</h2>
      </header>
            <div ref={content} tabIndex={-1} className="space-y-4 overflow-y-auto p-5 outline-none">
        {step===0&&[Building2,Blocks].map((Icon,i)=><button type="button" key={i} onClick={()=>w.choose(i===1)}
          className="flex w-full items-center gap-4 rounded-xl border border-zinc-200 p-4 text-start hover:border-emerald-600 dark:border-zinc-700">
          <Icon className="shrink-0 text-emerald-600"/><span><strong>{t[2+i*2]}</strong><span className="mt-1 block text-sm text-zinc-600 dark:text-zinc-400">{t[3+i*2]}</span></span>
        </button>)}
        {step===1&&<>
          {field(t[w.multi?7:8],w.name,w.setName)}
          {field(t[9],w.city,w.setCity)}
          {w.multi&&<>
            {field(t[10]+" (2–100)",w.count,w.setCount,"numeric",3)}
            <p className="text-sm">{t[33]} {Number.isFinite(limit)&&t[28]+" "+limit}</p>
          </>}
        </>}
        {step===2&&w.blocks.map((b,i)=>{
          const edit=(k:keyof Block)=>(v:string)=>w.change(i,k,v);
          return <fieldset key={i} className="space-y-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-700">
            <legend className="px-2 font-semibold">{w.multi?t[12]+" "+(i+1):w.name}</legend>
            {w.multi&&field(t[8],b.name,edit("name"))}
            <div className="grid items-end gap-3 sm:grid-cols-2">
              {field(t[13]+" (1–500)",b.units,edit("units"),"numeric",3)}
              {field(t[14],b.fee,edit("fee"),"decimal")}
            </div>
            <details><summary className="cursor-pointer text-sm">{t[34]}</summary>
              <div className="mt-3 grid gap-3">{field(t[15],b.balance,edit("balance"))}{field(t[16],b.prefix,edit("prefix"),"text",24)}
                {field(t[17],b.rib,edit("rib"))}{field(t[18],b.shop,edit("shop"),"decimal")}</div>
            </details>
            {i===0&&w.multi&&<button type="button" className="text-sm font-semibold text-emerald-700 dark:text-emerald-400" onClick={w.copy}>{t[19]}</button>}
          </fieldset>;
        })}
        {step===3&&<>
          <p className="font-semibold">{w.name} · {w.city}</p>
          {w.blocks.map(b=><div key={b.name} className="border-b border-zinc-200 pb-3 text-sm dark:border-zinc-700">
            <strong>{b.name}</strong> · {unitCount(b)} {t[25]} · {monthly(b).toFixed(2)} MAD
            <div>{t[15]} · {b.balance}</div>
          </div>)}
          <p className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-900">{w.units} {t[25]} · {t[26]} · {w.total} MAD</p>
          {w.multi&&<p className="text-sm">{t[33]}</p>}
        </>}
      </div>
      {!!w.error&&<p role="alert" className="px-5 py-2 text-sm text-red-600">{w.error}</p>}
      {step>0&&<footer className="flex justify-between gap-2 border-t border-zinc-200 p-4 dark:border-zinc-700">
        <button type="button" disabled={w.busy} className="px-3 text-sm" onClick={w.back}>{t[21]}</button>
        <button disabled={w.busy} type="submit" className="rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">{w.action}</button>
      </footer>}
    </form>;
  if(inline)return form;
  return <dialog ref={dialog} aria-labelledby="setup-title" className="m-auto w-[94vw] max-w-xl rounded-2xl bg-white text-zinc-950 shadow-xl backdrop:bg-black/55 dark:bg-zinc-900 dark:text-zinc-100"
    onCancel={e=>{e.preventDefault();if(!w.busy)onClose()}}>
{form}</dialog>;
}
