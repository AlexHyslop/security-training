grant select on auth_events to app_runtime; create policy p on auth_events for select to app_runtime using (true);
