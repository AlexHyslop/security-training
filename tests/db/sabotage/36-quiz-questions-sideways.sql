drop policy quiz_questions_read on quiz_questions; create policy quiz_questions_read on quiz_questions for select to app_runtime using (true);
