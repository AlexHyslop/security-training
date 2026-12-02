drop policy settings_read on settings; create policy settings_read on settings for select to app_runtime using (app.can_see(tenant_id));
