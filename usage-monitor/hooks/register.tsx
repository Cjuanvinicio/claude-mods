import { atom, read, update } from 'claude-code'
import type { EngineInterface, ModelUsage, Register, SessionMeasureInput } from 'claude-code'

import type { AgentStat, UsageSample, UsageStats, UsageTokens } from '../types'
import { bubble, INK, panel } from './svg'

const PANE = 'usage-monitor'
const TITLE = 'Consumo'
const KEPT = 40
const ZERO: UsageTokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
const EMPTY: UsageStats = {
  prompts: 0,
  total: ZERO,
  subagents: ZERO,
  history: [],
  contextTrend: [],
  costAtTurnStartUsd: null,
  context: null,
  limits: [],
  costUsd: null,
  startedAt: null,
  isWorking: false,
  updatedAt: null,
  agents: {},
  agentTypes: {},
}
const stats = atom({ plugin: 'usage-monitor', key: 'stats' } as const, EMPTY)
// Bumped every second while the session runs, so countdowns and "hace Ns" move.
const tick = atom({ plugin: 'usage-monitor', key: 'tick' } as const, 0)
// Which bottom corner the bubble sits in; kept across sessions in the store.
const side = atom({ plugin: 'usage-monitor', key: 'side' } as const, 'right')
const SIDES: Record<string, 'left' | 'right'> = { izquierda: 'left', left: 'left', derecha: 'right', right: 'right' }
// Past this, the readings count as frozen: the live dot turns grey.
const FRESH_MS = 30_000

const HEAD = '#a78bfa'
const GOOD = '#34d399'
const WARN = '#fbbf24'
const BAD = '#f87171'
const KINDS = [
  { key: 'input', name: 'entrada', color: '#60a5fa' },
  { key: 'output', name: 'salida', color: '#f472b6' },
  { key: 'cacheRead', name: 'caché leída', color: '#34d399' },
  { key: 'cacheWrite', name: 'caché escrita', color: '#fbbf24' },
] as const
const SPARKS = '▁▂▃▄▅▆▇█'
// The team is whatever subagents the person has installed: discovered at session start from
// ~/.claude/agents (or $CLAUDE_CONFIG_DIR/agents), the project's .claude/agents and each installed
// plugin's agents/ folder. Name: frontmatter `label`, else the bold role in "Eres el **X**" /
// "You are **X**" (when short), else the file name made readable. Colour: frontmatter `color`.
type Role = { type: string; name: string; color: string; order?: number }
const COLORS: Record<string, string> = {
  red: '#f87171', blue: '#60a5fa', green: '#34d399', yellow: '#fbbf24',
  purple: '#a78bfa', orange: '#fb923c', pink: '#f472b6', cyan: '#22d3ee',
}
const SPARE = ['#a78bfa', '#fbbf24', '#22d3ee', '#f472b6', '#fb7185', '#2dd4bf', '#f87171', '#34d399', '#60a5fa', '#fb923c', '#c084fc', '#a3e635', '#facc15', '#e879f9']
// Reset on every load; filled by discover() at session start.
let roles: Role[] = []
const OTHERS = 'otros'

const field = (head: string, key: string): string | undefined =>
  new RegExp(`^${key}:[ \\t]*(.+)$`, 'm').exec(head)?.[1]?.trim().replace(/^["']|["']$/g, '') || undefined
const readable = (name: string, prefix: string): string =>
  name.slice(prefix.length).split(/[-_]+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || name

/** The agent definitions in one folder, `prefix` naming a plugin's agents (`plugin:agent`). */
const definitions = async ($: EngineInterface, dir: string, prefix = ''): Promise<Array<Role & { label?: string }>> => {
  let entries: Array<{ name: string; kind: string }>
  try {
    entries = await $.fs.list(dir)
  } catch {
    return []
  }
  const found: Array<Role & { label?: string }> = []
  for (const entry of entries) {
    if (!entry.name.endsWith('.md') || entry.kind === 'dir') continue
    try {
      const text = await $.fs.read(`${dir}/${entry.name}`)
      if (typeof text !== 'string') continue
      const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text)
      if (!m) continue
      const head = m[1] ?? ''
      const name = field(head, 'name') ?? entry.name.replace(/\.md$/, '')
      const said = /(?:Eres|You are)\s+(?:el|la|un|una|an?|the)?\s*\*\*([^*\n]{2,40})\*\*/.exec(m[2] ?? '')?.[1]
      const short = said?.split(/ \/ | de | \(|: /)[0]?.trim()
      found.push({
        type: prefix ? `${prefix}:${name}` : name,
        name: '',
        color: COLORS[field(head, 'color') ?? ''] ?? '',
        label: field(head, 'label') ?? (short && short.length <= 16 ? short : undefined),
        order: Number(field(head, 'order') ?? NaN),
      })
    } catch {
      // An unreadable definition is skipped, never fatal.
    }
  }
  return found
}

/** Finds the person's own subagents; the project's override the user's of the same name. */
const discover = async ($: EngineInterface): Promise<void> => {
  try {
    const home = (await $.env.get('HOME')) ?? ''
    const config = (await $.env.get('CLAUDE_CONFIG_DIR')) || `${home}/.claude`
    const byType = new Map<string, Role & { label?: string }>()
    for (const d of await definitions($, `${config}/agents`)) byType.set(d.type, d)
    for (const d of await definitions($, '.claude/agents')) byType.set(d.type, d)
    try {
      const installed = JSON.parse(String(await $.fs.read(`${config}/plugins/installed_plugins.json`)))
      for (const [key, copies] of Object.entries<Array<{ installPath?: string }>>(installed?.plugins ?? {})) {
        const path = copies?.[0]?.installPath
        if (path) for (const d of await definitions($, `${path}/agents`, key.split('@')[0] ?? key)) byType.set(d.type, d)
      }
    } catch {
      // No plugin list: only user and project agents.
    }
    const all = [...byType.values()]
    // A prefix every agent shares ("equipo-") is dropped from readable names.
    const first = all[0]?.type.split(':').pop()?.split('-')[0]
    const prefix = all.length > 1 && first && all.every(a => a.type.split(':').pop()?.startsWith(`${first}-`)) ? `${first}-` : ''
    roles = all
      .map((a, i) => ({ type: a.type, name: a.label ?? readable(a.type.split(':').pop() ?? a.type, prefix), color: a.color || SPARE[i % SPARE.length], order: a.order }))
      // Frontmatter `order` first (lowest first), then by name.
      .sort((a, b) => (Number.isFinite(a.order) ? a.order! : 1e9) - (Number.isFinite(b.order) ? b.order! : 1e9) || a.name.localeCompare(b.name, 'es'))
  } catch {
    roles = []
  }
}
const blankAgent = (): AgentStat => ({
  runs: 0,
  running: 0,
  tokens: ZERO,
  durationMs: 0,
  lastAt: null,
  lastTask: '',
  model: '',
})
const LIMIT_SHORT: Record<string, string> = { five_hour: '5H', seven_day: '7D', spend_limit: '$' }

const LIMIT_NAMES: Record<string, string> = {
  five_hour: '5 horas',
  seven_day: '7 días',
  spend_limit: 'gasto',
}

const fromUsage = (u: ModelUsage): UsageTokens => ({
  input: u.input_tokens,
  output: u.output_tokens,
  cacheRead: u.cache_read_input_tokens,
  cacheWrite: u.cache_creation_input_tokens,
})

const add = (a: UsageTokens, b: UsageTokens): UsageTokens => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: a.cacheRead + b.cacheRead,
  cacheWrite: a.cacheWrite + b.cacheWrite,
})

const sum = (t: UsageTokens): number => t.input + t.output + t.cacheRead + t.cacheWrite

const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)

const tokens = (n: number): string => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`

  return String(Math.round(n))
}

const usd = (n: number): string => `$${n.toFixed(n < 1 ? 3 : 2)}`

const span = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`

  return `${Math.floor(m / 60)}h ${m % 60}m`
}

const level = (percent: number): string => (percent >= 85 ? BAD : percent >= 60 ? WARN : GOOD)

const spark = (value: number, max: number): string =>
  SPARKS[Math.min(SPARKS.length - 1, Math.max(0, Math.round((value / Math.max(1, max)) * (SPARKS.length - 1))))] ?? '▁'

// Cells per kind for a stacked bar: every kind that spent anything keeps at
// least one cell, and the widest absorbs the rounding.
const cells = (t: UsageTokens, width: number): number[] => {
  const all = sum(t)
  if (all === 0) return KINDS.map(() => 0)
  const out = KINDS.map(k => (t[k.key] > 0 ? Math.max(1, Math.round((t[k.key] / all) * width)) : 0))
  const widest = out.indexOf(Math.max(...out))
  out[widest] = Math.max(1, (out[widest] ?? 0) + width - out.reduce((a, b) => a + b, 0))

  return out
}

type Measured = Pick<SessionMeasureInput, 'context' | 'rateLimits' | 'cost'>

const measured = (s: UsageStats, m: Measured, at: number): UsageStats => ({
  ...s,
  updatedAt: at,
  context: { tokens: m.context.tokens, window: m.context.window, percent: m.context.percent },
  limits: m.rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt })),
  costUsd: m.cost?.usd ?? s.costUsd,
})

// The cost of a turn is known at the first measurement after it ends.
const priced = (history: UsageSample[], costUsd: number | null): UsageSample[] =>
  history.map((one, i) =>
    i === history.length - 1 && one.costUsd === null && one.costAtStartUsd !== null && costUsd !== null
      ? { ...one, costUsd: Math.max(0, costUsd - one.costAtStartUsd) }
      : one,
  )

// The figures move with each response, so a turn of many tool calls is
// re-read as it goes rather than only when it ends.
const refresh = async ($: EngineInterface): Promise<void> => {
  try {
    const usage = await $.session.usage()
    const at = await $.clock.now()
    await update($, stats, s => ({ ...measured(s, usage, at), startedAt: usage.startedAt }))
  } catch {
    // A host without these figures: the pane keeps what it has.
  }
}

const isLive = (s: UsageStats, now: number): boolean =>
  s.isWorking || (s.updatedAt !== null && now - s.updatedAt < FRESH_MS)

const countdown = (resetsAt: string | undefined, now: number, seconds: boolean): string | null => {
  const left = resetsAt ? Date.parse(resetsAt) - now : NaN
  if (!(left > 0)) return null
  const s = Math.floor(left / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h === 0) return `${m}m ${s % 60}s`

  return seconds && h < 24 ? `${h}h ${m}m ${s % 60}s` : `${h}h ${m}m`
}

const fiveHour = (s: UsageStats) => s.limits.find(l => l.kind === 'five_hour') ?? s.limits[0]

/** What the bubble shows: the main metric, the context and the next reset. */
const glance = (s: UsageStats, now: number) => {
  const limit = fiveHour(s)
  const context = s.context?.percent ?? null
  const main = limit ? limit.percentUsed : context

  return {
    main,
    contextPercent: context,
    label: limit ? (LIMIT_SHORT[limit.kind] ?? limit.kind) : 'CTX',
    context: s.context?.tokens !== undefined ? tokens(s.context.tokens) : null,
    resets: countdown(limit?.resetsAt, now, false),
    isLive: isLive(s, now),
  }
}

// A quarter-step ring for the bubble's figure.
const RING = ['○', '◔', '◑', '◕', '●'] as const
const ring = (percent: number | null): string =>
  RING[!percent || percent <= 0 ? 0 : Math.min(4, Math.max(1, Math.round(percent / 25)))] ?? '○'

/** The side panel's figures, shaped for the drawing. */
const sheet = (s: UsageStats, now: number) => {
  const history = s.history ?? []
  const last = history.at(-1)
  const all = sum(s.total)
  const prompted = s.total.input + s.total.cacheRead + s.total.cacheWrite
  const limitCard = (kind: string, title: string) => {
    const limit = s.limits.find(l => l.kind === kind)
    const resets = countdown(limit?.resetsAt, now, true)

    return {
      percent: limit ? limit.percentUsed : null,
      title,
      lines: limit ? (resets ? ['reinicia en', resets] : ['sin reinicio']) : ['sin lectura'],
    }
  }
  const context = s.context
  const free = context && context.tokens !== undefined ? Math.max(0, context.window - context.tokens) : null
  const updated = s.updatedAt === null ? 'sin lecturas' : `actualizado hace ${span(now - s.updatedAt)}`

  return {
    isLive: isLive(s, now),
    subtitle: [s.startedAt !== null && `sesión ${span(now - s.startedAt)}`, updated].filter(Boolean).join(' · '),
    cards: [
      limitCard('five_hour', '5 horas'),
      limitCard('seven_day', '7 días'),
      {
        percent: context?.percent ?? null,
        title: 'Contexto',
        lines: free !== null ? [tokens(free), 'libres'] : ['sin lectura'],
      },
    ],
    context: {
      percent: context?.percent ?? null,
      used: context ? `${tokens(context.tokens ?? 0)} de ${tokens(context.window)}` : 'sin lectura todavía',
      free: free !== null ? `${tokens(free)} libres` : null,
    },
    session: {
      total: tokens(all),
      kinds: KINDS.map(kind => ({
        name: kind.name.charAt(0).toUpperCase() + kind.name.slice(1),
        color: INK[kind.key],
        value: tokens(s.total[kind.key]),
        share: all ? (s.total[kind.key] / all) * 100 : 0,
      })),
    },
    footer: {
      prompts: String(s.prompts),
      cost: s.costUsd === null ? '—' : usd(s.costUsd),
      cache: prompted > 0 ? `${Math.round((s.total.cacheRead / prompted) * 100)}%` : '—',
    },
    team: team(s, now),
    last: s.isWorking
      ? '— en curso'
      : last
        ? [tokens(sum(last.tokens)), last.costUsd !== null && usd(last.costUsd), span(last.durationMs)]
            .filter(Boolean)
            .join(' · ')
        : '—',
  }
}

/** One row per role of the team, then the other agents together. */
const team = (s: UsageStats, now: number) => {
  const agents = s.agents ?? {}
  const roleTypes = new Set<string>(roles.map(r => r.type))
  const others = Object.entries(agents).filter(([type]) => !roleTypes.has(type))
  const row = (name: string, color: string, stat: AgentStat | undefined, isTeam: boolean) => {
    const a = stat ?? blankAgent()
    const ago = a.lastAt === null ? '—' : now - a.lastAt < 60_000 ? 'ahora' : `hace ${span(now - a.lastAt).split(' ')[0]}`

    return {
      name,
      color,
      status: a.running > 0 ? ('running' as const) : a.runs > 0 ? ('used' as const) : ('idle' as const),
      isTeam,
      runs: a.runs,
      tokens: a.runs === 0 ? '—' : a.running > 0 && sum(a.tokens) === 0 ? '…' : tokens(sum(a.tokens)),
      last: a.running > 0 ? 'trabajando' : ago,
      detail: a.runs === 0
        ? `${name}: sin usar en este chat`
        : [
            `${name}: ${a.runs} ${a.runs === 1 ? 'uso' : 'usos'}`,
            `${tokens(sum(a.tokens))} tokens (entrada ${tokens(a.tokens.input)}, salida ${tokens(a.tokens.output)}, caché ${tokens(a.tokens.cacheRead + a.tokens.cacheWrite)})`,
            a.durationMs > 0 && `${span(a.durationMs)} trabajando`,
            a.model && `modelo ${a.model}`,
            a.lastTask && `último encargo: ${a.lastTask}`,
          ]
            .filter(Boolean)
            .join(' · '),
      note: a.runs === 0
        ? 'sin usar en este chat'
        : [a.durationMs > 0 && span(a.durationMs), a.model.replace(/^claude-/, ''), a.lastTask]
            .filter(Boolean)
            .join(' · '),
    }
  }
  const rows = roles.map(r => row(r.name, r.color, agents[r.type], true))
  // Nobody's own agents found: each agent used gets its own row.
  if (roles.length === 0) {
    others.forEach(([type, a], i) => rows.push(row(type, SPARE[i % SPARE.length] ?? '#8b9099', a, false)))
    return rows
  }
  if (others.length > 0) {
    const merged = others.reduce<AgentStat>(
      (acc, [, a]) => ({
        runs: acc.runs + a.runs,
        running: acc.running + a.running,
        tokens: add(acc.tokens, a.tokens),
        durationMs: acc.durationMs + a.durationMs,
        lastAt: Math.max(acc.lastAt ?? 0, a.lastAt ?? 0) || null,
        lastTask: (a.lastAt ?? 0) >= (acc.lastAt ?? 0) ? a.lastTask : acc.lastTask,
        model: a.model || acc.model,
      }),
      blankAgent(),
    )
    rows.push(row(`Otros (${others.map(([type]) => type).join(', ')})`, '#8b9099', merged, false))
  }

  return rows
}

/** The panel in words, for a reader that cannot see the drawing. */
const describe = (s: UsageStats): string =>
  [
    ...s.limits.map(l => `${LIMIT_NAMES[l.kind] ?? l.kind}: ${l.percentUsed}%`),
    s.context?.percent !== undefined && `contexto: ${s.context.percent}%`,
    `sesión: ${tokens(sum(s.total))} tokens en ${s.prompts} prompts`,
    s.costUsd !== null && `coste estimado ${usd(s.costUsd)}`,
  ]
    .filter(Boolean)
    .join('; ')

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'consumo',
      description: 'Abre el detalle de consumo; con izquierda o derecha mueve la burbuja',
      argumentHint: '[izquierda|derecha]',
    })
    $.clock.every(1000, () => void update($, tick, n => n + 1))
    const kept = await $.store.get('side')
    if (kept === 'left' || kept === 'right') await update($, side, () => kept)
    // Find the person's own subagents, then redraw with them.
    void discover($).then(() => update($, tick, n => n + 1))
    void refresh($)

    return next(e)
  })

  on('command.run', { command: 'consumo' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    const chosen = SIDES[word]
    if (chosen) {
      await update($, side, () => chosen)
      await $.store.set('side', chosen)

      return { text: `Burbuja de consumo en la esquina ${chosen === 'left' ? 'izquierda' : 'derecha'}.` }
    }
    if (word) return { text: 'Uso: /consumo para el detalle, /consumo izquierda o /consumo derecha para mover la burbuja.' }
    await refresh($)
    const { isPlaced } = await $.ui.open({ id: PANE, title: TITLE })

    return { text: isPlaced ? 'Panel de consumo abierto.' : 'Panel de consumo listo; esta superficie no lo muestra ahora.' }
  })

  on('turn.start', async ($, e, next) => {
    const at = await $.clock.now()
    await update($, stats, s => ({
      ...s,
      prompts: s.prompts + 1,
      costAtTurnStartUsd: s.costUsd,
      isWorking: true,
      updatedAt: at,
    }))

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    void refresh($)

    return ran
  })

  // A subagent starting: count it under its type and remember its id, so its
  // tokens land on the right role when its turn completes.
  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny !== undefined) return started
    const at = await $.clock.now()
    const type = e.subagentType || 'general-purpose'
    await update($, stats, s => {
      const agents = s.agents ?? {}
      const was = agents[type] ?? blankAgent()

      return {
        ...s,
        agents: {
          ...agents,
          [type]: { ...was, runs: was.runs + 1, running: was.running + 1, lastAt: at, lastTask: e.description, model: started.model },
        },
        agentTypes: started.agentId ? { ...(s.agentTypes ?? {}), [started.agentId]: type } : (s.agentTypes ?? {}),
      }
    })

    return started
  })

  on('turn.complete', async ($, e, next) => {
    const { usage, agentId, durationMs } = e
    const at = await $.clock.now()
    if (agentId) {
      const known = (await read($, stats)).agentTypes?.[agentId]
      let type = known
      if (!type) {
        try {
          type = (await $.agent.list()).find(a => a.id === agentId)?.type
        } catch {
          // The roster is gone with the agent: it counts as one of the others.
        }
      }
      const role = type ?? OTHERS
      await update($, stats, s => {
        const agents = s.agents ?? {}
        const was = agents[role] ?? { ...blankAgent(), runs: 1, running: 1 }

        return {
          ...s,
          agents: {
            ...agents,
            [role]: {
              ...was,
              running: Math.max(0, was.running - 1),
              tokens: usage ? add(was.tokens, fromUsage(usage)) : was.tokens,
              durationMs: was.durationMs + durationMs,
              lastAt: at,
              model: usage?.model ?? was.model,
            },
          },
        }
      })
    }
    if (!agentId) await update($, stats, s => ({ ...s, isWorking: false, updatedAt: at }))
    if (usage) {
      const spent = fromUsage(usage)
      await update($, stats, s => {
        if (agentId) return { ...s, total: add(s.total, spent), subagents: add(s.subagents, spent) }
        const sample: UsageSample = {
          tokens: spent,
          durationMs,
          model: usage.model,
          costAtStartUsd: s.costAtTurnStartUsd,
          costUsd: null,
        }

        return { ...s, total: add(s.total, spent), history: [...(s.history ?? []), sample].slice(-KEPT) }
      })
    }

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const at = await $.clock.now()
    await update($, stats, s => {
      const m = measured(s, e, at)
      const percent = e.context.percent
      const trend = s.contextTrend ?? []

      return {
        ...m,
        history: priced(s.history ?? [], m.costUsd),
        contextTrend: e.changed.includes('context') && percent !== undefined ? [...trend, percent].slice(-KEPT) : trend,
      }
    })

    return next(e)
  })

  // The bubble: the ring drawn in a bottom corner and, beside it, one native
  // button with the figures that opens the detail. Nothing is drawn over the
  // ring: a Button holds text alone, so the ring is a picture and the button
  // next to it is what a touch reaches.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const s = await read($, stats)
    const corner = await read($, side)
    await read($, tick)
    const b = glance(s, await $.clock.now())
    const tone = b.main === null || !b.isLive ? '#6b7280' : level(b.main)
    const figure = b.main === null ? '—' : `${b.main}%`
    const label = [`Consumo ${figure} de ${b.label}`, b.context && `contexto ${b.context}`, b.resets && `reinicia en ${b.resets}`]
      .filter(Boolean)
      .join(', ')
    const open = () => void $.ui.open({ id: PANE, title: TITLE })
    const toEnd = corner === 'right' ? 'flex-end' : 'flex-start'

    if (e.surface === 'terminal') {
      const { Box, Text, Button } = $.ui.resolve(e)

      return (
        <Box flexDirection="row" justifyContent={toEnd} width={e.props.bodyColumns}>
          <Button key="bubble" label={label} plain onPress={open}>
            <Text color={tone}>{`${ring(b.main)} `}</Text>
            <Text bold>{figure}</Text>
            <Text dimColor>{` ${b.label}`}</Text>
            {b.context && <Text dimColor>{'  ·  '}</Text>}
            {b.context && <Text color={INK.violet}>{b.context}</Text>}
            {b.resets && <Text dimColor>{'  ·  '}</Text>}
            {b.resets && <Text dimColor>{`↻ ${b.resets}`}</Text>}
          </Button>
        </Box>
      )
    }

    const { Box, Text, Button, Svg } = $.ui.resolve(e)
    const picture = (
      <Svg
        source={bubble({ main: b.main, label: b.label, context: b.contextPercent, isLive: b.isLive, size: 40 })}
        alt={label}
        width={40}
        height={40}
      />
    )
    const chip = (
      <Button key="bubble" label={label} plain onPress={open}>
        <Text bold>{figure}</Text>
        <Text dimColor>{` ${b.label}`}</Text>
        {b.context && <Text dimColor>{'  ·  '}</Text>}
        {b.context && <Text color={INK.violet}>{b.context}</Text>}
        {b.resets && <Text dimColor>{'  ·  '}</Text>}
        {b.resets && <Text dimColor>{`↻ ${b.resets}`}</Text>}
      </Button>
    )

    return (
      <Box flexDirection="row" justifyContent={toEnd} alignItems="center" gap={1} width={e.props.bodyColumns}>
        {corner === 'right' ? chip : picture}
        {corner === 'right' ? picture : chip}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const s = await read($, stats)
    await read($, tick)

    if (e.surface !== 'terminal') {
      const { Svg } = $.ui.resolve(e)
      const now = await $.clock.now()

      const figures = sheet(s, now)

      // No fixed box: the drawing takes its own width up to the pane's and its
      // height follows, so a narrower pane never letterboxes it.
      return <Svg key="panel" source={panel(figures)} alt={describe(s)} />
    }

    const { Box, Text } = $.ui.resolve(e)
    const width = Math.max(20, Math.min(e.props.bodyColumns, 46))
    const now = await $.clock.now()
    // A session that loaded an earlier version of this mod holds its shape.
    const history = s.history ?? []
    const trend = s.contextTrend ?? []

    const head = (title: string, value?: string, color: string = HEAD) => (
      <Box flexDirection="row" justifyContent="space-between" width={width}>
        <Text bold color={HEAD}>
          {title}
        </Text>
        {value !== undefined && (
          <Text bold color={color}>
            {value}
          </Text>
        )}
      </Box>
    )
    const note = (parts: (string | false | null)[], color?: string) => (
      <Text dimColor={color === undefined} color={color}>
        {parts.filter(Boolean).join(' · ')}
      </Text>
    )
    const meter = (percent: number) => {
      const filled = Math.min(width, Math.max(0, Math.round((percent / 100) * width)))

      return (
        <Box flexDirection="row">
          <Text color={level(percent)}>{'█'.repeat(filled)}</Text>
          <Text dimColor>{'░'.repeat(width - filled)}</Text>
        </Box>
      )
    }
    // Where the tokens went: one stacked bar, then a row per kind with its share.
    const mix = (t: UsageTokens) => {
      const all = sum(t)
      const counts = cells(t, width)

      return (
        <Box flexDirection="column">
          <Box flexDirection="row">
            {KINDS.map((kind, i) => (
              <Text color={kind.color}>{'█'.repeat(counts[i] ?? 0)}</Text>
            ))}
          </Box>
          {KINDS.map(kind => (
            <Box flexDirection="row" justifyContent="space-between" width={width}>
              <Text color={kind.color}>■ {kind.name}</Text>
              <Text>{`${tokens(t[kind.key])}  ${String(all ? Math.round((t[kind.key] / all) * 100) : 0).padStart(3)}%`}</Text>
            </Box>
          ))}
        </Box>
      )
    }

    const context = s.context
    const percent = context?.percent
    const growth = trend.length > 1 ? ((trend.at(-1) ?? 0) - (trend[0] ?? 0)) / (trend.length - 1) : 0
    const last = history.at(-1)
    const sizes = history.map(one => sum(one.tokens))
    const average = mean(sizes)
    const delta = last && history.length > 1 ? Math.round((sum(last.tokens) / average - 1) * 100) : null
    const costs = history.flatMap(one => (one.costUsd === null ? [] : [one.costUsd]))
    const shown = sizes.slice(-width)
    const peak = Math.max(1, ...shown)
    const prompted = s.total.input + s.total.cacheRead + s.total.cacheWrite
    const subagents = sum(s.subagents)

    return (
      <Box flexDirection="column" width={width} gap={1}>
        <Box flexDirection="column">
          {head('CONTEXTO', percent !== undefined ? `${percent}%` : '—', percent !== undefined ? level(percent) : HEAD)}
          {meter(percent ?? 0)}
          {context
            ? note([
                `${tokens(context.tokens ?? 0)} de ${tokens(context.window)}`,
                context.tokens !== undefined && `${tokens(Math.max(0, context.window - context.tokens))} libres`,
              ])
            : note(['sin lectura todavía'])}
          {trend.length > 1 && (
            <Box flexDirection="row" gap={1}>
              <Text color={HEAD}>{trend.slice(-16).map(p => spark(p, 100)).join('')}</Text>
              <Text dimColor>{`${growth >= 0 ? '+' : ''}${growth.toFixed(1)} pts/prompt`}</Text>
            </Box>
          )}
          {percent !== undefined &&
            growth > 0 &&
            note([`≈ ${Math.max(0, Math.floor((100 - percent) / growth))} prompts hasta llenarse`], level(percent))}
        </Box>

        <Box flexDirection="column">
          {head('ÚLTIMO PROMPT', last ? tokens(sum(last.tokens)) : '—', '#ffffff')}
          {last ? mix(last.tokens) : note(['aún no ha terminado ninguno'])}
          {last && note([span(last.durationMs), last.costUsd !== null && usd(last.costUsd), last.model])}
          {delta !== null &&
            note([`${delta > 0 ? '▲ +' : delta < 0 ? '▼ ' : '= '}${delta}% frente a la media`], delta > 0 ? BAD : GOOD)}
        </Box>

        {history.length > 1 && (
          <Box flexDirection="column">
            {head('HISTORIAL', `${history.length} prompts`)}
            <Box flexDirection="row">
              {shown.map(size => (
                <Text color={level((size / peak) * 100)}>{spark(size, peak)}</Text>
              ))}
            </Box>
            {note([`máx ${tokens(Math.max(...sizes))}`, `media ${tokens(average)}`, `mín ${tokens(Math.min(...sizes))}`])}
            {costs.length > 0 && note([`coste medio ${usd(mean(costs))}`, `máx ${usd(Math.max(...costs))}`])}
          </Box>
        )}

        <Box flexDirection="column">
          {head('SESIÓN', tokens(sum(s.total)), '#ffffff')}
          {mix(s.total)}
          {note([
            `${s.prompts} ${s.prompts === 1 ? 'prompt' : 'prompts'}`,
            s.costUsd !== null && usd(s.costUsd),
            s.startedAt !== null && span(now - s.startedAt),
          ])}
          {prompted > 0 &&
            note([`acierto de caché ${Math.round((s.total.cacheRead / prompted) * 100)}%`], KINDS[2].color)}
          {subagents > 0 &&
            note([`subagentes ${tokens(subagents)} (${Math.round((subagents / sum(s.total)) * 100)}%)`])}
        </Box>

        <Box flexDirection="column">
          {head('EQUIPO')}
          {team(s, now).map(row => (
            <Box flexDirection="row" justifyContent="space-between" width={width}>
              <Text color={row.status === 'idle' ? undefined : row.color} dimColor={row.status === 'idle'}>
                {`${row.status === 'running' ? '●' : row.status === 'used' ? '◉' : '○'} ${row.name}`}
              </Text>
              <Text dimColor={row.status === 'idle'}>{`${row.runs > 0 ? `${row.runs}×` : '—'}  ${row.tokens}  ${row.last}`}</Text>
            </Box>
          ))}
        </Box>

        {s.limits.length > 0 && (
          <Box flexDirection="column">
            {head('LÍMITES DE USO')}
            {s.limits.map(limit => {
              const resets = limit.resetsAt ? Date.parse(limit.resetsAt) - now : NaN

              return (
                <Box flexDirection="column">
                  <Box flexDirection="row" justifyContent="space-between" width={width}>
                    <Text>{LIMIT_NAMES[limit.kind] ?? limit.kind}</Text>
                    <Text bold color={level(limit.percentUsed)}>{`${limit.percentUsed}%`}</Text>
                  </Box>
                  {meter(limit.percentUsed)}
                  {resets > 0 && note([`se reinicia en ${span(resets)}`])}
                </Box>
              )
            })}
          </Box>
        )}
      </Box>
    )
  })
}
