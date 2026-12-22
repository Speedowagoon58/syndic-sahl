import type { NeonQueryFunction } from "@neondatabase/serverless";
import type { AuthenticatedClerkIdentity } from "./auth-server";
import type { PlatformAccessGrant } from "./types";
import { LIFETIME_EXPIRES_ISO, LIFETIME_TRIAL_DAYS, TRIAL_DAYS } from "./config";
import { getMoroccoMonthKey } from "./calculations";
import { validSetup, numberOf, type Setup } from "./quick-start";

export async function createProperty(sql:NeonQueryFunction<false,false>, owner:AuthenticatedClerkIdentity,
  founder:boolean, grant:PlatformAccessGrant|null, payload:Record<string,unknown>){
  const draft=payload.setup as Setup;
  const requestId=payload.requestId;
  const fail=(status:number,error:string)=>Response.json({ok:false,error},{status});
  if(typeof requestId!=="string" || !/^[0-9a-f-]{36}$/.test(requestId) || !validSetup(draft))return fail(400,"invalid_setup");
  if(!founder && grant?.status!=="approved")return fail(403,"access_required");
  const days=grant?.trialDays ?? TRIAL_DAYS;
  const lifetime=days>=LIFETIME_TRIAL_DAYS;
  const expiry=lifetime?LIFETIME_EXPIRES_ISO:new Date(Date.now()+Math.max(1,Math.min(365,days))*86400000).toISOString();
  const blocks=draft.blocks.map((b,i)=>({
    id:"bld-"+requestId+"-"+i, name:b.name.trim(), fee:numberOf(b.fee), balance:numberOf(b.balance),
    rib:b.rib.trim(), prefix:b.prefix.trim(), units:+b.units, shop:b.shop?numberOf(b.shop):null,
    slug:"res-"+crypto.randomUUID(), token:crypto.randomUUID()
  }));
  const uid=owner.userId;
  const complex=draft.complex.trim();
  // Separate statements in a read-committed transaction give a waiting setup a fresh count.
  const [,result]=await sql.transaction([
    sql`select pg_advisory_xact_lock(hashtextextended(${uid},0))`,
    sql`with input as (
      select * from jsonb_to_recordset(${JSON.stringify(blocks)}::jsonb) as r(
        id text,name text,fee numeric,balance numeric,rib text,prefix text,units int,shop numeric,slug text,token text)
    ), capacity as (
      select count(*) as owned from syndic_buildings where owner_id=${uid}
    ), inserted as (
      insert into syndic_buildings(id,owner_id,name,complex_name,city,default_monthly_fee,opening_balance,
        start_month,rib,share_slug,share_pin,show_names_publicly,plan_status,trial_ends_at,plan_expires_at)
      select id,${uid},name,${complex},${draft.city.trim()},fee,balance,${getMoroccoMonthKey()},rib,slug,'',false,
        ${lifetime?"active":"trial"},${expiry},${lifetime?expiry:null}
      from input where (${founder} or exists (
        select 1 from syndic_access_grants g,capacity c where g.id=${grant?.id??null} and g.status='approved'
          and (g.clerk_user_id is null or g.clerk_user_id=${uid})
          and c.owned+${blocks.length}<=greatest(1,g.max_buildings)))
        and not exists(select 1 from syndic_buildings b join input i on i.id=b.id)
        and (${!complex} or not exists(select 1 from syndic_buildings b where b.owner_id=${uid}
          and lower(trim(b.complex_name))=lower(${complex})))
      returning id,name
    ), members as (
      insert into syndic_memberships(id,building_id,email,clerk_user_id,role,display_name,invite_token,status,invited_by,accepted_at)
      select 'mem-'||i.id,i.id,${owner.primaryEmail||uid+"@clerk.local"},${uid},'syndic',${owner.fullName||""},i.token,'active',${uid},now()
      from inserted b join input i using(id)
    ), lots as (
      insert into syndic_apartments(id,building_id,unit_label,monthly_fee,sort_order)
      select 'apt-'||i.id||'-'||n,i.id,case when n>units then 'Magasin RDC' else prefix||' '||n end,
        case when n>units then shop else fee end,n from inserted b join input i using(id)
      cross join lateral generate_series(1,units+case when shop is null then 0 else 1 end) n
    ), claimed as (
      update syndic_access_grants set clerk_user_id=${uid},claimed_at=coalesce(claimed_at,now())
      where id=${grant?.id??null} and exists(select 1 from inserted)
    ), audit as (
      insert into syndic_audit_logs(id,building_id,actor_user_id,actor_name,actor_role,action,summary)
      select 'setup-'||id,id,${uid},${owner.fullName||""},'syndic','create_building',name from inserted
    )
    select (select count(*) from inserted) as created,
      (select count(*) from input i join syndic_buildings b using(id) where b.owner_id=${uid}) as existing`
  ]);
  if(Number(result[0].created)!==blocks.length && Number(result[0].existing)!==blocks.length)return fail(409,"setup_conflict");
  return Response.json({ok:true,mode:"neon",buildingId:blocks[0].id,count:blocks.length});
}
