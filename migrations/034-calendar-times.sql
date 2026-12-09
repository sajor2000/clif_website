-- Start time and length for calendar events, so a meeting can be downloaded as an
-- invite (.ics). start_time is 24-hour "HH:MM" in US Central (America/Chicago);
-- see src/lib/ics.ts. Events without one still list, but offer no invite.
--
-- Also moves "clifpy package development" from Mondays to Fridays: a recurring
-- event repeats on the weekday of its event_date, so that date becomes a Friday.
--
-- Apply once:  node --env-file=.env scripts/apply-migration.mjs migrations/034-calendar-times.sql
ALTER TABLE calendar_events ADD COLUMN start_time TEXT;
ALTER TABLE calendar_events ADD COLUMN duration_minutes INTEGER;

UPDATE calendar_events SET start_time = '14:00', duration_minutes = 60 WHERE title = 'CLIF WG Meeting';
UPDATE calendar_events SET start_time = '11:00', duration_minutes = 60, event_date = '2026-12-04'
  WHERE title = 'clifpy package development';
