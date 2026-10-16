import { expect, mock, test } from 'claude-code/testing'

const SITE = { scroll: { offset: 0, bodyRows: 60 }, view: {} }
const PANE = {
  plugin: 'usage-monitor',
  component: 'Pane',
  requestId: 'usage-monitor',
  props: { title: 'Consumo', isFocused: false, bodyColumns: 46, placement: 'dock', ...SITE },
} as const

test('cada agente del equipo tiene su fila con sus datos', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('agent.spawn', (_$, e) => ({ model: 'claude-opus-5-5', agentId: `id-${e.subagentType}` }))
  on('turn.complete', (_$, e) => ({ text: e.answer }))

  await $.agent.spawn({ prompt: 'encuadra el reto', description: 'Encuadre del reto', subagentType: 'equipo-lider' })

  // Mientras trabaja.
  const busy = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const during = String((await busy.find({ type: 'Svg' }))?.props.source)
  expect(during).toContain('1 trabajando')
  expect(during).toContain('>trabajando<')
  await busy.unmount()

  await $.turn.complete({
    answer: 'encuadre', durationMs: 42_000, isAborted: false, turnId: 't-lider', agentId: 'id-equipo-lider', reason: 'answer',
    usage: { input_tokens: 2_000, output_tokens: 1_500, cache_read_input_tokens: 8_000, cache_creation_input_tokens: 500, model: 'claude-opus-5-5' },
  })
  await $.agent.spawn({ prompt: 'explora', description: 'Buscar archivos', subagentType: 'Explore' })
  await $.turn.complete({
    answer: 'ok', durationMs: 5_000, isAborted: false, turnId: 't-x', agentId: 'id-Explore', reason: 'answer',
    usage: { input_tokens: 300, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'claude-haiku-5-5' },
  })

  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const sheet = String((await desk.find({ type: 'Svg' }))?.props.source)
  for (const piece of [
    'EQUIPO', '1 de 11 activos', '>Líder<', '>1×<', '>12.0k<', '>ahora<', '>Rematador<',
    'Líder: 1 uso · 12.0k tokens (entrada 2.0k, salida 1.5k, caché 8.5k) · 42s trabajando · modelo claude-opus-5-5 · último encargo: Encuadre del reto',
    'Rematador: sin usar en este chat', '>Otros (Explore)<', '>500<',
  ]) {
    expect(sheet).toContain(piece)
  }
  await desk.unmount()

  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await term.find({ type: 'Text', text: /^◉ Líder$/ })).toBeDefined()
  expect(await term.find({ type: 'Text', text: /^1× {2}12\.0k {2}ahora$/ })).toBeDefined()
  expect(await term.find({ type: 'Text', text: /^○ Monitor$/ })).toBeDefined()
  await term.unmount()
})
