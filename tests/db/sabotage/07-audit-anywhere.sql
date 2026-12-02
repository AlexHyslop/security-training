drop policy audit_log_insert on audit_log; create policy audit_log_insert on audit_log for insert to app_runtime with check (true);
