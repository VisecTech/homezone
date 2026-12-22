"""Build db/holidays/nsw.json from the two official NSW sources (downloaded by hand, then reviewed).

  python3 -I scripts/build_nsw_holidays.py <nsw.gov.au public-holidays.html> <edu YYYYOutlookCalendar.csv>... > db/holidays/nsw.json

Public holidays: nsw.gov.au/about-nsw/public-holidays (the legal list). Bank Holiday left out (banks only).
School holidays: NSW Department of Education term calendars. Their "School Holidays" rows include staff
development days, so a family's holiday is taken to end the day before students return, per division
(E = Eastern, W = Western). Every derived first-student-day is checked against the calendar's own
"first day for students" rows where they exist. Any disagreement or bad row stops the build.
"""
import csv, datetime as dt, html, json, re, sys

D = dt.date
def die(msg): sys.exit(f'build_nsw_holidays: {msg}')
def dmy(s):
    d, m, y = (int(x) for x in s.strip().split('/'))
    return D(y, m, d)

# ---- public holidays (nsw.gov.au table: Holiday | 2026 | 2027) ----
page = open(sys.argv[1], encoding='utf-8', errors='replace').read()
page = re.sub(r'<(script|style)\b.*?</\1>', '', page, flags=re.S)
public, years = [], []
for row in re.findall(r'<tr\b.*?</tr>', page, flags=re.S):
    cells = [' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', c)).split()) for c in re.findall(r'<t[hd]\b.*?</t[hd]>', row, flags=re.S)]
    if not cells: continue
    if cells[0] == 'Holiday':
        years = [int(c) for c in cells[1:]]; continue
    name = re.sub(r'^\d\s+', '', cells[0])          # strip footnote markers
    if name == 'Bank Holiday': continue                # banks and financial institutions only
    for y, c in zip(years, cells[1:]):
        if c == 'Not applicable': continue
        m = re.fullmatch(r'\w+ (\d{1,2}) (\w+) (\d{4})', c)
        if not m: die(f'unreadable public holiday cell {c!r}')
        d = dt.datetime.strptime(f'{m[1]} {m[2]} {m[3]}', '%d %B %Y').date()
        if d.year != y: die(f'{name}: {c} is not in column year {y}')
        public.append({'kind': 'public', 'division': None, 'name': name, 'startsOn': d.isoformat(), 'endsOn': d.isoformat()})
if len(years) < 2 or len(public) < 20: die(f'public holiday table looks wrong: years={years} rows={len(public)}')
pub_days = {p['startsOn'] for p in public}

# ---- school calendar rows ----
rows = []
for path in sys.argv[2:]:
    for r in csv.DictReader(open(path, encoding='latin-1')):
        subj = r['Subject'].strip()
        s = dmy(r['StartDate']); e = dmy(r['EndDate'])
        if e < s:
            # Known source typo (2026 New Years' Day ends 1/01/2025): only tolerated on single-day events we do not use.
            if subj.startswith('School Holidays') or 'Term' in subj: die(f'{path}: {subj} ends before it starts')
            e = s
        rows.append((subj, s, e))

def sdd(day, div):
    return any(subj.startswith('School Development Day') and s <= day <= e and
               (subj.endswith(f'({div})') or not subj.endswith(')')) for subj, s, e in rows)

def first_student_day(term_start, div):
    # Students return the weekday after the LAST staff development day that applies to their
    # division near the term start (Western staff days come after Eastern ones, so "first
    # non-SDD day" would wrongly send Western students back on an Eastern staff day).
    window = [term_start + dt.timedelta(days=i) for i in range(22)]
    sdds = [d for d in window if sdd(d, div)]
    d = (sdds[-1] + dt.timedelta(days=1)) if sdds else term_start
    while d.weekday() >= 5 or d.isoformat() in pub_days:
        d += dt.timedelta(days=1)
    return d

week1 = sorted({s for subj, s, e in rows if re.match(r'Term \d Week 1 ', subj)})
breaks = sorted((s, e) for subj, s, e in rows if subj == 'School Holidays')
school = []
for div in ('E', 'W'):
    for bs, be in breaks:
        nxt = [w for w in week1 if w > be - dt.timedelta(days=7)]
        if not nxt:
            continue  # following year's calendar not published yet: leave this break out rather than guess
        back = first_student_day(nxt[0], div)
        # cross-check with an explicit "first day for students" row if the calendar has one
        explicit = [s for subj, s, e in rows if subj.startswith('Term') and 'first day for students' in subj
                    and (subj.endswith(f'({div})') or not subj.endswith(')')) and nxt[0] <= s <= nxt[0] + dt.timedelta(days=14)]
        if explicit and explicit[0] != back: die(f'{div}: derived return {back} != calendar {explicit[0]}')
        school.append({'kind': 'school', 'division': div, 'name': 'School holidays',
                       'startsOn': bs.isoformat(), 'endsOn': (back - dt.timedelta(days=1)).isoformat(),
                       'checkedAgainstCalendar': bool(explicit)})

out = {'region': 'NSW',
       'sources': {'public': 'https://www.nsw.gov.au/about-nsw/public-holidays',
                   'school': 'https://education.nsw.gov.au/schooling/calendars'},
       'built': dt.date.today().isoformat(),
       'holidays': sorted(public + school, key=lambda h: (h['startsOn'], h['kind'], h['division'] or ''))}
json.dump(out, sys.stdout, indent=1); print()
