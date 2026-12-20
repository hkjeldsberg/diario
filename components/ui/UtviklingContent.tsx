'use client'

import { useEffect, useRef, useState } from 'react'
import { GrowthRecord } from '@/lib/types'
import type { WhoRow } from '@/app/(diary)/din-utvikling/page'

interface UtviklingContentProps {
  initialRecords: GrowthRecord[]
  birthDateISO: string
  whoWeight: WhoRow[]
  whoHeight: WhoRow[]
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: '2-digit' })
}

function fmtDateShort(iso: string) {
  return new Date(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })
}

function dateToMs(iso: string) { return new Date(iso).getTime() }

const MONTH_MS = 30.44 * 24 * 3600 * 1000

// Chart ranges: both end at the latest measurement of that chart.
// 'birth' starts the axis at birth (shows the whole WHO band up to now), 'data' at the first measurement.
type RangeKey = 'birth' | 'data'
const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'birth', label: 'Fra fødsel' },
  { key: 'data', label: 'Målinger' },
]

const WHO_KEYS = ['p3', 'p15', 'p50', 'p85', 'p97'] as const

// WHO row at an arbitrary age, linearly interpolated (tables are monthly, then 3-monthly)
function whoAt(rows: WhoRow[], months: number): WhoRow | null {
  if (rows.length === 0 || months < rows[0].age_months || months > rows[rows.length - 1].age_months) return null
  const hi = rows.findIndex((r) => r.age_months >= months)
  const b = rows[hi]
  if (b.age_months === months || hi === 0) return { ...b, age_months: months }
  const a = rows[hi - 1]
  const t = (months - a.age_months) / (b.age_months - a.age_months)
  const out = { age_months: months } as WhoRow
  for (const k of WHO_KEYS) out[k] = a[k] + (b[k] - a[k]) * t
  return out
}

function fmtAge(months: number) {
  if (months === 0) return 'Fødsel'
  if (months % 12 === 0) return `${months / 12} år`
  return `${months} mnd`
}

// ── SVG Line Chart ──────────────────────────────────────────────────────────

interface LineChartProps {
  data: { date: string; value: number }[]
  unit: string
  color: string
  decimals?: number
  whoData?: WhoRow[]
  birthDateISO?: string
  fromBirth?: boolean
}

function LineChart({ data, unit, color, decimals = 1, whoData, birthDateISO, fromBirth = false }: LineChartProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(300)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; value: number; label: string } | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((e) => setWidth(e[0].contentRect.width))
    ro.observe(el)
    setWidth(el.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [])

  if (data.length === 0) return (
    <p className="font-body text-stone-400 text-sm italic text-center py-8">Ingen data ennå.</p>
  )

  const pad = { top: 16, right: 16, bottom: 40, left: 44 }
  const svgH = 200
  const chartW = width - pad.left - pad.right
  const chartH = svgH - pad.top - pad.bottom

  // Time-based X axis
  const birthMs = birthDateISO ? dateToMs(birthDateISO) : null
  const fixedRange = fromBirth && birthMs != null
  const minDateMs = fixedRange ? Math.min(birthMs!, dateToMs(data[0].date)) : dateToMs(data[0].date)
  const maxDateMs = dateToMs(data[data.length - 1].date)
  const dateRange = maxDateMs - minDateMs || 1
  const shown = data

  function dateToX(iso: string) {
    return pad.left + ((dateToMs(iso) - minDateMs) / dateRange) * chartW
  }

  // Collect all values (data + visible WHO) for Y scale
  const allValues = shown.map((d) => d.value)
  let visibleWho: WhoRow[] = []
  if (whoData && birthMs) {
    // Keep WHO rows inside the axis, plus interpolated rows exactly at both edges
    const minAge = Math.max(0, (minDateMs - birthMs) / MONTH_MS)
    const maxAge = (maxDateMs - birthMs) / MONTH_MS
    const inside = whoData.filter((r) => r.age_months > minAge && r.age_months < maxAge)
    const first = whoAt(whoData, minAge)
    const last = whoAt(whoData, maxAge)
    visibleWho = [...(first ? [first] : []), ...inside, ...(last ? [last] : [])]
    visibleWho.forEach((row) => { allValues.push(row.p3, row.p97) })
  }

  const minV = Math.min(...allValues)
  const maxV = Math.max(...allValues)
  const rangeV = maxV - minV || 1
  const paddedMin = minV - rangeV * 0.05
  const paddedMax = maxV + rangeV * 0.05
  const paddedRange = paddedMax - paddedMin

  function valToY(v: number) {
    return pad.top + chartH - ((v - paddedMin) / paddedRange) * chartH
  }

  function ageMonthsToX(months: number) {
    if (!birthMs) return null
    const ms = birthMs + months * MONTH_MS
    return pad.left + ((ms - minDateMs) / dateRange) * chartW
  }

  // WHO band paths
  let whoP3P97Path = ''
  let whoP50Path = ''
  if (visibleWho.length >= 2) {
    const p97pts = visibleWho.map((r) => {
      const x = ageMonthsToX(r.age_months)!
      return `${x.toFixed(1)},${valToY(r.p97).toFixed(1)}`
    })
    const p3pts = [...visibleWho].reverse().map((r) => {
      const x = ageMonthsToX(r.age_months)!
      return `${x.toFixed(1)},${valToY(r.p3).toFixed(1)}`
    })
    whoP3P97Path = `M${p97pts.join(' L')} L${p3pts.join(' L')} Z`
    whoP50Path = visibleWho.map((r, i) => {
      const x = ageMonthsToX(r.age_months)!
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${valToY(r.p50).toFixed(1)}`
    }).join(' ')
  }

  // Data points
  const points = shown.map((d) => ({
    x: dateToX(d.date),
    y: valToY(d.value),
    value: d.value,
    label: d.date,
  }))
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

  // Y axis ticks
  const tickCount = 4
  const yTicks = Array.from({ length: tickCount }, (_, i) => ({
    v: paddedMin + (paddedRange * i) / (tickCount - 1),
    y: pad.top + chartH - (i / (tickCount - 1)) * chartH,
  }))

  // X axis ticks — time-spaced, avoid crowding
  const maxLabels = Math.max(2, Math.floor(chartW / 60))
  const step = Math.max(1, Math.ceil(points.length / maxLabels))
  let xTicks: { x: number; label: string }[] = points
    .filter((_, i) => i % step === 0 || i === points.length - 1)
    .map((p) => ({ x: p.x, label: fmtDateShort(p.label) }))
  if (fixedRange) {
    // Age-based ticks, spaced by how long the axis is
    const spanMonths = (maxDateMs - minDateMs) / MONTH_MS
    const interval = spanMonths <= 15 ? 3 : spanMonths <= 36 ? 6 : 12
    xTicks = []
    for (let m = 0; m * MONTH_MS <= maxDateMs - birthMs!; m += interval) {
      xTicks.push({ x: ageMonthsToX(m)!, label: fmtAge(m) })
    }
  }

  function handleMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const mx = e.clientX - rect.left
    let closest = points[0]; let minDist = Infinity
    for (const p of points) { const d = Math.abs(p.x - mx); if (d < minDist) { minDist = d; closest = p } }
    setTooltip(closest)
  }

  function handleTouchMove(e: React.TouchEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const mx = e.touches[0].clientX - rect.left
    let closest = points[0]; let minDist = Infinity
    for (const p of points) { const d = Math.abs(p.x - mx); if (d < minDist) { minDist = d; closest = p } }
    setTooltip(closest)
  }

  return (
    <div ref={containerRef} className="w-full relative select-none">
      <svg
        width={width} height={svgH}
        onMouseMove={handleMouseMove} onMouseLeave={() => setTooltip(null)}
        onTouchMove={handleTouchMove} onTouchEnd={() => setTooltip(null)}
        className="overflow-visible"
      >
        {/* Y grid + labels */}
        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={pad.left} y1={t.y} x2={pad.left + chartW} y2={t.y} stroke="#e7e0d0" strokeWidth={1} />
            <text x={pad.left - 6} y={t.y + 4} textAnchor="end" fontSize={10} fill="#a8a29e" fontFamily="inherit">
              {t.v.toFixed(decimals)}
            </text>
          </g>
        ))}

        {/* X axis labels */}
        {xTicks.map((p, i) => (
          <text key={i} x={p.x} y={pad.top + chartH + 20} textAnchor="middle" fontSize={10} fill="#a8a29e" fontFamily="inherit">
            {p.label}
          </text>
        ))}

        {/* WHO band p3–p97 */}
        {whoP3P97Path && (
          <path d={whoP3P97Path} fill="#94a3b8" fillOpacity={0.1} />
        )}

        {/* WHO p50 median */}
        {whoP50Path && (
          <path d={whoP50Path} fill="none" stroke="#94a3b8" strokeWidth={1} strokeDasharray="4,3" opacity={0.7} />
        )}

        {/* Data line */}
        <path d={pathD} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {/* Data dots */}
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={3.5} fill="white" stroke={color} strokeWidth={2} />
        ))}

        {/* Tooltip crosshair */}
        {tooltip && (
          <>
            <line x1={tooltip.x} y1={pad.top} x2={tooltip.x} y2={pad.top + chartH}
              stroke={color} strokeWidth={1} strokeDasharray="3,3" opacity={0.5} />
            <circle cx={tooltip.x} cy={tooltip.y} r={5} fill={color} />
          </>
        )}
      </svg>

      {/* Tooltip bubble */}
      {tooltip && (
        <div
          className="absolute pointer-events-none bg-white border border-dusty-rose/30 rounded-lg px-2.5 py-1.5 shadow-md text-xs font-body text-stone-700 whitespace-nowrap"
          style={{ left: Math.min(Math.max(tooltip.x, 60), width - 60), top: 4, transform: 'translateX(-50%)' }}
        >
          <span className="font-medium">{tooltip.value.toFixed(decimals)} {unit}</span>
          <span className="text-stone-400 ml-1.5">{fmtDate(tooltip.label)}</span>
        </div>
      )}
    </div>
  )
}

// ── Measurement list row (view / inline edit / delete) ─────────────────────

const inputCls = 'w-full border border-dusty-rose/40 rounded-lg px-2 py-1 font-body text-sm text-stone-700 bg-transparent outline-none focus:border-terracotta/60'

function RecordRow({ record, onSaved, onDeleted }: {
  record: GrowthRecord
  onSaved: (r: GrowthRecord) => void
  onDeleted: (id: string) => void
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm'>('view')
  const [form, setForm] = useState({ recorded_at: record.recorded_at, weight_kg: '', height_cm: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function startEdit() {
    setForm({
      recorded_at: record.recorded_at,
      weight_kg: record.weight_kg?.toString() ?? '',
      height_cm: record.height_cm?.toString() ?? '',
    })
    setError('')
    setMode('edit')
  }

  async function save() {
    if (!form.weight_kg && !form.height_cm) { setError('Fyll inn minst én verdi'); return }
    setBusy(true); setError('')
    const res = await fetch(`/api/growth/${record.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recorded_at: form.recorded_at,
        weight_kg: form.weight_kg ? parseFloat(form.weight_kg) : null,
        height_cm: form.height_cm ? parseFloat(form.height_cm) : null,
      }),
    })
    setBusy(false)
    if (!res.ok) { setError('Kunne ikke lagre'); return }
    onSaved(await res.json())
    setMode('view')
  }

  async function remove() {
    setBusy(true)
    const res = await fetch(`/api/growth/${record.id}`, { method: 'DELETE' })
    setBusy(false)
    if (!res.ok) { setError('Kunne ikke slette'); setMode('view'); return }
    onDeleted(record.id)
  }

  if (mode === 'edit') {
    return (
      <li className="py-3 space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <input type="date" value={form.recorded_at} className={inputCls}
            onChange={(e) => setForm((f) => ({ ...f, recorded_at: e.target.value }))} />
          <input type="number" step="0.01" min="0" placeholder="kg" value={form.weight_kg} className={inputCls}
            onChange={(e) => setForm((f) => ({ ...f, weight_kg: e.target.value }))} />
          <input type="number" step="0.1" min="0" placeholder="cm" value={form.height_cm} className={inputCls}
            onChange={(e) => setForm((f) => ({ ...f, height_cm: e.target.value }))} />
        </div>
        {error && <p className="font-body text-xs text-red-500">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={save} disabled={busy}
            className="font-body text-xs px-3 py-1 bg-terracotta text-cream rounded-lg hover:bg-terracotta/80 disabled:opacity-50">
            {busy ? 'Lagrer…' : 'Lagre'}
          </button>
          <button type="button" onClick={() => setMode('view')} disabled={busy}
            className="font-body text-xs text-stone-500 hover:text-stone-700">Avbryt</button>
        </div>
      </li>
    )
  }

  return (
    <li className="py-2.5 flex items-center gap-3 font-body text-sm text-stone-700 group/row">
      <span className="w-28 text-stone-500">{fmtDate(record.recorded_at)}</span>
      <span className="w-20">{record.weight_kg != null ? `${Number(record.weight_kg).toFixed(2)} kg` : '—'}</span>
      <span className="w-20">{record.height_cm != null ? `${Number(record.height_cm).toFixed(1)} cm` : '—'}</span>
      <span className="ml-auto flex items-center gap-3 text-xs">
        {error && <span className="text-red-500">{error}</span>}
        {mode === 'confirm' ? (
          <>
            <button type="button" onClick={remove} disabled={busy} className="text-red-500 hover:text-red-700 disabled:opacity-50">
              {busy ? '…' : 'Bekreft'}
            </button>
            <button type="button" onClick={() => setMode('view')} className="text-stone-400 hover:text-stone-600">Avbryt</button>
          </>
        ) : (
          <span className="flex gap-3 md:opacity-0 md:group-hover/row:opacity-100 transition-opacity">
            <button type="button" onClick={startEdit} className="text-sage hover:text-sage/70">Rediger</button>
            <button type="button" onClick={() => setMode('confirm')} className="text-stone-400 hover:text-red-500">Slett</button>
          </span>
        )}
      </span>
    </li>
  )
}

// ── Main component ──────────────────────────────────────────────────────────

export default function UtviklingContent({
  initialRecords, birthDateISO, whoWeight, whoHeight,
}: UtviklingContentProps) {
  const [records, setRecords] = useState<GrowthRecord[]>(initialRecords)
  const [adding, setAdding] = useState(false)
  const [range, setRange] = useState<RangeKey>('birth')
  const fromBirth = !!birthDateISO && range === 'birth'
  const [form, setForm] = useState({
    recorded_at: new Date().toISOString().split('T')[0],
    weight_kg: '',
    height_cm: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const weightData = records.filter((r) => r.weight_kg != null).map((r) => ({ date: r.recorded_at, value: r.weight_kg! }))
  const heightData = records.filter((r) => r.height_cm != null).map((r) => ({ date: r.recorded_at, value: r.height_cm! }))
  const latestWeight = weightData.at(-1)
  const latestHeight = heightData.at(-1)

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!form.weight_kg && !form.height_cm) { setError('Fyll inn minst én verdi'); return }
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/growth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recorded_at: form.recorded_at,
          weight_kg: form.weight_kg ? parseFloat(form.weight_kg) : null,
          height_cm: form.height_cm ? parseFloat(form.height_cm) : null,
        }),
      })
      if (!res.ok) throw new Error()
      const created: GrowthRecord = await res.json()
      setRecords((prev) => [...prev, created].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at)))
      setForm({ recorded_at: new Date().toISOString().split('T')[0], weight_kg: '', height_cm: '' })
      setAdding(false)
    } catch {
      setError('Kunne ikke lagre måling')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-baseline justify-between mb-8">
        <div>
          <h2 className="font-display text-3xl text-stone-800 mb-2">Din utvikling</h2>
          <p className="font-handwritten text-sage text-xl">Vekst og høyde over tid</p>
        </div>
        {!adding && (
          <button onClick={() => setAdding(true)} className="font-body text-sm text-terracotta hover:text-terracotta/70 transition-colors">
            + Ny måling
          </button>
        )}
      </div>

      {adding && (
        <form onSubmit={handleAdd} className="mb-8 bg-white/60 rounded-xl border border-dusty-rose/30 p-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="font-body text-xs text-stone-500 uppercase tracking-wide mb-1 block">Dato</label>
              <input type="date" value={form.recorded_at}
                onChange={(e) => setForm((f) => ({ ...f, recorded_at: e.target.value }))}
                className="w-full border border-dusty-rose/40 rounded-lg px-3 py-2 font-body text-sm text-stone-700 bg-transparent outline-none focus:border-terracotta/60" />
            </div>
            <div>
              <label className="font-body text-xs text-stone-500 uppercase tracking-wide mb-1 block">Vekt (kg)</label>
              <input type="number" step="0.01" min="0" placeholder="f.eks. 8.5" value={form.weight_kg}
                onChange={(e) => setForm((f) => ({ ...f, weight_kg: e.target.value }))}
                className="w-full border border-dusty-rose/40 rounded-lg px-3 py-2 font-body text-sm text-stone-700 bg-transparent outline-none focus:border-terracotta/60" />
            </div>
            <div>
              <label className="font-body text-xs text-stone-500 uppercase tracking-wide mb-1 block">Høyde (cm)</label>
              <input type="number" step="0.1" min="0" placeholder="f.eks. 72" value={form.height_cm}
                onChange={(e) => setForm((f) => ({ ...f, height_cm: e.target.value }))}
                className="w-full border border-dusty-rose/40 rounded-lg px-3 py-2 font-body text-sm text-stone-700 bg-transparent outline-none focus:border-terracotta/60" />
            </div>
          </div>
          {error && <p className="font-body text-xs text-red-500">{error}</p>}
          <div className="flex gap-3">
            <button type="submit" disabled={saving}
              className="font-body text-sm px-5 py-2 bg-terracotta text-cream rounded-lg hover:bg-terracotta/80 transition-colors disabled:opacity-50">
              {saving ? 'Lagrer…' : 'Lagre'}
            </button>
            <button type="button" onClick={() => { setAdding(false); setError('') }}
              className="font-body text-sm px-5 py-2 text-stone-500 hover:text-stone-700 transition-colors">
              Avbryt
            </button>
          </div>
        </form>
      )}

      {(latestWeight || latestHeight) && (
        <div className="grid grid-cols-2 gap-4 mb-8">
          {latestWeight && (
            <div className="bg-white/60 rounded-xl border border-dusty-rose/30 p-4">
              <p className="font-body text-xs text-stone-400 uppercase tracking-wide">Siste vekt</p>
              <p className="font-display text-2xl text-terracotta mt-1">{latestWeight.value.toFixed(2)} <span className="text-base text-stone-400">kg</span></p>
              <p className="font-body text-xs text-stone-400 mt-1">{fmtDate(latestWeight.date)}</p>
            </div>
          )}
          {latestHeight && (
            <div className="bg-white/60 rounded-xl border border-dusty-rose/30 p-4">
              <p className="font-body text-xs text-stone-400 uppercase tracking-wide">Siste høyde</p>
              <p className="font-display text-2xl text-terracotta mt-1">{latestHeight.value.toFixed(1)} <span className="text-base text-stone-400">cm</span></p>
              <p className="font-body text-xs text-stone-400 mt-1">{fmtDate(latestHeight.date)}</p>
            </div>
          )}
        </div>
      )}

      {birthDateISO && (
        <div className="flex gap-1 mb-4 font-body text-xs" role="group" aria-label="Tidsrom for diagrammene">
          {RANGES.map((r) => (
            <button key={r.key} type="button" onClick={() => setRange(r.key)} aria-pressed={range === r.key}
              className={`px-3 py-1 rounded-full border transition-colors ${
                range === r.key
                  ? 'bg-terracotta text-cream border-terracotta'
                  : 'border-dusty-rose/40 text-stone-500 hover:text-stone-700'}`}>
              {r.label}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-6">
        {weightData.length > 0 && (
          <div className="bg-white/60 rounded-xl border border-dusty-rose/30 p-5">
            <h3 className="font-body text-sm font-medium text-stone-600 mb-4">Vekt (kg)</h3>
            <LineChart data={weightData} unit="kg" color="#C4674A" decimals={2}
              whoData={whoWeight} birthDateISO={birthDateISO} fromBirth={fromBirth} />
          </div>
        )}
        {heightData.length > 0 && (
          <div className="bg-white/60 rounded-xl border border-dusty-rose/30 p-5">
            <h3 className="font-body text-sm font-medium text-stone-600 mb-4">Høyde (cm)</h3>
            <LineChart data={heightData} unit="cm" color="#8FAF8A" decimals={1}
              whoData={whoHeight} birthDateISO={birthDateISO} fromBirth={fromBirth} />
          </div>
        )}
        {records.length > 0 && (
          <details className="bg-white/60 rounded-xl border border-dusty-rose/30 px-5 py-3 group/list">
            <summary className="font-body text-sm font-medium text-stone-600 cursor-pointer select-none py-1">
              Alle målinger ({records.length})
            </summary>
            <ul className="divide-y divide-dusty-rose/20 mt-2">
              {[...records].reverse().map((r) => (
                <RecordRow
                  key={r.id}
                  record={r}
                  onSaved={(updated) => setRecords((prev) =>
                    prev.map((p) => (p.id === updated.id ? updated : p)).sort((a, b) => a.recorded_at.localeCompare(b.recorded_at)))}
                  onDeleted={(id) => setRecords((prev) => prev.filter((p) => p.id !== id))}
                />
              ))}
            </ul>
          </details>
        )}
        {records.length === 0 && !adding && (
          <p className="font-body text-stone-400 text-sm italic text-center mt-16">Ingen målinger ennå.</p>
        )}
      </div>
    </div>
  )
}
