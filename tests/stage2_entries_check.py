# Stage 2 checks: entries, creator-only edits, household isolation, origin guard, validation.
import json,urllib.request,urllib.parse,os,sys
B=os.environ.get('HZP_BASE','http://127.0.0.1:3091/planner'); ORIGIN=os.environ.get('HZP_ORIGIN','https://homezone.uplink.net.au')
M='http://127.0.0.1:9100'
def mtoken(u,p): return json.load(urllib.request.urlopen(urllib.request.Request(M+'/api/auth/token',urllib.parse.urlencode({'username':u,'password':p}).encode())))['access_token']
adm=[l.split(':',1)[1].strip() for l in open('/etc/uplink/homezone-admin.txt') if l.lower().startswith('password')][0]
tu=dict(l.strip().split(':',1) for l in open('/etc/uplink/homezone-planner-testusers.txt') if l.strip() and not l.startswith('#'))
T={'owner':mtoken('admin',adm),'alex':mtoken('planner-test-alex',tu['planner-test-alex']),'blake':mtoken('planner-test-blake',tu['planner-test-blake'])}
def req(who,method,path,body=None,origin=ORIGIN,ctype='application/json'):
    h={}
    if who: h['Cookie']='mealie.access_token='+T[who]
    if origin: h['Origin']=origin
    if ctype and body is not None: h['Content-Type']=ctype
    data=(json.dumps(body) if not isinstance(body,str) else body).encode() if body is not None else None
    try: r=urllib.request.urlopen(urllib.request.Request(B+path,method=method,data=data,headers=h))
    except urllib.error.HTTPError as e: r=e
    raw=r.read().decode(); 
    try: js=json.loads(raw) if raw else None
    except ValueError: js=raw
    return (r.status if hasattr(r,'status') and r.status else r.code), js
fails=0
def check(name,cond,detail=''):
    global fails; fails+=(not cond); print(('PASS ' if cond else 'FAIL ')+name+(f'  [{detail}]' if detail else ''))
me=req('owner','GET','/api/members')[1]; owner_id=me['me']
blake_me=req('blake','GET','/api/members')[1]
check('members: owner household lists Test Alex, not Test Blake', any(m['firstName']=='Test' for m in me['members']) and blake_me['me'] not in [m['id'] for m in me['members']])
s,b=req('alex','GET','/api/members')
check('ordinary member (Alex) gets own household list', s==200 and any(m['id']==owner_id for m in b['members']) and blake_me['me'] not in [m['id'] for m in b['members']], f'{s}')
R='?from=2027-03-01&to=2027-03-31'
shift={'kind':'shift','title':'Early shift','personId':owner_id,'startsOn':'2027-03-10','endsOn':'2027-03-10','startTime':'06:00','endTime':'14:30','colour':3,'note':'check-stage2'}
s,b=req('owner','POST','/api/entries',shift); eid=b.get('entry',{}).get('id') if isinstance(b,dict) else None
check('owner creates a shift', s==201 and b['entry']['canEdit'] is True and b['entry']['addedBy']=='HomeZone' and b['entry']['personName']=='HomeZone', f'{s}')
check('shift colour becomes owner default', req('owner','GET','/api/prefs')[1].get('shiftColour')==3)
s,b=req('blake','GET','/api/entries'+R)
check('other household (Blake) sees none of it', s==200 and not any(e['id']==eid for e in b['entries']), f'{len(b.get("entries",[]))} seen')
s,b=req('alex','GET','/api/entries'+R); mine=[e for e in b.get('entries',[]) if e['id']==eid]
check('same household (Alex) sees it, read-only, with "added by"', s==200 and len(mine)==1 and mine[0]['canEdit'] is False and mine[0]['addedBy']=='HomeZone')
check('Alex cannot edit it (403)', req('alex','PATCH',f'/api/entries/{eid}',dict(shift,title='Hijacked'))[0]==403)
check('Alex cannot delete it (403)', req('alex','DELETE',f'/api/entries/{eid}')[0]==403)
check('Blake cannot edit it (404)', req('blake','PATCH',f'/api/entries/{eid}',dict(shift,personId=None,title='Hijacked'))[0]==404)
check('Blake cannot delete it (404)', req('blake','DELETE',f'/api/entries/{eid}')[0]==404)
check('Blake cannot assign an entry to someone in another household (400)', req('blake','POST','/api/entries',shift)[0]==400)
check('change from another uplink.net.au site refused (403)', req('owner','POST','/api/entries',shift,origin='https://evil.uplink.net.au')[0]==403)
check('change with no Origin refused (403)', req('owner','DELETE',f'/api/entries/{eid}',origin=None)[0]==403)
check('form-encoded change refused (415)', req('owner','POST','/api/entries','kind=shift',ctype='application/x-www-form-urlencoded')[0]==415)
check('not signed in refused (401)', req(None,'GET','/api/entries'+R)[0]==401)
for label,bad in (('end before start',dict(shift,endsOn='2027-03-09')),('title too long',dict(shift,title='x'*81)),('colour 9',dict(shift,colour=9)),('bad date',dict(shift,startsOn='2027-02-30')),('one time only',dict(shift,endTime=None))):
    check(f'rejects {label} (400)', req('owner','POST','/api/entries',bad)[0]==400)
for label,bad in (('NUL in title',dict(shift,title='a\u0000b')),('year 0000',dict(shift,startsOn='0000-01-01',endsOn='0000-01-01')),('NUL in note',dict(shift,note='x\u0000'))):
    check(f'rejects {label} (400, not 500)', req('owner','POST','/api/entries',bad)[0]==400)
check('range over 100 days refused (400)', req('owner','GET','/api/entries?from=2027-01-01&to=2027-06-01')[0]==400)
s,b=req('alex','GET','/api/entries'+R)
check('entry unchanged after refused edits', any(e['id']==eid and e['title']=='Early shift' for e in b['entries']))
s,b=req('owner','PATCH',f'/api/entries/{eid}',dict(shift,title='Late shift',startTime='14:00',endTime='22:30'))
check('owner edits own entry', s==200 and b['entry']['title']=='Late shift' and b['entry']['startTime']=='14:00')
check('owner deletes own entry (204)', req('owner','DELETE',f'/api/entries/{eid}')[0]==204)
check('deleted entry is gone', not any(e['id']==eid for e in req('owner','GET','/api/entries'+R)[1]['entries']))
sys.exit(1 if fails else 0)
