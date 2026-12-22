# Stage 3 checks: holidays API by household region/division, against the official dates.
import json,urllib.request,urllib.parse,os,sys,subprocess
B=os.environ.get('HZP_BASE','http://127.0.0.1:3091/planner'); M='http://127.0.0.1:9100'
def mtoken(u,p): return json.load(urllib.request.urlopen(urllib.request.Request(M+'/api/auth/token',urllib.parse.urlencode({'username':u,'password':p}).encode())))['access_token']
adm=[l.split(':',1)[1].strip() for l in open('/etc/uplink/homezone-admin.txt') if l.lower().startswith('password')][0]
tu=dict(l.strip().split(':',1) for l in open('/etc/uplink/homezone-planner-testusers.txt') if l.strip() and not l.startswith('#'))
T={'owner':mtoken('admin',adm),'blake':mtoken('planner-test-blake',tu['planner-test-blake'])}
def get(who,path):
    h={'Cookie':'mealie.access_token='+T[who]} if who else {}
    try: r=urllib.request.urlopen(urllib.request.Request(B+path,headers=h)); return r.status,json.load(r)
    except urllib.error.HTTPError as e: return e.code,None
fails=0
def check(name,cond,detail=''):
    global fails; fails+=(not cond); print(('PASS ' if cond else 'FAIL ')+name+(f'  [{detail}]' if detail else ''))
def psql(q): return subprocess.run(['sudo','-u','postgres','psql','-d','homezone_planner','-Atc',q],capture_output=True,text=True,check=True).stdout.strip()
s,b=get('owner','/api/holidays?from=2026-12-20&to=2027-02-15')
names={(h['name'],h['startsOn'],h['endsOn']) for h in b['holidays']}
check('owner household defaults to NSW Eastern', b['region']=='NSW' and b['division']=='E')
for want in [('Christmas Day','2026-12-25','2026-12-25'),('Boxing Day','2026-12-26','2026-12-26'),('Additional Day','2026-12-28','2026-12-28'),("New Year's Day",'2027-01-01','2027-01-01'),('Australia Day','2027-01-26','2027-01-26')]:
    check(f'public holiday {want[0]} {want[1]}', want in names)
check('summer school holidays end 2 Feb 2027 (Eastern students back 3 Feb)', ('School holidays','2026-12-18','2027-02-02') in names)
check('no Western dates shown to an Eastern household', ('School holidays','2026-12-18','2027-02-09') not in names)
check('Bank Holiday not shown', not any(n=='Bank Holiday' for n,_,_ in names))
hh=get('blake','/api/members')
blake_hh=psql("select 1")  # connectivity
bid=json.load(urllib.request.urlopen(urllib.request.Request(M+'/api/users/self',headers={'Authorization':'Bearer '+T['blake']})))['householdId']
psql(f"insert into household_settings (household_id, region, division) values ('{bid}','NSW','W') on conflict (household_id) do update set division='W'")
try:
    s,b=get('blake','/api/holidays?from=2026-12-20&to=2027-02-15')
    check('Western household gets Western summer (back 10 Feb)', b['division']=='W' and any(h['endsOn']=='2027-02-09' and h['kind']=='school' for h in b['holidays']))
finally:
    psql(f"delete from household_settings where household_id='{bid}'")
s,b=get('owner','/api/holidays?from=2027-04-01&to=2027-05-05'); n={(h['name'],h['startsOn'],h['endsOn']) for h in b['holidays']}
check('autumn 2027: holidays 12-28 Apr, Anzac Day + Additional Day 26 Apr', ('School holidays','2027-04-12','2027-04-28') in n and ('Anzac Day','2027-04-25','2027-04-25') in n and ('Additional Day','2027-04-26','2027-04-26') in n)
check('not signed in refused (401)', get(None,'/api/holidays?from=2027-01-01&to=2027-01-31')[0]==401)
check('range over 100 days refused (400)', get('owner','/api/holidays?from=2027-01-01&to=2027-06-01')[0]==400)
sys.exit(1 if fails else 0)
