-- Flip books: the lesson a book goes with (shown on that lesson and its transcripts).
alter table books add column if not exists lesson_id uuid;
