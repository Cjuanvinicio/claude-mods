import { expect, mock, test } from 'claude-code/testing'

const SITE = { scroll: { offset: 0, bodyRows: 40 }, view: {} }
const PANE = {
  plugin: 'usage-monitor',
  component: 'Pane',
  requestId: 'usage-monitor',
  props: { title: 'Consumo', isFocused: false, bodyColumns: 40, placement: 'dock', ...SITE },
} as const
const BAND = {
  plugin: 'usage-monitor',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 90, ...SITE },
} as const

const START = 3_600_000
const usage = (input: number, output: number, cacheRead: number, cacheWrite: number) => ({
  input_tokens: input,
  output_tokens: output,
  cache_read_input_tokens: cacheRead,
  cache_creation_input_tokens: cacheWrite,
  model: 'claude-opus-5-5',
})
const limits = [
  { kind: 'five_hour', percentUsed: 7, resetsAt: new Date(START + 13_574_000).toISOString() }, // 3h 46m 14s
  { kind: 'seven_day', percentUsed: 11, resetsAt: new Date(START + 296_760_000).toISOString() }, // 82h 26m
]

test('la burbuja y el panel muestran el consumo en cada superficie', async ($, on) => {
  const clock = mock.clock(on, { now: START })
  on('turn.start', (_$, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_$, e) => ({ text: e.answer }))
  on('session.measure', (_$, e) => ({ changed: e.changed }))
  const opened: string[] = []
  on('ui.open', (_$, e) => (opened.push(e.id), { value: { isPlaced: true } }))
  mock.store(on)

  // Antes de cualquier lectura.
  const quiet = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await quiet.find({ type: 'Text', text: /^—$/ })).toBeDefined()
  expect(await quiet.find({ type: 'Text', text: /^ CTX$/ })).toBeDefined()
  await quiet.unmount()

  await $.session.measure({ context: { window: 200_000 }, rateLimits: limits, cost: { usd: 1 }, changed: ['cost'] })
  await $.turn.start({ text: 'hola', turnId: 't1' })

  // Con un turno en curso el panel lo dice.
  const working = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await working.find({ type: 'Svg' }))?.props.source)).toContain('— en curso')
  await working.unmount()

  await $.turn.complete({
    answer: 'ok', durationMs: 72_000, isAborted: false, turnId: 't1', reason: 'answer',
    usage: usage(1_000, 2_000, 30_000, 500),
  })
  await $.turn.complete({
    answer: 'informe', durationMs: 5_000, isAborted: false, turnId: 't2', agentId: 'a1', reason: 'answer',
    usage: usage(100, 200, 0, 0),
  })
  await $.session.measure({
    context: { tokens: 50_000, window: 200_000, percent: 25 }, rateLimits: limits, cost: { usd: 1.25 },
    changed: ['context', 'cost'],
  })

  // La burbuja: un solo botón con la métrica, el contexto y el reinicio.
  for (const surface of ['terminal', 'desktop'] as const) {
    const band = await $.ui.mount({ ...BAND, surface })
    const button = await band.find({ type: 'Button', key: 'bubble' })
    expect(button?.text).toBe(surface === 'terminal' ? '◔ 7% 5H  ·  50.0k  ·  ↻ 3h 46m' : '7% 5H  ·  50.0k  ·  ↻ 3h 46m')
    expect(button?.props.label).toBe('Consumo 7% de 5H, contexto 50.0k, reinicia en 3h 46m')
    expect((await band.drawn()).props.justifyContent).toBe('flex-end')
    if (surface === 'desktop') {
      const ring = String((await band.find({ type: 'Svg' }))?.props.source)
      expect(ring).toContain('>7%<')
      expect(ring).toContain('#a78bfa') // el anillo interior del contexto
    }
    await band.press({ key: 'bubble' })
    await band.unmount()
  }
  expect(opened).toEqual(['usage-monitor', 'usage-monitor'])

  // La esquina se elige con /consumo izquierda y se recuerda.
  expect((await $.command.run({ command: 'consumo', args: 'izquierda' } as never)).text).toContain('izquierda')
  const left = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await left.drawn()).props.justifyContent).toBe('flex-start')
  await left.unmount()

  // El panel lateral en la app: tarjetas, contexto, sesión y pie.
  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const sheet = String((await desk.find({ type: 'Svg' }))?.props.source)
  for (const piece of [
    'EN VIVO', 'actualizado hace 0s', '>7%<', '>11%<', '>25%<', '3h 46m 14s', '82h 26m', '150.0k',
    '50.0k de 200.0k', '150.0k libres', '33.8k', 'Caché leída', '30.0k', '>89%<', '$1.25', '>95%<',
    '33.5k · $0.250 · 1m 12s',
  ]) {
    expect(sheet).toContain(piece)
  }
  await desk.unmount()

  // Sin datos frescos durante más de 30 s, el punto pasa a gris.
  await clock.advance(31_000)
  const stale = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await stale.find({ type: 'Svg' }))?.props.source)).toContain('EN PAUSA')
  await stale.unmount()

  // En la terminal, el panel de texto.
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await term.find({ type: 'Text', text: /^50\.0k de 200\.0k · 150\.0k libres$/ })).toBeDefined()
  expect(await term.find({ type: 'Text', text: /^33\.8k$/ })).toBeDefined()
  await term.unmount()
})
