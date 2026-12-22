-- Stage 2: planner entries and each person's default shift colour.
-- household_id / person_id / created_by are Mealie ids (uuid); Mealie stays the source of truth for people.
create table entries (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null,
  kind            text not null check (kind in ('shift', 'leave', 'event')),
  title           text not null check (char_length(title) between 1 and 80),
  person_id       uuid,                       -- null = Everyone in the household
  person_name     text not null default '' check (char_length(person_name) <= 80),
  starts_on       date not null,
  ends_on         date not null,
  start_time      time,
  end_time        time,                       -- may be earlier than start_time: an overnight shift
  colour          smallint not null default 0 check (colour between 0 and 7),
  note            text not null default '' check (char_length(note) <= 500),
  created_by      uuid not null,
  created_by_name text not null check (char_length(created_by_name) <= 80),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 366),
  check ((start_time is null) = (end_time is null))
);
create index entries_household_start on entries (household_id, starts_on);
create index entries_household_end on entries (household_id, ends_on);

create table user_prefs (
  user_id      uuid primary key,
  shift_colour smallint not null default 0 check (shift_colour between 0 and 7),
  updated_at   timestamptz not null default now()
);
