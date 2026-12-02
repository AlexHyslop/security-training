drop policy tenants_insert on tenants; create policy tenants_insert on tenants for insert to app_runtime with check (false);
