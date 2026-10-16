// The desktop drawings, after the design in Monitor_de_consumo_Claude.pdf:
// the bubble (outer ring the main metric, inner ring the context) and the
// side panel. Plain strings: the Svg element takes markup.

export const INK = {
  bg: '#0f1115',
  card: '#16181d',
  track: '#262a31',
  line: '#22252b',
  text: '#f3f4f6',
  soft: '#d1d5db',
  dim: '#8b9099',
  violet: '#a78bfa',
  good: '#34d399',
  warn: '#fbbf24',
  bad: '#f87171',
  idle: '#6b7280',
  input: '#60a5fa',
  output: '#f472b6',
  cacheRead: '#34d399',
  cacheWrite: '#fbbf24',
} as const

const SANS = "Inter, 'Segoe UI', system-ui, sans-serif"
const MONO = "'JetBrains Mono', 'Cascadia Mono', ui-monospace, monospace"

export const stateColor = (percent: number): string =>
  percent >= 85 ? INK.bad : percent >= 60 ? INK.warn : INK.good

export const esc = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const arc = (cx: number, cy: number, r: number, percent: number, color: string, width: number): string => {
  const length = 2 * Math.PI * r
  const shown = Math.max(0, Math.min(100, percent)) / 100

  return (
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${INK.track}" stroke-width="${width}"/>` +
    (shown > 0
      ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ` +
        `stroke-dasharray="${(length * shown).toFixed(2)} ${length.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`
      : '')
  )
}

const text = (x: number, y: number, body: string, attrs: string): string =>
  `<text x="${x}" y="${y}" ${attrs}>${esc(body)}</text>`

export type Bubble = {
  /** The outer ring's figure, 0 to 100, or null without a reading. */
  main: number | null
  /** Its short name under the figure: 5H, CTX. */
  label: string
  /** The inner ring, the context's fill. */
  context: number | null
  isLive: boolean
  size: number
}

export const bubble = ({ main, label, context, isLive, size }: Bubble): string => {
  const color = main === null || !isLive ? INK.idle : stateColor(main)

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 72 72">` +
    `<defs><radialGradient id="halo"><stop offset="60%" stop-color="${color}" stop-opacity="0.25"/>` +
    `<stop offset="100%" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>` +
    `<circle cx="36" cy="36" r="36" fill="url(#halo)"/>` +
    `<circle cx="36" cy="36" r="30" fill="${INK.card}"/>` +
    arc(36, 36, 27, main ?? 0, color, 5) +
    arc(36, 36, 19.5, context ?? 0, INK.violet, 3.5) +
    text(36, 40, main === null ? '—' : `${Math.round(main)}%`,
      `text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="700" fill="${INK.text}"`) +
    `<circle cx="60" cy="12" r="5" fill="${isLive ? INK.good : INK.idle}" stroke="${INK.bg}" stroke-width="2"/>` +
    `</svg>`
  )
}

export type Card = { percent: number | null; title: string; lines: string[] }

export type Kind = { name: string; color: string; value: string; share: number }

export type TeamRow = {
  name: string
  color: string
  status: 'running' | 'used' | 'idle'
  /** One of the nine roles; false for the row of other agents. */
  isTeam: boolean
  runs: number
  tokens: string
  last: string
  /** The row's tooltip: everything known about that agent. */
  detail: string
  /** The short second line: time, model and last task. */
  note: string
}

export type Panel = {
  isLive: boolean
  subtitle: string
  cards: Card[]
  context: { percent: number | null; used: string; free: string | null }
  session: { total: string; kinds: Kind[] }
  footer: { prompts: string; cost: string; cache: string }
  team: TeamRow[]
  last: string
}

const W = 380

const ROW = 40

/** The panel's height in CSS pixels for that many agent rows. */
export const panelHeight = (rows: number): number => 614 + 80 + rows * ROW - 4

export const panel = (p: Panel): string => {
  const out: string[] = []
  const live = p.isLive ? INK.good : INK.idle
  const pill = p.isLive ? 'EN VIVO' : 'EN PAUSA'

  // Header.
  out.push(text(20, 34, 'Consumo', `font-family="${SANS}" font-size="17" font-weight="700" fill="${INK.text}"`))
  out.push(`<rect x="112" y="20" width="${p.isLive ? 78 : 86}" height="20" rx="10" fill="${live}" fill-opacity="0.14"/>`)
  out.push(`<circle cx="123" cy="30" r="3" fill="${live}">${p.isLive ? '<animate attributeName="opacity" values="1;0.3;1" dur="1.6s" repeatCount="indefinite"/>' : ''}</circle>`)
  out.push(text(131, 34, pill, `font-family="${MONO}" font-size="10" font-weight="600" letter-spacing="1" fill="${live}"`))
  out.push(text(20, 56, p.subtitle, `font-family="${MONO}" font-size="11" fill="${INK.dim}"`))
  out.push(`<line x1="0" y1="72" x2="${W}" y2="72" stroke="${INK.line}"/>`)

  // Ring cards.
  p.cards.forEach((card, i) => {
    const x = 16 + i * 120
    const cx = x + 54
    const color = card.percent === null ? INK.idle : stateColor(card.percent)
    out.push(`<rect x="${x}" y="88" width="108" height="150" rx="12" fill="${INK.card}"/>`)
    out.push(arc(cx, 134, 28, card.percent ?? 0, color, 5))
    out.push(text(cx, 139, card.percent === null ? '—' : `${Math.round(card.percent)}%`,
      `text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="700" fill="${INK.text}"`))
    out.push(text(cx, 190, card.title, `text-anchor="middle" font-family="${SANS}" font-size="12.5" font-weight="600" fill="${INK.soft}"`))
    card.lines.forEach((line, j) =>
      out.push(text(cx, 210 + j * 14, line, `text-anchor="middle" font-family="${MONO}" font-size="10" fill="${INK.dim}"`)),
    )
  })

  // Context.
  const cp = p.context.percent
  out.push(text(20, 272, 'CONTEXTO', `font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1" fill="${INK.violet}"`))
  out.push(text(W - 20, 272, cp === null ? '—' : `${cp}%`,
    `text-anchor="end" font-family="${MONO}" font-size="12" font-weight="700" fill="${cp === null ? INK.idle : stateColor(cp)}"`))
  out.push(`<rect x="20" y="284" width="${W - 40}" height="7" rx="3.5" fill="${INK.track}"/>`)
  if (cp !== null && cp > 0) {
    out.push(`<rect x="20" y="284" width="${Math.max(7, ((W - 40) * Math.min(100, cp)) / 100).toFixed(1)}" height="7" rx="3.5" fill="${stateColor(cp)}"/>`)
  }
  out.push(
    `<text x="20" y="312" font-family="${MONO}" font-size="12" fill="${INK.dim}">${esc(p.context.used)}` +
      (p.context.free ? ` · <tspan fill="${INK.text}">${esc(p.context.free)}</tspan>` : '') +
      `</text>`,
  )
  out.push(`<line x1="20" y1="330" x2="${W - 20}" y2="330" stroke="${INK.line}"/>`)

  // Session.
  out.push(text(20, 358, 'SESIÓN', `font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1" fill="${INK.violet}"`))
  out.push(
    `<text x="${W - 20}" y="358" text-anchor="end" font-family="${MONO}" fill="${INK.text}">` +
      `<tspan font-size="18" font-weight="700">${esc(p.session.total)}</tspan>` +
      `<tspan font-size="11" fill="${INK.dim}" dx="6">tokens</tspan></text>`,
  )
  // Every kind that spent anything keeps a sliver; the rest of the row is
  // shared by weight, so the bar always ends at the margin.
  const gaps = 3
  const sliver = 4
  const live_kinds = p.session.kinds.filter(k => k.share > 0)
  const room = W - 40 - gaps * Math.max(0, live_kinds.length - 1) - sliver * live_kinds.length
  const weight = live_kinds.reduce((a, k) => a + k.share, 0) || 1
  let x = 20
  for (const kind of live_kinds) {
    const width = sliver + (room * kind.share) / weight
    out.push(`<rect x="${x.toFixed(1)}" y="372" width="${width.toFixed(1)}" height="8" rx="2.5" fill="${kind.color}"/>`)
    x += width + gaps
  }
  if (live_kinds.length === 0) out.push(`<rect x="20" y="372" width="${W - 40}" height="8" rx="2.5" fill="${INK.track}"/>`)
  p.session.kinds.forEach((kind, i) => {
    const y = 406 + i * 25
    out.push(`<rect x="20" y="${y - 9}" width="9" height="9" rx="2" fill="${kind.color}"/>`)
    out.push(text(40, y, kind.name, `font-family="${SANS}" font-size="13" fill="${INK.soft}"`))
    out.push(text(W - 70, y, kind.value, `text-anchor="end" font-family="${MONO}" font-size="12.5" fill="${INK.text}"`))
    out.push(text(W - 20, y, `${Math.round(kind.share)}%`, `text-anchor="end" font-family="${MONO}" font-size="11" fill="${INK.dim}"`))
  })

  // Footer figures.
  out.push(`<line x1="0" y1="500" x2="${W}" y2="500" stroke="${INK.line}"/>`)
  const cols = [
    { label: 'Prompts', value: p.footer.prompts, color: INK.text },
    { label: 'Costo est.', value: p.footer.cost, color: INK.text },
    { label: 'Acierto caché', value: p.footer.cache, color: INK.good },
  ]
  cols.forEach((col, i) => {
    const cx = 16 + i * 128
    if (i > 0) out.push(`<line x1="${cx - 12}" y1="500" x2="${cx - 12}" y2="570" stroke="${INK.line}"/>`)
    out.push(text(cx, 526, col.label, `font-family="${SANS}" font-size="11" fill="${INK.dim}"`))
    out.push(text(cx, 552, col.value, `font-family="${MONO}" font-size="18" font-weight="700" fill="${col.color}"`))
  })

  // Last prompt.
  out.push(`<line x1="0" y1="570" x2="${W}" y2="570" stroke="${INK.line}"/>`)
  out.push(text(20, 596, 'Último prompt', `font-family="${SANS}" font-size="12" fill="${INK.dim}"`))
  out.push(text(W - 20, 596, p.last, `text-anchor="end" font-family="${MONO}" font-size="12" fill="${INK.soft}"`))

  // The team: one row per agent, its full record in the row's tooltip.
  const top = 614
  out.push(`<line x1="0" y1="${top}" x2="${W}" y2="${top}" stroke="${INK.line}"/>`)
  out.push(text(20, top + 30, 'EQUIPO', `font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1" fill="${INK.violet}"`))
  const roles = p.team.filter(r => r.isTeam)
  const working = p.team.filter(r => r.status === 'running').length
  out.push(text(W - 20, top + 30, working > 0 ? `${working} trabajando` : `${roles.filter(r => r.runs > 0).length} de ${roles.length} activos`,
    `text-anchor="end" font-family="${MONO}" font-size="11" fill="${working > 0 ? INK.good : INK.dim}"`))
  const head = `font-family="${MONO}" font-size="9.5" letter-spacing="0.5" fill="${INK.idle}"`
  out.push(text(40, top + 54, 'AGENTE', head))
  out.push(text(W - 172, top + 54, 'USOS', `text-anchor="end" ${head}`))
  out.push(text(W - 104, top + 54, 'TOKENS', `text-anchor="end" ${head}`))
  out.push(text(W - 20, top + 54, 'ÚLTIMO', `text-anchor="end" ${head}`))
  p.team.forEach((row, i) => {
    const y = top + 80 + i * ROW
    const isIdle = row.status === 'idle'
    const pulse = row.status === 'running'
      ? '<animate attributeName="r" values="4;6.5;4" dur="1.4s" repeatCount="indefinite"/>'
      : ''
    out.push(`<g><title>${esc(row.detail)}</title>`)
    out.push(`<rect x="12" y="${y - 18}" width="${W - 24}" height="${ROW - 4}" rx="6" fill="${row.status === 'running' ? row.color : 'transparent'}" fill-opacity="0.08"/>`)
    out.push(`<circle cx="26" cy="${y - 4}" r="4" fill="${isIdle ? INK.track : row.color}">${pulse}</circle>`)
    out.push(text(40, y, row.name.length > 24 ? `${row.name.slice(0, 23)}…` : row.name,
      `font-family="${SANS}" font-size="13" fill="${isIdle ? INK.dim : INK.soft}"`))
    out.push(text(W - 172, y, row.runs > 0 ? `${row.runs}×` : '—', `text-anchor="end" font-family="${MONO}" font-size="12" fill="${isIdle ? INK.idle : INK.text}"`))
    out.push(text(W - 104, y, row.tokens, `text-anchor="end" font-family="${MONO}" font-size="12" fill="${isIdle ? INK.idle : INK.text}"`))
    out.push(text(W - 20, y, row.last, `text-anchor="end" font-family="${MONO}" font-size="11" fill="${row.status === 'running' ? INK.good : INK.dim}"`))
    out.push(text(40, y + 15, row.note.length > 50 ? `${row.note.slice(0, 49)}…` : row.note,
      `font-family="${MONO}" font-size="10" fill="${INK.idle}"`))
    out.push('</g>')
  })
  const height = panelHeight(p.team.length)

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}">` +
    `<rect width="${W}" height="${height}" rx="14" fill="${INK.bg}"/>` +
    out.join('') +
    `</svg>`
  )
}
