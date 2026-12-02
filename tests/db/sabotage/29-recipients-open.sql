drop policy campaign_recipients_all on campaign_recipients; create policy campaign_recipients_all on campaign_recipients for all to app_runtime using (true) with check (true);
