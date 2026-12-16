import {useRef, useState} from "react";
import {blankBlock, key, MAX_BLOCKS, monthly, unitCount, validSetup, type Block, type Setup} from "./quick-start";

const words = {
  en:"Quick setup|What do you manage?|One building|Set up units in a single building.|A complex|Group several buildings with separate accounts.|Property details|Complex name|Building name|City|Number of buildings|Building details|Building|Apartments|Monthly fee per apartment (MAD)|Opening balance (MAD)|Unit prefix|Bank details (RIB) · optional|Ground-floor shop fee · optional|Use these settings for all buildings|Review|Back|Continue|Create building|Create complex|Units|Monthly total|Close|Your remaining building allowance is|Ask the administrator for more access.|Check the required fields and use a different name for each building.|This complex already exists. Add buildings from Settings.|Could not confirm setup. Check your connection and retry.|Each building has its own subscription and ledger.|Optional details|Saving…|Choose a unique name or check your building allowance.|Use 1–500 apartments per building.|Start setup",
  fr:"Configuration rapide|Que gérez-vous ?|Un immeuble|Configurez les lots d’un seul immeuble.|Un ensemble immobilier|Regroupez plusieurs immeubles avec des comptes séparés.|Informations générales|Nom de l’ensemble|Nom de l’immeuble|Ville|Nombre d’immeubles|Détails des immeubles|Immeuble|Appartements|Cotisation mensuelle par appartement (MAD)|Solde initial (MAD)|Préfixe des lots|RIB · facultatif|Cotisation du magasin au RDC · facultatif|Appliquer ces réglages à tous les immeubles|Vérification|Retour|Continuer|Créer l’immeuble|Créer l’ensemble|Lots|Total mensuel|Fermer|Nombre d’immeubles encore autorisés|Contactez l’administrateur pour augmenter la limite.|Vérifiez les champs et donnez un nom distinct à chaque immeuble.|Cet ensemble existe déjà. Ajoutez des immeubles depuis les paramètres.|Création non confirmée. Vérifiez votre connexion et réessayez.|Chaque immeuble a son propre abonnement et sa propre comptabilité.|Détails facultatifs|Enregistrement…|Choisissez un nom unique ou vérifiez votre limite d’immeubles.|Prévoyez 1 à 500 appartements par immeuble.|Commencer",
  ar:"إعداد سريع|ماذا تدير؟|عمارة واحدة|أدخل بيانات الشقق في عمارة واحدة.|مجمع سكني|اجمع عدة عمارات مع حساب مستقل لكل عمارة.|المعلومات الأساسية|اسم المجمع|اسم العمارة|المدينة|عدد العمارات|تفاصيل العمارات|عمارة|عدد الشقق|الواجب الشهري لكل شقة (درهم)|الرصيد الافتتاحي (درهم)|بادئة ترقيم الشقق|رقم الحساب البنكي · اختياري|واجب المحل بالطابق الأرضي · اختياري|تطبيق هذه الإعدادات على جميع العمارات|مراجعة البيانات|رجوع|متابعة|إنشاء العمارة|إنشاء المجمع|الوحدات|المجموع الشهري|إغلاق|عدد العمارات المتبقية في حسابك|تواصل مع المسؤول لزيادة العدد المسموح به.|تحقق من البيانات واختر اسماً مختلفاً لكل عمارة.|هذا المجمع موجود بالفعل. أضف العمارات من الإعدادات.|تعذر تأكيد الإنشاء. تحقق من الاتصال وأعد المحاولة.|لكل عمارة اشتراك وحساب مستقل.|تفاصيل اختيارية|جارٍ الحفظ…|اختر اسماً مختلفاً أو تحقق من عدد العمارات المسموح به.|أدخل من 1 إلى 500 شقة لكل عمارة.|بدء الإعداد",
};
export type SetupLocale=keyof typeof words;
export const setupText=(locale:SetupLocale)=>words[locale].split("|");
export function useSetup(locale:SetupLocale, limit:number, existing:string[], uuid:()=>string,
  save:(draft:Setup,requestId:string)=>Promise<number>, initial?:{requestedBuildings?:number;buildingName:string;city:string;unitsEstimate:number}|null){
  const t=setupText(locale);
  const resume=!!initial?.requestedBuildings;
  const [step,setStep]=useState(resume?1:0);
  const [multi,setMulti]=useState((initial?.requestedBuildings??0)>1);
  const [name,setName]=useState(resume?initial.buildingName:"");
  const [city,setCity]=useState(resume?initial.city:"");
  const [count,setCount]=useState(multi ? String(initial?.requestedBuildings) : "");
  const [blocks,setBlocks]=useState<Block[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const last=useRef({json:"",id:""});
  const lock=useRef(false);
  const n=multi?Number(count):1;
  const draft={complex:multi?name.trim():"",city:city.trim(),blocks:blocks.slice(0,n)};
  const change=(i:number,k:keyof Block,v:string)=>setBlocks(prev=>prev.map((b,j)=>i===j?{...b,[k]:v}:b));
  function choose(complex:boolean){
    if(complex!==multi){setName("");setBlocks([])}
    setMulti(complex);setError("");setStep(1);
  }
  function back(){if(!lock.current){setError("");setStep(step-1)}}
  async function next(){
    if(lock.current)return;
    setError("");
    if(step===1){
      if(!city.trim()||!name.trim()||name.length>100||city.length>100||
        (multi&&(!/^\d+$/.test(count)||n<2||n>MAX_BLOCKS)))return setError(t[30]);
      if(n>limit)return setError(t[28]+" "+limit+". "+t[29]);
      if(multi&&existing.some(s=>key(s)===key(name)))return setError(t[31]);
      setBlocks(old=>Array.from({length:multi?Math.max(n,old.length):1},(_,i)=>{
        const b=old[i]??{...blankBlock(t[12]+" "+(i+1)),units:resume && n===initial.requestedBuildings && initial.unitsEstimate>=n ? String(Math.floor(initial.unitsEstimate/n)+Number(i<initial.unitsEstimate%n)):"",prefix:locale==="ar"?"شقة":"Apt"};
        return multi?b:{...b,name:name.trim()};
      }));
      setStep(2);return;
    }
    if(!validSetup(draft))return setError(t[30]+" "+t[37]);
    if(step===2){setStep(3);return}
    lock.current=true;setBusy(true);
    try{
      const json=JSON.stringify(draft);
      if(last.current.json!==json)last.current={json,id:uuid()};
      const status=await save(draft,last.current.id);
      if(status!==200)setError(status===403?t[29]:status===409?t[36]:t[32]);
    }catch{setError(t[32])}finally{lock.current=false;setBusy(false)}
  }
  const copy=()=>setBlocks(prev=>prev.map(b=>({...prev[0],name:b.name})));
  return {t,step,multi,name,setName,city,setCity,count,setCount,blocks:draft.blocks,busy,error,change,choose,back,next,copy,
    title:t[[1,6,11,20][step]],action:busy?t[35]:step===3?t[multi?24:23]:t[22],
    units:draft.blocks.reduce((s,b)=>s+unitCount(b),0),total:draft.blocks.reduce((s,b)=>s+monthly(b),0).toFixed(2)};
}
