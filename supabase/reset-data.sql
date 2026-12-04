-- Auto Business Dashboard: delete ALL business records and start from an empty book.
--
-- Paste into Supabase -> SQL Editor -> New query, and click Run.
-- THIS CANNOT BE UNDONE. Export anything you want to keep first (Reports -> export).
--
-- Deleted: vehicles, containers, purchases, expenses, investments, sales, payments,
--          buyers, suppliers, document records, vehicle status history, audit log,
--          and the code counters (so new IDs start again at VEH-0001, CONT-0001, ...).
-- Kept:    the owner login and profile, business settings, currencies, vehicle statuses,
--          expense categories and other lists.
--
-- Uploaded document FILES live in Supabase Storage, which SQL may not delete.
-- Empty them in Supabase -> Storage -> "documents" bucket -> select all -> Delete.
--
-- Local mode (no Supabase): stop the app and delete the .data/pglite folder and
-- .data/pglite-snapshot.tar.gz (and .data/uploads for files) instead.

begin;

truncate table
  payments,
  sales,
  expenses,
  vehicle_purchases,
  investments,
  vehicle_status_history,
  vehicles,
  containers,
  buyers,
  suppliers,
  documents,
  audit_logs,
  code_counters
restart identity;

commit;

-- Check: every count should be 0.
select 'vehicles' as table_name, count(*) from vehicles
union all select 'containers', count(*) from containers
union all select 'purchases', count(*) from vehicle_purchases
union all select 'expenses', count(*) from expenses
union all select 'investments', count(*) from investments
union all select 'sales', count(*) from sales
union all select 'payments', count(*) from payments
union all select 'buyers', count(*) from buyers
union all select 'suppliers', count(*) from suppliers
union all select 'documents', count(*) from documents;
