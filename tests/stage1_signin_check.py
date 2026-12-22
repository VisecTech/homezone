# Stage 1 checks: sign-in refusal, real login recognised, CSP nonce on every script.
import json,urllib.request,urllib.parse,re,sys
import os; B=os.environ.get('HZP_BASE','http://127.0.0.1:3091/planner')
class NoRedir(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*a,**k): return None
op=urllib.request.build_opener(NoRedir)
def get(path,cookie=None):
    try: r=op.open(urllib.request.Request(B+path,headers={'Cookie':cookie} if cookie else {}))
    except urllib.error.HTTPError as e: r=e
    return r.status if hasattr(r,'status') else r.code, r.headers, (r.read().decode() if r else '')
fails=0
def check(name,cond,detail=''):
    global fails; fails+= (not cond); print(('PASS ' if cond else 'FAIL ')+name+('  '+detail if detail else ''))
pw=[l.split(':',1)[1].strip() for l in open('/etc/uplink/homezone-admin.txt') if l.lower().startswith('password')][0]
tok=json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:9100/api/auth/token',urllib.parse.urlencode({'username':'admin','password':pw}).encode())))['access_token']
for label,c in (('no cookie',None),('fake cookie','mealie.access_token=eyJhbGciOiJIUzI1NiJ9.fake.sig'),('real token, tampered','mealie.access_token='+tok[:-3]+'xyz')):
    s,h,b=get('',c); check(f'{label} -> sign-in', s in (303,307) and h.get('location','').endswith('/planner/signin') and 'data-testid="viewer"' not in b, f'{s} {h.get("location")}')
s,h,_=get('/signin'); check('signin -> Mealie /login', s==303 and h.get('location')=='/login', f'{s} {h.get("location")}')
s,h,b=get('','mealie.access_token='+tok)
m=re.search(r'data-testid="viewer">(.*?)</p>',b); who=re.sub('<!-- -->','',m.group(1)) if m else ''
me=json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:9100/api/users/self',headers={'Authorization':'Bearer '+tok})))
want=f"Signed in as {me['fullName'].split()[0]} · household {me['household']}"
check('real login recognised as Mealie says', s==200 and who==want, f'{who!r} vs {want!r}')
n=re.search(r"'nonce-([^']+)'",h.get('content-security-policy',''))
tags=re.findall(r'<script\b[^>]*>',b)
bad=[t for t in tags if not n or f'nonce="{n.group(1)}"' not in t]
check('home page has CSP nonce', bool(n))
check('every script carries this page\'s nonce', bool(tags) and not bad, f'{len(tags)} scripts, {len(bad)} without')
s,h,b=get('/api/health'); check('health 200 ok', s==200 and json.loads(b).get('ok') is True, b)
sys.exit(1 if fails else 0)
