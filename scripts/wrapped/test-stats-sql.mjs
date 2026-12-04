#!/usr/bin/env node
/**
 * Checks wrapped_2026_stats() against fixture rows in an in-memory Postgres
 * (PGlite) — including budget-paid EMIs, reversals, malformed legacy logs and
 * an offline-queued Dec 31 spend. Not wired into CI (PGlite is not a project
 * dependency). Run from any folder that has @electric-sql/pglite installed:
 *   PGLITE_DIR=/path/with/node_modules node scripts/wrapped/test-stats-sql.mjs
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(path.join(process.env.PGLITE_DIR ?? process.cwd(), "noop.js"));
const { PGlite } = await import(require.resolve("@electric-sql/pglite"));
const MIGRATION = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../supabase/migrations/20261204000000_wrapped_2026.sql");

const db = new PGlite();
const U = "11111111-1111-1111-1111-111111111111";
const D1 = "22222222-2222-2222-2222-222222222222"; // paid directly from the debt page
const D2 = "44444444-4444-4444-4444-444444444444"; // paid via an EMI budget item
await db.exec(`
create role authenticated; create role anon;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select '${U}'::uuid $$;
create table profiles(id uuid primary key, created_at timestamptz, currency text);
create table budgets(id uuid primary key default gen_random_uuid(), user_id uuid, period_start date, period_end date);
create table categories(id uuid primary key default gen_random_uuid(), budget_id uuid, user_id uuid, name text);
create table budget_items(id uuid primary key default gen_random_uuid(), category_id uuid, user_id uuid, planned_amount numeric, actual_amount numeric, link_type text, link_id uuid);
create table sms_transactions(id uuid primary key default gen_random_uuid(), user_id uuid, source text, status text, occurred_at timestamptz, created_at timestamptz);
create table activity_logs(id uuid primary key default gen_random_uuid(), user_id uuid, action_type text, metadata jsonb, created_at timestamptz);
create table debts(id uuid primary key default gen_random_uuid(), user_id uuid, type text, principal numeric, total_repayable numeric, total_paid numeric, is_closed boolean default false, created_at timestamptz);
create table assets(id uuid primary key default gen_random_uuid(), user_id uuid, is_goal boolean, achieved_at timestamptz);
create table net_worth_snapshots(id uuid primary key default gen_random_uuid(), user_id uuid, net_worth numeric, snapshot_date date);
insert into auth.users values ('${U}');
insert into profiles values ('${U}', '2026-01-10', 'INR');
`);
await db.exec(fs.readFileSync(MIGRATION, "utf8"));

const cycles = [
  ["2026-01-01","2026-01-31",100,90],["2026-02-01","2026-02-28",100,100],["2026-03-01","2026-03-31",100,150],
  ["2026-04-01","2026-04-30",100,50],["2026-05-01","2026-05-31",100,80],["2026-06-01","2026-06-30",100,10],
  ["2026-07-01","2026-07-31",100,0],["2026-12-01","2099-12-31",100,5],
];
let firstCategory;
for (const [s,e,p,a] of cycles) {
  const b = (await db.query(`insert into budgets(user_id,period_start,period_end) values ($1,$2,$3) returning id`,[U,s,e])).rows[0].id;
  const c = (await db.query(`insert into categories(budget_id,user_id,name) values ($1,$2,'Food') returning id`,[b,U])).rows[0].id;
  firstCategory ??= c;
  await db.query(`insert into budget_items(category_id,user_id,planned_amount,actual_amount) values ($1,$2,$3,$4)`,[c,U,p,a]);
  await db.query(`insert into budget_items(category_id,user_id,planned_amount,actual_amount,link_type) values ($1,$2,10,500,'asset')`,[c,U]);
}
// EMI budget item linked to D2: 300 paid through the budget in 2026 (no debt_payment_made log)
await db.query(`insert into budget_items(category_id,user_id,planned_amount,actual_amount,link_type,link_id) values ($1,$2,300,300,'debt',$3)`,[firstCategory,U,D2]);
await db.exec(`
insert into sms_transactions(user_id,source,status,occurred_at,created_at) values
 ('${U}','sms','categorized','2026-03-01','2026-03-01'),('${U}','sms','pending','2026-03-02','2026-03-02'),
 ('${U}','sms','ignored','2026-03-03','2026-03-03'),('${U}','manual','categorized','2026-03-04','2026-03-04'),
 ('${U}','sms','categorized','2025-12-31','2025-12-31'),
 ('${U}','sms','categorized','2026-12-31 20:00+00','2027-01-02');  -- queued offline over new year: still 2026
insert into debts(id,user_id,type,principal,total_repayable,total_paid,created_at) values
 ('${D1}','${U}','external',1000,1000,700,'2026-02-01'),
 ('${D2}','${U}','internal',1200,1200,500,'2026-01-05'),
 ('33333333-3333-3333-3333-333333333333','${U}','lent',500,500,0,'2026-02-01');
insert into activity_logs(user_id,action_type,metadata,created_at) values
 ('${U}','debt_payment_made','{"debtId":"${D1}","amount":100,"totalPaid":600}','2026-04-01'),
 ('${U}','debt_payment_made','{"debtId":"${D1}","amount":150,"totalPaid":750}','2026-05-01'),
 ('${U}','debt_payment_reversed','{"debtId":"${D1}","amount":50,"totalPaid":700}','2026-05-02'),
 ('${U}','debt_payment_made','{"debtId":"not-a-uuid","amount":"oops"}','2026-05-03');  -- legacy junk must not break
insert into assets(user_id,is_goal,achieved_at) values ('${U}',true,'2026-06-01'),('${U}',true,null),('${U}',false,'2026-06-01');
insert into net_worth_snapshots(user_id,net_worth,snapshot_date) values
 ('${U}',100,'2026-01-15'),('${U}',1000,'2026-03-01'),('${U}',1210,'2026-09-01');
`);
const r = (await db.query(`select wrapped_2026_stats() as s`)).rows[0].s;
// D1: paid in 2026 = 100+150-50 = 200; before = 700-200 = 500; owed at start = 500.
// D2: paid in 2026 = 300 (budget EMI); before = 500-300 = 200; owed at start = 1000.
const expect = {
  cycles_total: 6, cycles_on_plan: 5, best_run_len: 3, sms_logged: 3, spends_tracked: 4, goals_reached: 1,
  nw_base: 1000, nw_last: 1210, nw_span_days: 184, debt_paid_2026: 500, debt_owed_base: 1500,
};
let bad = 0;
for (const [k, v] of Object.entries(expect)) if (Number(r[k]) !== v) { console.log("MISMATCH", k, r[k], "want", v); bad++; }
console.log(bad ? `FAIL ${bad}` : "PASS");
process.exit(bad ? 1 : 0);
