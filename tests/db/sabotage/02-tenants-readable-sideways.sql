drop policy tenants_read on tenants; create policy tenants_read on tenants for select to app_runtime using (true);
