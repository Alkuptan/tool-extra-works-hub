-- "Download a full copy" also carries the contractor invoices saved for a
-- month (0081, plan 079): two more sheets. The function of 0029 again, whole,
-- with the two tables added; everything else in it is unchanged.

create or replace function public.admin_backup_csv_raw(p_table text)
returns public."text/csv"
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_cols text[];
  v_rows jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can download a full copy.' using errcode = '42501';
  end if;

  if p_table = 'progress' then
    v_cols := array['case_ref', 'unit_code', 'week_start', 'poc', 'entered_at', 'entered_by', 'source', 'reason'];
    select jsonb_agg(to_jsonb(x) order by x.case_ref, x.entered_at) into v_rows from (
      select c.case_ref, c.unit_code, p.week_start, p.poc, p.entered_at, pr.full_name as entered_by, p.source, p.reason
      from poc_updates p join cases c on c.id = p.case_id left join profiles pr on pr.id = p.entered_by) x;

  elsif p_table = 'assignments' then
    v_cols := array['case_ref', 'unit_code', 'pm', 'assignment_type', 'from_date', 'to_date', 'inferred', 'note'];
    select jsonb_agg(to_jsonb(x) order by x.case_ref, x.from_date) into v_rows from (
      select c.case_ref, c.unit_code, pm.name as pm, a.assignment_type, a.from_date, a.to_date, a.inferred, a.note
      from assignments a join cases c on c.id = a.case_id join project_managers pm on pm.id = a.pm_id) x;

  elsif p_table = 'changes' then
    v_cols := array['changed_at', 'changed_by', 'table_name', 'record', 'field', 'old_value', 'new_value', 'note'];
    select jsonb_agg(to_jsonb(x) order by x.changed_at) into v_rows from (
      select l.changed_at, pr.full_name as changed_by, l.table_name,
             coalesce(c.case_ref, u.unit_code, l.record_id::text) as record,
             l.field, l.old_value, l.new_value, l.note
      from change_log l
      left join cases c on l.table_name in ('cases', 'case_financials') and c.id = l.record_id
      left join units u on l.table_name = 'units' and u.id = l.record_id
      left join profiles pr on pr.id = l.changed_by) x;

  elsif p_table = 'unit_log' then
    v_cols := array['logged_on', 'unit_code', 'case_ref', 'kind', 'pm', 'note', 'source', 'removed_at'];
    select jsonb_agg(to_jsonb(x) order by x.logged_on, x.unit_code) into v_rows from (
      select l.logged_on, l.unit_code, c.case_ref, l.kind, pm.name as pm, l.note, l.source, l.removed_at
      from case_log l left join cases c on c.id = l.case_id left join project_managers pm on pm.id = l.pm_id) x;

  elsif p_table = 'requests' then
    v_cols := array['requested_at', 'case_ref', 'unit_code', 'kind', 'status', 'reason', 'requested_by', 'new_date',
                    'finish', 'decided_at', 'decided_by', 'decision_note', 'hold_days', 'planned_before', 'planned_after',
                    'contractual_before', 'contractual_after'];
    select jsonb_agg(to_jsonb(x) order by x.requested_at) into v_rows from (
      select q.requested_at, c.case_ref, c.unit_code, q.kind, q.status, q.reason, rb.full_name as requested_by,
             q.new_date, coalesce(q.approved_finish, q.finish) as finish, q.decided_at, db.full_name as decided_by,
             q.decision_note, q.hold_days, q.planned_before, q.planned_after, q.contractual_before, q.contractual_after
      from case_requests q join cases c on c.id = q.case_id
      left join profiles rb on rb.id = q.requested_by left join profiles db on db.id = q.decided_by) x;

  elsif p_table = 'holds' then
    v_cols := array['case_ref', 'unit_code', 'started_on', 'ended_on', 'shift', 'status_before'];
    select jsonb_agg(to_jsonb(x) order by x.started_on, x.case_ref) into v_rows from (
      select c.case_ref, c.unit_code, h.started_on, h.ended_on, h.shift, h.status_before
      from case_holds h join cases c on c.id = h.case_id) x;

  elsif p_table = 'agreements' then
    v_cols := array['finance_system', 'agreement_id', 'invoice_id', 'case_ref', 'quotation_id', 'subcontract_serial',
                    'subcontractor', 'engineer', 'period_days', 'agreement_date', 'currency', 'rate', 'total'];
    select jsonb_agg(to_jsonb(x) order by x.finance_system, x.agreement_id) into v_rows from (
      select a.finance_system, a.agreement_id, a.invoice_id, c.case_ref, a.quotation_id, a.subcontract_serial,
             a.subcontractor, a.engineer, a.period_days, a.agreement_date, a.currency, a.rate, a.total
      from agreements a left join cases c on c.id = a.case_id) x;

  elsif p_table = 'case_extras' then
    -- what the cases sheet of the feed leaves out: the client, typed notes and admin-only money
    v_cols := array['case_ref', 'client_name', 'client_email', 'notes', 'action_required', 'contractual_duration_days',
                    'duration_days', 'dry_cost_egp', 'dry_cost_source', 'placeholder_invoice_number', 'in_igouna_report',
                    'overridden_fields'];
    select jsonb_agg(to_jsonb(x) order by x.case_ref) into v_rows from (
      select c.case_ref, c.client_name, c.client_email, c.notes, c.action_required, c.contractual_duration_days,
             c.duration_days, f.dry_cost_egp, f.dry_cost_source, c.placeholder_invoice_number, c.in_igouna_report,
             array_to_string(c.overridden_fields, '; ') as overridden_fields
      from cases c left join case_financials f on f.case_id = c.id) x;

  elsif p_table = 'people' then
    v_cols := array['pm', 'team', 'team_leader', 'team_leader_email', 'work_email', 'is_active', 'login_email'];
    select jsonb_agg(to_jsonb(x) order by x.pm) into v_rows from (
      select pm.name as pm, pm.team, t.leader_name as team_leader, t.leader_email as team_leader_email,
             pm.work_email, pm.is_active, pr.email as login_email
      from project_managers pm
      left join teams t on lower(btrim(t.name)) = lower(btrim(pm.team))
      left join profiles pr on pr.id = pm.profile_id) x;

  elsif p_table = 'unit_clients' then
    v_cols := array['unit_code', 'client_name', 'client_emails'];
    select jsonb_agg(to_jsonb(x) order by x.unit_code) into v_rows from (
      select u.unit_code, u.client_name, u.client_emails from units u
      where u.client_name is not null or u.client_emails is not null) x;

  elsif p_table = 'saved_invoices' then
    -- the contractor invoices kept for a month (0081): one row per month, system and contractor
    v_cols := array['month', 'finance_system', 'contractor', 'file_name', 'lines_in_file', 'lines_kept',
                    'invoice_claimed_egp', 'invoice_approved_egp', 'revenue_approved_egp', 'revenue_pm_egp',
                    'saved_by', 'saved_at'];
    select jsonb_agg(to_jsonb(x) order by x.month, x.finance_system, x.contractor) into v_rows from (
      select i.month, i.finance_system, i.contractor, i.file_name, i.lines_read as lines_in_file, i.lines_kept,
             i.invoice_claimed as invoice_claimed_egp, i.invoice_approved as invoice_approved_egp,
             i.revenue_approved as revenue_approved_egp, i.revenue_pm as revenue_pm_egp,
             pr.full_name as saved_by, i.saved_at
      from contractor_invoices i left join profiles pr on pr.id = i.saved_by) x;

  elsif p_table = 'saved_invoice_lines' then
    -- their lines, with the total the admin approved (empty: the contractor's own total stands)
    v_cols := array['month', 'finance_system', 'contractor', 'tab', 'serial', 'unit', 'works', 'value_egp',
                    'before_pct', 'this_month_pct', 'total_pct', 'claim_egp', 'approved_total_pct'];
    select jsonb_agg(to_jsonb(x) order by x.month, x.finance_system, x.contractor, x.line_no) into v_rows from (
      select i.month, i.finance_system, i.contractor, l.line ->> 'tab' as tab, l.line ->> 'serial' as serial,
             l.line ->> 'unit' as unit, l.line ->> 'works' as works, l.line -> 'value' as value_egp,
             l.line -> 'before' as before_pct, l.line -> 'month' as this_month_pct, l.line -> 'total' as total_pct,
             l.line -> 'claim' as claim_egp, nullif(l.line -> 'approved', 'null'::jsonb) as approved_total_pct,
             l.line_no
      from contractor_invoices i
      cross join lateral jsonb_array_elements(i.lines) with ordinality as l (line, line_no)) x;

  else
    raise exception 'Unknown table.' using errcode = 'P0002';
  end if;
  return public.rows_to_csv(v_cols, v_rows);
end $$;

revoke execute on function public.admin_backup_csv_raw(text) from public, anon;
grant execute on function public.admin_backup_csv_raw(text) to authenticated;
