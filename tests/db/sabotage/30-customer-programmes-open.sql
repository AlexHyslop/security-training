drop policy customer_programmes_all on customer_programmes; create policy customer_programmes_all on customer_programmes for all to app_runtime using (true) with check (true);
