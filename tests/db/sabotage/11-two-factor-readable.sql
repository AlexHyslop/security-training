grant select on two_factors to app_runtime; create policy p on two_factors for select to app_runtime using (true);
