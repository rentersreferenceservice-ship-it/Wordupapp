-- Tolls: a default amount per student for the trip there and the drive
-- home, and the toll actually logged with each mileage entry.
alter table students add column if not exists default_tolls numeric;
alter table students add column if not exists home_tolls numeric;
alter table mileage_log add column if not exists tolls numeric not null default 0;
