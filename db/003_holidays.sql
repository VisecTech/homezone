-- Stage 3: public + school holidays, loaded from reviewed files in db/holidays/ (never fetched live).
create table holidays (
  id         bigserial primary key,
  region     text not null check (region ~ '^[A-Z]{2,3}$'),
  kind       text not null check (kind in ('public', 'school')),
  division   text check (division in ('E', 'W')),      -- school holidays only (NSW Eastern / Western)
  name       text not null check (char_length(name) between 1 and 80),
  starts_on  date not null,
  ends_on    date not null,
  source     text not null,
  loaded_at  timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 70),
  check ((kind = 'school') = (division is not null))
);
create index holidays_region_dates on holidays (region, starts_on, ends_on);

-- Each household's state and school division. A household with no row uses NSW / Eastern.
create table household_settings (
  household_id uuid primary key,
  region       text not null default 'NSW' check (region ~ '^[A-Z]{2,3}$'),
  division     text not null default 'E' check (division in ('E', 'W')),
  updated_at   timestamptz not null default now()
);
