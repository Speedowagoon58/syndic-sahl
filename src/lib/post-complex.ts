import type { NeonQueryFunction } from "@neondatabase/serverless";
import { allocate, categories, complexKey, type Method } from "./allocation";
import type { AuthenticatedClerkIdentity } from "./auth-server";

function failure(status: number, error: string) {
  return Response.json({ ok: false, error }, { status });
}

export async function postComplex(sql: NeonQueryFunction<false, false>,
  owner: AuthenticatedClerkIdentity, checkWritable: (id: string) => Promise<boolean>, input: Record<string, unknown>) {
  const invalid = () => failure(400, "invalid_complex_operation");
  const stale = () => failure(409, "refresh_complex");
  if (input.kind === "reverse") {
    const ref = input.ref;
    if (typeof ref !== "string" || !/^cx-[0-9a-f-]{36}-$/.test(ref)) return invalid();
    const items = await sql`
      select e.building_id, b.owner_id from syndic_expenses e
      join syndic_buildings b on b.id=e.building_id where left(e.id,40)=${ref}
    `;
    if (!items.length || items.some(i => i.owner_id !== owner.userId)) return failure(403, "forbidden");
    if (!Array.isArray(input.ids) || items.length !== input.ids.length ||
        items.some(i => !(input.ids as unknown[]).includes(i.building_id))) return stale();
    for (const item of items) {
      if (!(await checkWritable(item.building_id))) return failure(402, "subscription_expired");
    }
    const removed = await sql`
      with eligible as materialized (
        select e.id from syndic_expenses e join syndic_buildings b on b.id=e.building_id
        where left(e.id,40)=${ref} and b.owner_id=${owner.userId}
        and ((b.plan_status='active' and b.plan_expires_at>now())
          or (b.plan_status='trial' and b.trial_ends_at>now()))
        order by b.id for update of b,e
      ), deleted as (
        delete from syndic_expenses where id in (select id from eligible)
        and (select count(*) from eligible)=${items.length} returning *
      )
      insert into syndic_audit_logs(id,building_id,actor_user_id,actor_name,action,summary)
      select 'void-' || id,building_id,${owner.userId},${owner.fullName || "Syndic"},
        'delete_expense', description || ' · ' || amount::text || ' MAD' from deleted returning id
    `;
    return removed.length === items.length ? Response.json({ok:true,count:removed.length}) : stale();
  }
  const notice = input.kind === "notice";
  const { requestId, title, body, date, category, total, parts } = input;
  if (typeof requestId !== "string" || !/^[0-9a-f-]{36}$/.test(requestId) ||
      typeof title !== "string" || !title.trim() || title.length > 120 ||
      !Array.isArray(parts) || !parts.length || parts.length > 250 ||
      parts.some(p => typeof p?.id !== "string" || !p.id || p.id.length > 200)) return invalid();
  const ids = parts.map(p => p.id as string);
  if (new Set(ids).size !== ids.length) return invalid();
  const method = input.method as Method;
  const split = notice ? null : allocate(total as number, method, parts);
  if (notice) {
    if (typeof body !== "string" || !body.trim() || body.length > 2000) return invalid();
  } else if (input.kind !== "expense" || !split ||
      split.some((row,i) => row.amount !== parts[i].amount) ||
      !categories.some(c => c === category) || typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10) !== date) return invalid();

  const buildings = await sql`
    select id, complex_name from syndic_buildings
    where owner_id = ${owner.userId} and id = any(${ids})
  `;
  if (buildings.length !== ids.length) return failure(403, "forbidden");
  const key = complexKey(buildings[0].complex_name);
  if (!key || key !== input.complex || buildings.some(b => complexKey(b.complex_name) !== key)) return stale();
  for (const id of ids) {
    if (!(await checkWritable(id))) return failure(402, "subscription_expired");
  }
  const names = new Map(buildings.map(b => [b.id, b.complex_name]));
  const rows = ids.map((id,i) => ({
    id, name: names.get(id), amount: split?.[i].amount ?? 0,
    weight: split?.[i].weight ?? 0, position: i,
  }));
  // The first audit ID is also the retry key. All inserts share one statement.
  const prefix = "cx-" + requestId + "-";
  const result = await sql`
    with requested as (
      select * from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
        as r(id text, name text, amount bigint, weight bigint, position int)
    ), eligible as materialized (
      select r.* from requested r join syndic_buildings b on r.id=b.id
      where b.owner_id=${owner.userId} and b.complex_name=r.name
        and ((b.plan_status='active' and b.plan_expires_at>now())
          or (b.plan_status='trial' and b.trial_ends_at>now()))
        and (${notice || method !== "units"} or r.weight=(
          select count(*) from syndic_apartments a where a.building_id=b.id and a.active))
      order by b.id for update of b
    ), accepted as (
      select * from eligible where (select count(*) from eligible)=${ids.length}
    ), receipt as (
      insert into syndic_audit_logs(id,building_id,actor_user_id,actor_name,action,summary)
      select ${prefix} || '0',id,${owner.userId},${owner.fullName || "Syndic"},
        ${notice ? "create_announcement" : "add_expense"},
        ${title.trim()} || ${notice ? "" : " · " + method + " · "} ||
        case when ${notice} then '' else weight::text || ' · ' || (amount/100.0)::numeric(12,2)::text || ' MAD' end
      from accepted where position=0 on conflict(id) do nothing returning id
    ), targets as (
      select a.*, ${prefix} || a.position::text as ref from accepted a where exists(select 1 from receipt)
    ), logs as (
      insert into syndic_audit_logs(id,building_id,actor_user_id,actor_name,action,summary)
      select ref,id,${owner.userId},${owner.fullName || "Syndic"},
        ${notice ? "create_announcement" : "add_expense"},
        ${title.trim()} || ${notice ? "" : " · " + method + " · "} ||
        case when ${notice} then '' else weight::text || ' · ' || (amount/100.0)::numeric(12,2)::text || ' MAD' end
      from targets where position>0
    ), expenses as (
      insert into syndic_expenses(id,building_id,category,amount,expense_date,description)
      select ref,id,${notice ? "" : category},amount/100.0,${notice ? "" : date},${title.trim()}
      from targets where not ${notice}
    ), announcements as (
      insert into syndic_announcements(id,building_id,title,body,author_name)
      select ref,id,${title.trim()},${notice ? body : ""},${owner.fullName || "Syndic"}
      from targets where ${notice}
    ) select count(*) as n from targets
  `;
  if (Number(result[0].n) !== ids.length) return stale();
  return Response.json({ ok: true, count: ids.length });
}
