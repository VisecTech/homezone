#!/usr/bin/python3 -I
"""HomeZone Daily Planner holiday check (daily, via homezone-planner-holiday-check.timer).

Fails when:
  1. this year (and, from 1 November, next year) has too few NSW public or Eastern school holidays loaded, or
  2. the official NSW public-holiday page lists dates for a loaded year that differ from what is loaded
     (or the page can no longer be read).
Alerts on transitions only (ok -> fail, fail -> ok) via ntfy. HZ_HOL_CHECK_BREAK=1 forces a failure (labelled TEST).
Fix: rebuild db/holidays/nsw.json with scripts/build_nsw_holidays.py from the official pages, then load-holidays.mjs.
"""
import datetime as dt, html, os, re, subprocess, sys, urllib.request

STATE = '/var/lib/homezone-planner-holiday-check.state'
PAGE = 'https://www.nsw.gov.au/about-nsw/public-holidays'
today = dt.date.today()
problems = []

def q(sql):
    r = subprocess.run(['sudo', '-u', 'postgres', 'psql', '-d', 'homezone_planner', '-At', '-c', sql], capture_output=True, text=True, timeout=30)
    if r.returncode: raise RuntimeError(r.stderr.strip())
    return [l for l in r.stdout.splitlines() if l]

years = [today.year] + ([today.year + 1] if today.month >= 11 else [])
try:
    for y in years:
        pub = int(q(f"select count(*) from holidays where region='NSW' and kind='public' and extract(year from starts_on)={y}")[0])
        sch = int(q(f"select count(*) from holidays where region='NSW' and kind='school' and division='E' and extract(year from ends_on)={y}")[0])
        if pub < 8: problems.append(f'{y}: only {pub} NSW public holidays loaded')
        if sch < 3: problems.append(f'{y}: only {sch} NSW school holiday periods loaded')
    loaded = {}
    for line in q("select extract(year from starts_on)::int, to_char(starts_on,'YYYY-MM-DD') from holidays where region='NSW' and kind='public'"):
        y, d = line.split('|'); loaded.setdefault(int(y), set()).add(d)
except Exception as e:
    problems.append(f'database not readable: {e}'); loaded = {}

try:
    req = urllib.request.Request(PAGE, headers={'User-Agent': 'Mozilla/5.0 HomeZonePlanner-holiday-check'})
    page = urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'replace')
    page = re.sub(r'<(script|style)\b.*?</\1>', '', page, flags=re.S)
    official, cols = {}, []
    for row in re.findall(r'<tr\b.*?</tr>', page, flags=re.S):
        cells = [' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', c)).split()) for c in re.findall(r'<t[hd]\b.*?</t[hd]>', row, flags=re.S)]
        if not cells: continue
        if cells[0] == 'Holiday': cols = [int(c) for c in cells[1:]]; continue
        if re.sub(r'^\d\s+', '', cells[0]) == 'Bank Holiday': continue
        for y, c in zip(cols, cells[1:]):
            m = re.fullmatch(r'\w+ (\d{1,2}) (\w+) (\d{4})', c)
            if m: official.setdefault(y, set()).add(dt.datetime.strptime(f'{m[1]} {m[2]} {m[3]}', '%d %B %Y').date().isoformat())
    if not official: problems.append('official NSW page no longer has a readable holiday table')
    for y, dates in official.items():
        if y in loaded and dates != loaded[y]:
            problems.append(f'{y}: official NSW list differs from loaded (missing {sorted(dates - loaded[y])}, extra {sorted(loaded[y] - dates)})')
except Exception as e:
    problems.append(f'official NSW page not readable: {e}')

test = os.environ.get('HZ_HOL_CHECK_BREAK') == '1'
if test: problems.append('forced failure (HZ_HOL_CHECK_BREAK=1)')
now = 'fail' if problems else 'ok'
prev = open(STATE).read().strip() if os.path.exists(STATE) else 'ok'
print(f'{dt.datetime.now().isoformat(timespec="seconds")} {now}'); [print('  ' + p) for p in problems]
if now != prev:
    env = dict(l.strip().split('=', 1) for l in open('/etc/uplink/ntfy.env') if '=' in l and not l.startswith('#'))
    title = ('TEST - ' if test else '') + ('Daily Planner holiday check FAILED' if problems else 'Daily Planner holiday check recovered')
    body = ('\n'.join(problems) + '\nFix notes: /opt/homezone/REVERT.txt (Daily Planner section)') if problems else 'Holiday data is loaded and matches the official NSW list again.'
    req = urllib.request.Request(env['NTFY_URL'].strip('"'), data=body.encode(), method='POST',
                                 headers={'Authorization': 'Bearer ' + env['NTFY_TOKEN'].strip('"'), 'Title': title,
                                          'Priority': 'high' if problems else 'default', 'Tags': 'calendar'})
    try:
        urllib.request.urlopen(req, timeout=20)
        open(STATE, 'w').write(now)   # only remembered once the alert is out, so a failed send retries next run
        print(f'  alert sent: {title}')
    except Exception as e:
        print(f'  ALERT NOT SENT ({e}); will retry next run'); sys.exit(1)
sys.exit(1 if problems else 0)
