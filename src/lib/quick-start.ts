export type Block = {name:string; units:string; fee:string; balance:string; prefix:string; rib:string; shop:string};
export type Setup = {complex:string; city:string; blocks:Block[]};
export const MAX_BLOCKS = 100;
export const blankBlock = (name=""):Block => ({name,units:"12",fee:"200",balance:"0",prefix:"Apt",rib:"",shop:""});
export const numberOf = (v:string) => Number(v.replace(",","."));
const money = (v:string) => typeof v==="string" && /^\d{1,9}([.,]\d{1,2})?$/.test(v);
export const key = (s:string) => s.trim().normalize().toLowerCase();
export function validSetup(d:Setup){
  if (!d || typeof d.complex!=="string" || d.complex.length>100 ||
    typeof d.city!=="string" || !d.city.trim() || d.city.length>100 ||
    !Array.isArray(d.blocks) || !d.blocks.length || d.blocks.length>MAX_BLOCKS ||
    Boolean(d.complex.trim()) !== (d.blocks.length>1)) return false;
  const names = new Set<string>();
  for(const b of d.blocks){
    if(!b || typeof b.name!=="string" || !b.name.trim() || b.name.length>100 ||
      names.has(key(b.name)) || typeof b.units!=="string" || !/^\d{1,3}$/.test(b.units) ||
      +b.units<1 || +b.units>500 || !money(b.fee) || typeof b.balance!=="string" ||
      !money(b.balance.replace(/^-/,"")) || typeof b.prefix!=="string" || !b.prefix.trim() ||
      b.prefix.length>24 || typeof b.rib!=="string" || b.rib.length>100 ||
      (b.shop!=="" && !money(b.shop)))return false;
    names.add(key(b.name));
  }
  return true;
}
export const unitCount = (b:Block) => +b.units + Number(!!b.shop);
export const monthly = (b:Block) => (+b.units*Math.round(numberOf(b.fee)*100)+Math.round(numberOf(b.shop)*100))/100;
export function unitsFor(b:Block){
  const units=Array.from({length:+b.units},(_,i)=>({
    unitLabel:b.prefix.trim()+" "+(i+1),monthlyFee:numberOf(b.fee),residentName:"",phone:""
  }));
  if(b.shop)units.push({unitLabel:"Magasin RDC",monthlyFee:numberOf(b.shop),residentName:"",phone:""});
  return units;
}
