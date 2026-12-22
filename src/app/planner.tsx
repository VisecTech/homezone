'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addDays, addMonths, dayMonth, dayNum, diffDays, dow, inRange, longDay, monthGrid, monthStart,
  monthYear, shortDay, todayLocal, weekLabel, weekStart, type Ymd,
} from '@/lib/dates'

// ---------- types from the API ----------
type Kind = 'shift' | 'leave' | 'event'
type Entry = {
  id: string; kind: Kind; title: string; personId: string | null; personName: string
  startsOn: Ymd; endsOn: Ymd; startTime: string | null; endTime: string | null
  colour: number; note: string; addedBy: string; addedAt: string; canEdit: boolean
}
type Holiday = { kind: 'public' | 'school'; name: string; startsOn: Ymd; endsOn: Ymd }
type Member = { id: string; firstName: string; colour: number; hasColour: boolean }
type Cat = 'public' | 'school' | 'shift' | 'leave' | 'event'
type Theme = 'system' | 'light' | 'dark'
type View = 'week' | 'month'

export type PlannerProps = { firstName: string; household: string; initialTheme: Theme }

const SWATCHES = ['Blue', 'Teal', 'Green', 'Amber', 'Orange', 'Red', 'Pink', 'Purple']
const KIND_LABEL: Record<Kind, string> = { shift: 'Work shift', leave: 'Holiday / leave', event: 'Event' }
const CATS: { id: Cat; label: string; cls: string }[] = [
  { id: 'public', label: 'Public holidays', cls: 'k-public' },
  { id: 'school', label: 'School holidays', cls: 'k-school' },
  { id: 'shift', label: 'Work shifts', cls: 'chip-shift' },
  { id: 'leave', label: 'Holidays & leave', cls: 'k-leave' },
  { id: 'event', label: 'Events', cls: 'k-event' },
]
const LINKS = [
  { href: '/g/home', label: 'Recipes', short: 'Recipes' },
  { href: '/household/mealplan/planner/view', label: 'Meal Planner', short: 'Meals' },
  { href: '/planner', label: 'Daily Planner', short: 'Planner', current: true },
  { href: '/shopping-lists', label: 'Shopping lists', short: 'Shopping' },
]

// ---------- small helpers ----------
const api = (path: string) => `/planner/api${path}`
async function send(method: string, path: string, body?: unknown) {
  const res = await fetch(api(path), {
    method, credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 401) { window.location.href = '/login'; throw new Error('Signed out') }
  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) throw new Error((data && typeof data.error === 'string' && data.error) || `Something went wrong (${res.status})`)
  return data
}
const timeText = (e: Entry) => (e.startTime ? `${e.startTime} – ${e.endTime}` : e.kind === 'leave' ? '' : 'All day')
const entryCls = (e: Entry) => (e.kind === 'shift' ? `tint-${e.colour}` : `k-${e.kind}`)
const dotCls = (e: Entry) => (e.kind === 'shift' ? `dot-${e.colour}` : `d-${e.kind}`)
const initial = (name: string) => (name === 'Everyone' ? '★' : (name.trim()[0] ?? '?').toUpperCase())
function whenText(e: Entry) {
  const days = e.startsOn === e.endsOn ? shortDay(e.startsOn) : `${shortDay(e.startsOn)} to ${shortDay(e.endsOn)}`
  return e.startTime ? `${days} · ${e.startTime} – ${e.endTime}` : days
}
const addedAtText = (iso: string) =>
  new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

function Avatar({ name, colour, small }: { name: string; colour: number | null; small?: boolean }) {
  const cls = colour === null ? 'av-all' : `sw-${colour}`
  return <span aria-hidden="true" className={`av ${small ? 'av-sm' : ''} ${cls}`}>{initial(name)}</span>
}
const Lock = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
)
const House = ({ size = 26 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
  </svg>
)
const NAV_ICONS: Record<string, React.ReactNode> = {
  Recipes: <path d="M4 19V5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2zM8 7h6M8 11h6" />,
  Meals: <><path d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10" /><path d="M17 3c-2 2-2 6 0 8v10" /></>,
  Planner: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  Shopping: <><path d="M6 6h15l-2 9H8L6 3H3" /><circle cx="9" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></>,
}

// ---------- main ----------
export default function Planner({ firstName, household, initialTheme }: PlannerProps) {
  const [today, setToday] = useState<Ymd>(() => todayLocal())
  const [view, setView] = useState<View>('week')
  const [anchor, setAnchor] = useState<Ymd>(today)
  const [selected, setSelected] = useState<Ymd>(today)
  const [entries, setEntries] = useState<Entry[]>([])
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [me, setMe] = useState<string>('')
  const [hidden, setHidden] = useState<Set<Cat>>(new Set())
  const [detail, setDetail] = useState<Entry | Holiday | null>(null)
  const [form, setForm] = useState<{ entry: Entry | null; date: Ymd } | null>(null)
  const [theme, setThemeState] = useState<Theme>(initialTheme)
  const [menu, setMenu] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // The day can roll over while the app stays open on a phone.
  useEffect(() => {
    const t = setInterval(() => setToday(todayLocal()), 60_000)
    return () => clearInterval(t)
  }, [])

  const range = useMemo(() => {
    if (view === 'week') { const s = weekStart(anchor); return { from: s, to: addDays(s, 6) } }
    const g = monthGrid(anchor); return { from: g[0], to: g[41] }
  }, [view, anchor])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const q = `?from=${range.from}&to=${range.to}`
      const [e, h] = await Promise.all([send('GET', `/entries${q}`), send('GET', `/holidays${q}`)])
      setEntries(e.entries); setHolidays(h.holidays); setError('')
    } catch (err) { setError((err as Error).message) } finally { setLoading(false) }
  }, [range.from, range.to])
  useEffect(() => { load() }, [load])

  const loadMembers = useCallback(async () => {
    try { const m = await send('GET', '/members'); setMembers(m.members); setMe(m.me) } catch (err) { setError((err as Error).message) }
  }, [])
  useEffect(() => { loadMembers() }, [loadMembers])

  const setTheme = (t: Theme) => {
    setThemeState(t)
    if (t === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = t
    document.cookie = `hzp_theme=${t}; path=/planner; max-age=31536000; samesite=lax; secure`
  }

  const colourOf = (personId: string | null) => (personId === null ? null : members.find((m) => m.id === personId)?.colour ?? 4)
  const visible = entries.filter((e) => !hidden.has(e.kind))
  const visHol = holidays.filter((h) => !hidden.has(h.kind))
  const onDay = (d: Ymd) => ({
    hol: visHol.filter((h) => inRange(d, h.startsOn, h.endsOn)),
    items: visible.filter((e) => inRange(d, e.startsOn, e.endsOn)),
  })
  const dayTag = (d: Ymd) => {
    if (d === today) return 'Today'
    return holidays.some((h) => h.kind === 'public' && inRange(d, h.startsOn, h.endsOn)) ? 'Public holiday' : ''
  }
  const step = (n: number) => {
    const next = view === 'week' ? addDays(anchor, 7 * n) : addMonths(anchor, n)
    setAnchor(next); setSelected(view === 'week' ? weekStart(next) : monthStart(next))
  }
  const goToday = () => { setAnchor(today); setSelected(today) }
  const toggleCat = (c: Cat) => setHidden((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n })
  const label = view === 'week' ? weekLabel(weekStart(anchor)) : monthYear(anchor)
  const openAdd = (date?: Ymd) => setForm({ entry: null, date: date ?? (inRange(today, range.from, range.to) ? today : range.from) })

  const onSaved = async () => { setForm(null); setDetail(null); await Promise.all([load(), loadMembers()]) }
  const onDelete = async (e: Entry) => {
    try { await send('DELETE', `/entries/${e.id}`); setDetail(null); await load() } catch (err) { setError((err as Error).message) }
  }

  // ----- week (desktop) -----
  const weekDays = view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(range.from, i)) : []
  const spans = view === 'week'
    ? [
        ...visHol.map((h) => ({ key: `h-${h.kind}-${h.startsOn}-${h.name}`, label: h.name, cls: `k-${h.kind}`, s: h.startsOn, e: h.endsOn, open: () => setDetail(h) })),
        ...visible.filter((e) => e.startsOn !== e.endsOn).map((e) => ({ key: e.id, label: `${e.title} · ${e.personName}`, cls: entryCls(e), s: e.startsOn, e: e.endsOn, open: () => setDetail(e) })),
      ].map((b) => ({ ...b, gs: Math.max(1, diffDays(range.from, b.s) + 1), ge: Math.min(8, diffDays(range.from, b.e) + 2) }))
    : []
  const singleOn = (d: Ymd) => visible.filter((e) => e.startsOn === e.endsOn && e.startsOn === d)

  const themeSeg = (
    <div className="seg" role="group" aria-label="Theme">
      {(['system', 'light', 'dark'] as Theme[]).map((t) => (
        <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
      ))}
    </div>
  )
  const viewSeg = (
    <div className="seg" role="group" aria-label="View">
      <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>Week</button>
      <button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>Month</button>
    </div>
  )

  return (
    <>
      {/* ================= DESKTOP ================= */}
      <p className="sr" data-testid="viewer">Signed in as {firstName} · household {household}</p>
      <div className="desk">
        <header className="hdr">
          <a className="brand" href="/g/home"><House />HomeZone</a>
          <nav aria-label="HomeZone">
            {LINKS.map((l) => <a key={l.href} href={l.href} aria-current={l.current ? 'page' : undefined}>{l.label}</a>)}
          </nav>
          <div className="hdr-right">
            {themeSeg}
            <span>{household}</span>
            <span className="me" aria-hidden="true">{initial(firstName)}</span>
          </div>
        </header>
        <main className="main">
          <div className="toolbar">
            <h1>Daily Planner</h1>
            <div className="nav3">
              <button type="button" className="btn btn-icon" aria-label={`Previous ${view}`} onClick={() => step(-1)}>‹</button>
              <button type="button" className="btn" onClick={goToday}>Today</button>
              <button type="button" className="btn btn-icon" aria-label={`Next ${view}`} onClick={() => step(1)}>›</button>
            </div>
            <div className="range" aria-live="polite">{label}</div>
            <div className="grow" />
            {viewSeg}
            <button type="button" className="btn btn-primary" onClick={() => openAdd()}>+ Add entry</button>
          </div>
          <div className="legend">
            <span className="muted">Show:</span>
            {CATS.map((c) => (
              <button key={c.id} type="button" className={`chip ${c.cls}`} aria-pressed={!hidden.has(c.id)} onClick={() => toggleCat(c.id)}>{c.label}</button>
            ))}
            <span className="grow" />
            {members.length > 0 && <span className="muted">People:</span>}
            {members.map((m) => <span key={m.id} className="person"><Avatar name={m.firstName} colour={m.colour} />{m.firstName}</span>)}
          </div>
          {error && <div className="error" role="alert">{error}</div>}

          {view === 'week' ? (
            <div className="board" aria-busy={loading}>
              <div className="board-in">
                <div className="g7">
                  {weekDays.map((d) => (
                    <div key={d} className={`dhead ${d === today ? 'is-today' : ''}`}>
                      <span className="dw">{dow(d)}</span><span className="dn">{dayNum(d)}</span><span className="tag">{dayTag(d)}</span>
                    </div>
                  ))}
                </div>
                <div className="g7 bars">
                  {spans.length === 0 && <span className="bars-empty gs-1 ge-8">No holidays or multi-day plans this week</span>}
                  {spans.map((b) => (
                    <button key={b.key} type="button" className={`bar ${b.cls} gs-${b.gs} ge-${b.ge}`} onClick={b.open}>{b.label}</button>
                  ))}
                </div>
                <div className="g7 cols">
                  {weekDays.map((d) => (
                    <div key={d} className={`col ${d === today ? 'is-today-col' : ''}`}>
                      {singleOn(d).map((e) => (
                        <button key={e.id} type="button" className={`item ${entryCls(e)}`} onClick={() => setDetail(e)}>
                          <b>{e.title}</b>
                          <span className="sub"><Avatar small name={e.personName} colour={colourOf(e.personId)} />{e.personName}{timeText(e) && ` · ${timeText(e)}`}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="board" aria-busy={loading}>
              <div className="board-in">
                <div className="g7">{monthGrid(anchor).slice(0, 7).map((d) => <div key={d} className="mhead">{dow(d)}</div>)}</div>
                <div className="g7">
                  {monthGrid(anchor).map((d) => {
                    const { hol, items } = onDay(d)
                    const all = [...hol.map((h) => ({ key: h.name + h.kind, label: h.name, cls: `k-${h.kind}`, open: () => setDetail(h) })),
                      ...items.map((e) => ({ key: e.id, label: `${e.startTime && e.startsOn === e.endsOn ? e.startTime + ' ' : ''}${e.title} · ${e.personName}`, cls: entryCls(e), open: () => setDetail(e) }))]
                    return (
                      <div key={d} className={`mcell ${d.slice(0, 7) !== anchor.slice(0, 7) ? 'other' : ''} ${d === today ? 'is-today-col' : ''}`}>
                        <button type="button" className="mnum" aria-label={`Week of ${longDay(d)}`} onClick={() => { setAnchor(d); setView('week') }}>{dayNum(d)}</button>
                        {all.slice(0, 3).map((x) => <button key={x.key} type="button" className={`mitem ${x.cls}`} onClick={x.open}>{x.label}</button>)}
                        {all.length > 3 && <button type="button" className="more" onClick={() => { setAnchor(d); setView('week') }}>+{all.length - 3} more</button>}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ================= PHONE ================= */}
      <div className="phone">
        <header className="p-hdr">
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(true)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <h1>Daily Planner</h1>
          <button type="button" className="btn" onClick={goToday}>Today</button>
          <button type="button" className="btn btn-ghost btn-icon" aria-label={view === 'week' ? 'Switch to month view' : 'Switch to week view'} onClick={() => setView(view === 'week' ? 'month' : 'week')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {view === 'week' ? <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></> : <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M9 6v12M15 6v12" /></>}
            </svg>
          </button>
        </header>
        <div className="p-range">
          <button type="button" className="btn btn-ghost btn-icon" aria-label={`Previous ${view}`} onClick={() => step(-1)}>‹</button>
          <span aria-live="polite">{label}</span>
          <button type="button" className="btn btn-ghost btn-icon" aria-label={`Next ${view}`} onClick={() => step(1)}>›</button>
        </div>
        {view === 'week' ? (
          <div className="pills">
            {Array.from({ length: 7 }, (_, i) => addDays(range.from, i)).map((d) => {
              const { hol, items } = onDay(d)
              return (
                <button key={d} type="button" className={`pill ${d === today ? 'is-today-pill' : ''}`} aria-pressed={d === selected}
                  aria-label={`${longDay(d)}: ${hol.length + items.length} items`}
                  onClick={() => { setSelected(d); document.getElementById(`day-${d}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>
                  <span className="pd">{dow(d)}</span><span className="pn">{dayNum(d)}</span>
                  <span className="dots">{[...hol.map((h) => `d-${h.kind}`), ...items.map(dotCls)].slice(0, 3).map((c, j) => <span key={j} className={c} />)}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="pm-grid">
            {monthGrid(anchor).slice(0, 7).map((d) => <div key={d} className="pm-head">{dow(d).slice(0, 2)}</div>)}
            {monthGrid(anchor).map((d) => {
              const { hol, items } = onDay(d)
              return (
                <button key={d} type="button" className={`pm-day ${d.slice(0, 7) !== anchor.slice(0, 7) ? 'other' : ''} ${d === today ? 'is-today-pill' : ''}`}
                  aria-pressed={d === selected} aria-label={`${longDay(d)}: ${hol.length + items.length} items`} onClick={() => setSelected(d)}>
                  <span>{dayNum(d)}</span>
                  <span className="dots">{[...hol.map((h) => `d-${h.kind}`), ...items.map(dotCls)].slice(0, 3).map((c, j) => <span key={j} className={c} />)}</span>
                </button>
              )
            })}
          </div>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <div className="p-list" aria-busy={loading}>
          {(view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(range.from, i)) : [selected]).map((d) => {
            const { hol, items } = onDay(d)
            return (
              <section key={d} id={`day-${d}`} aria-label={longDay(d)} className={`card ${d === today ? 'is-today-card' : ''}`}>
                <div className="card-h"><b>{longDay(d)}</b><span className="tag">{dayTag(d)}</span></div>
                {hol.map((h) => <button key={h.kind + h.name} type="button" className={`strip k-${h.kind}`} onClick={() => setDetail(h)}>{h.name}</button>)}
                {items.map((e) => (
                  <button key={e.id} type="button" className={`p-item ${entryCls(e)}`} onClick={() => setDetail(e)}>
                    <Avatar name={e.personName} colour={colourOf(e.personId)} />
                    <span className="mid"><b>{e.title}</b><small>{e.personName}</small></span>
                    <span>{e.startsOn !== e.endsOn ? `to ${dayMonth(e.endsOn)}` : e.startTime ?? ''}</span>
                  </button>
                ))}
                {hol.length + items.length === 0 && <span className="muted">Nothing planned</span>}
              </section>
            )
          })}
        </div>
        <button type="button" className="fab" aria-label="Add entry" onClick={() => openAdd(view === 'month' || inRange(selected, range.from, range.to) ? selected : undefined)}>+</button>
        <nav className="bnav" aria-label="HomeZone">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} aria-current={l.current ? 'page' : undefined}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{NAV_ICONS[l.short]}</svg>
              {l.short}
            </a>
          ))}
        </nav>
      </div>

      {/* ================= dialogs (both layouts) ================= */}
      {menu && (
        <div className="scrim" onClick={(ev) => ev.target === ev.currentTarget && setMenu(false)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="dlg-top"><h2><House size={22} /> HomeZone</h2><button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={() => setMenu(false)}>✕</button></div>
            <p className="muted">Signed in as {firstName} · {household}</p>
            <nav className="menu-links" aria-label="HomeZone">{LINKS.filter((l) => !l.current).map((l) => <a key={l.href} className="btn" href={l.href}>{l.label}</a>)}</nav>
            <fieldset className="plain"><legend>Appearance</legend>{themeSeg}</fieldset>
            <fieldset className="plain"><legend>Show</legend>
              <div className="picks">{CATS.map((c) => <button key={c.id} type="button" className={`chip ${c.cls}`} aria-pressed={!hidden.has(c.id)} onClick={() => toggleCat(c.id)}>{c.label}</button>)}</div>
            </fieldset>
          </div>
        </div>
      )}
      {detail && !form && <Detail item={detail} members={members} colourOf={colourOf} onClose={() => setDetail(null)} onEdit={(e) => setForm({ entry: e, date: e.startsOn })} onDelete={onDelete} />}
      {form && <EntryForm key={form.entry?.id ?? 'new'} entry={form.entry} date={form.date} me={me} members={members} onClose={() => setForm(null)} onSaved={onSaved} />}
    </>
  )
}

// ---------- entry / holiday details ----------
function Detail({ item, colourOf, onClose, onEdit, onDelete }: {
  item: Entry | Holiday; members: Member[]; colourOf: (id: string | null) => number | null
  onClose: () => void; onEdit: (e: Entry) => void; onDelete: (e: Entry) => void
}) {
  const [confirm, setConfirm] = useState(false)
  useEffect(() => { const k = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const isEntry = 'id' in item
  return (
    <div className="scrim" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={isEntry ? 'Entry details' : 'Holiday details'}>
        <div className="dlg-top"><h2>{isEntry ? item.title : item.name}</h2><button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={onClose}>✕</button></div>
        {isEntry ? (
          <>
            <dl className="facts">
              <dt>Type</dt><dd>{KIND_LABEL[item.kind]}</dd>
              <dt>For</dt><dd><span className="person"><Avatar small name={item.personName} colour={colourOf(item.personId)} />{item.personName}</span></dd>
              <dt>When</dt><dd>{whenText(item)}</dd>
              {item.note && <><dt>Notes</dt><dd className="note">{item.note}</dd></>}
              <dt>Added by</dt><dd>{item.addedBy} · {addedAtText(item.addedAt)}</dd>
            </dl>
            {item.canEdit ? (
              confirm ? (
                <div className="row"><span>Delete “{item.title}”?</span>
                  <button type="button" className="btn btn-danger" onClick={() => onDelete(item)}>Yes, delete</button>
                  <button type="button" className="btn" onClick={() => setConfirm(false)}>Keep it</button></div>
              ) : (
                <div className="row">
                  <button type="button" className="btn btn-primary" onClick={() => onEdit(item)}>Edit</button>
                  <button type="button" className="btn" onClick={() => setConfirm(true)}>Delete</button>
                </div>
              )
            ) : (
              <div className="locked"><Lock /><span>Only {item.addedBy} can edit or delete this entry.</span></div>
            )}
          </>
        ) : (
          <dl className="facts">
            <dt>Type</dt><dd>{item.kind === 'public' ? 'Public holiday (NSW)' : 'School holidays (NSW)'}</dd>
            <dt>When</dt><dd>{item.startsOn === item.endsOn ? longDay(item.startsOn) : `${shortDay(item.startsOn)} to ${shortDay(item.endsOn)}`}</dd>
          </dl>
        )}
      </div>
    </div>
  )
}

// ---------- add / edit ----------
function EntryForm({ entry, date, me, members, onClose, onSaved }: {
  entry: Entry | null; date: Ymd; me: string; members: Member[]; onClose: () => void; onSaved: () => void
}) {
  const mine = members.find((m) => m.id === me)
  const [kind, setKind] = useState<Kind>(entry?.kind ?? 'shift')
  const [personId, setPersonIdRaw] = useState<string | null>(entry ? entry.personId : me || null)
  const [whoTouched, setWhoTouched] = useState(!!entry)
  const setPersonId = (id: string | null) => { setPersonIdRaw(id); setWhoTouched(true) }
  useEffect(() => { if (!whoTouched && me) setPersonIdRaw(me) }, [me, whoTouched])
  const [colour, setColour] = useState<number>(entry?.colour ?? mine?.colour ?? 4)
  const [title, setTitle] = useState(entry?.title ?? '')
  const [startsOn, setStartsOn] = useState<Ymd>(entry?.startsOn ?? date)
  const [endsOn, setEndsOn] = useState<Ymd>(entry?.endsOn ?? date)
  const [startTime, setStartTime] = useState(entry?.startTime ?? (entry ? '' : '07:00'))
  const [endTime, setEndTime] = useState(entry?.endTime ?? (entry ? '' : '15:30'))
  const [note, setNote] = useState(entry?.note ?? '')
  const [heads, setHeads] = useState<Holiday[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { const k = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  // A colour picked before the members list arrived would be wrong; follow the saved one until the person picks.
  const [touched, setTouched] = useState(!!entry)
  useEffect(() => { if (!touched && mine) setColour(mine.colour) }, [mine, touched])
  useEffect(() => {
    let live = true
    const last = endsOn < startsOn ? startsOn : diffDays(startsOn, endsOn) > 100 ? addDays(startsOn, 100) : endsOn
    send('GET', `/holidays?from=${startsOn}&to=${last}`).then((h) => live && setHeads(h.holidays)).catch(() => live && setHeads([]))
    return () => { live = false }
  }, [startsOn, endsOn])

  const pickKind = (k: Kind) => {
    setKind(k)
    if (k === 'leave' || k === 'event') { setStartTime(''); setEndTime('') }
    if (k === 'shift' && !startTime) { setStartTime('07:00'); setEndTime('15:30') }
  }
  const showTimes = kind !== 'leave'
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErr('')
    const body = {
      kind, personId, colour: kind === 'shift' ? colour : 0, note,
      title: title.trim() || (kind === 'shift' ? 'Shift' : ''),
      startsOn, endsOn: kind === 'shift' ? startsOn : endsOn,
      startTime: showTimes && startTime ? startTime : null, endTime: showTimes && endTime ? endTime : null,
    }
    try {
      await send(entry ? 'PATCH' : 'POST', entry ? `/entries/${entry.id}` : '/entries', body)
      onSaved()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const people: { id: string | null; name: string }[] = [
    ...members.map((m) => ({ id: m.id, name: m.id === me ? `${m.firstName} (me)` : m.firstName })),
    { id: null, name: 'Everyone' },
  ]
  return (
    <div className="scrim" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <form className="dialog dialog-wide sheet-full form" role="dialog" aria-modal="true" aria-label={entry ? 'Edit entry' : 'Add to Daily Planner'} onSubmit={save}>
        <div className="dlg-top">
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={onClose}>✕</button>
          <h2>{entry ? 'Edit entry' : 'Add to Daily Planner'}</h2>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
        {err && <div className="error" role="alert">{err}</div>}
        <fieldset><legend>Type</legend>
          <div className="picks">{(['shift', 'leave', 'event'] as Kind[]).map((k) => <button key={k} type="button" className="pick" aria-pressed={kind === k} onClick={() => pickKind(k)}>{KIND_LABEL[k]}</button>)}</div>
        </fieldset>
        <fieldset><legend>Who</legend>
          <div className="picks">{people.map((p) => <button key={p.id ?? 'all'} type="button" className="pick" aria-pressed={personId === p.id} onClick={() => setPersonId(p.id)}>{p.name}</button>)}</div>
        </fieldset>
        {kind === 'shift' && (
          <fieldset><legend>Shift colour</legend>
            <div className="swatches">
              {SWATCHES.map((name, i) => (
                <button key={name} type="button" className={`swatch sw-${i}`} aria-label={name} aria-pressed={colour === i} onClick={() => { setColour(i); setTouched(true) }}>
                  {colour === i && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>}
                </button>
              ))}
            </div>
            <div className={`preview tint-${colour}`}><span>{title.trim() || 'Shift'}{startTime && ` · ${startTime} – ${endTime}`}</span><span className="muted">Saving makes {SWATCHES[colour].toLowerCase()} your default</span></div>
          </fieldset>
        )}
        <label><span>Title</span><input value={title} maxLength={80} required={kind !== 'shift'} placeholder={kind === 'shift' ? 'Shift' : kind === 'leave' ? 'e.g. Family holiday' : 'e.g. Swim lesson'} onChange={(e) => setTitle(e.target.value)} /></label>
        <div className="two">
          <label><span>{kind === 'shift' ? 'Date' : 'Start date'}</span><input type="date" required value={startsOn} onChange={(e) => { setStartsOn(e.target.value); if (endsOn < e.target.value) setEndsOn(e.target.value) }} /></label>
          {kind !== 'shift' && <label><span>End date</span><input type="date" required value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} /></label>}
        </div>
        {showTimes && (
          <div className="two">
            <label><span>Start{kind === 'event' ? ' (optional)' : ''}</span><input type="time" value={startTime} required={kind === 'shift'} onChange={(e) => setStartTime(e.target.value)} /></label>
            <label><span>Finish{kind === 'event' ? ' (optional)' : ''}</span><input type="time" value={endTime} required={kind === 'shift' || !!startTime} onChange={(e) => setEndTime(e.target.value)} /></label>
          </div>
        )}
        <label><span>Notes (optional)</span><textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {heads.length > 0 && (
          <div className="heads" role="note"><b>Heads up for these dates</b>{heads.map((h) => <span key={h.kind + h.name + h.startsOn}>{h.name}{h.startsOn === h.endsOn ? ` (${shortDay(h.startsOn)})` : ` (${shortDay(h.startsOn)} to ${shortDay(h.endsOn)})`}</span>)}</div>
        )}
      </form>
    </div>
  )
}
