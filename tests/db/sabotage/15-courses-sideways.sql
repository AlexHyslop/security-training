drop policy courses_read on courses; create policy courses_read on courses for select to app_runtime using (true);
