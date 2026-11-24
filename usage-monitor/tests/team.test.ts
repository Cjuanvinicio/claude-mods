import { expect, mock, test } from 'claude-code/testing'

const SITE = { scroll: { offset: 0, bodyRows: 60 }, view: {} }
const PANE = {
  plugin: 'usage-monitor',
  component: 'Pane',
  requestId: 'usage-monitor',
  props: { title: 'Consumo', isFocused: false, bodyColumns: 46, placement: 'dock', ...SITE },
} as const

// A different person's machine: their own subagents, none of ours.
const HOME = '/home/ana'
const FILES: Record<string, string> = {
  [`${HOME}/.claude/agents/rev-codigo.md`]:
    '---\nname: rev-codigo\ndescription: Revisa código\ncolor: green\norder: 2\n---\nYou are **Code reviewer**: you review diffs.\n',
  [`${HOME}/.claude/agents/rev-docs.md`]:
    '---\nname: rev-docs\ndescription: Revisa documentación\nlabel: Documentación\norder: 1\n---\nRevisas documentos.\n',
  [`${HOME}/.claude/agents/rev-tests.md`]: '---\nname: rev-tests\ndescription: Escribe tests\n---\nSin rol en negrita.\n',
}

const machine = (on: Parameters<Parameters<typeof test>[1]>[1], files: Record<string, string>) => {
  // What session.start needs beneath the plugin.
  on('command.register', () => ({ value: undefined }))
  mock.store(on)
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('env.get', (_$, e) => ({ value: e.name === 'HOME' ? HOME : undefined }))
  on('fs.list', (_$, e) => {
    const dir = `${e.path}/`
    const names = Object.keys(files).filter(f => f.startsWith(dir)).map(f => f.slice(dir.length))
    if (names.length === 0) throw new Error('ENOENT')
    return { value: names.map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })) }
  })
  on('fs.read', (_$, e) => {
    const text = files[e.path]
    if (text === undefined) throw new Error('ENOENT')
    return { value: text }
  })
}

test('el equipo se adapta a los subagentes de quien instala el mod', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  machine(on, FILES)
  on('agent.spawn', (_$, e) => ({ model: 'claude-opus-5-5', agentId: `id-${e.subagentType}` }))
  on('turn.complete', (_$, e) => ({ text: e.answer }))

  await $.session.start({ source: 'startup', cwd: '/home/ana/proyecto' } as never)
  await $.agent.spawn({ prompt: 'revisa', description: 'Revisar el diff', subagentType: 'rev-codigo' })
  await $.turn.complete({
    answer: 'ok', durationMs: 42_000, isAborted: false, turnId: 't-rev', agentId: 'id-rev-codigo', reason: 'answer',
    usage: { input_tokens: 2_000, output_tokens: 1_500, cache_read_input_tokens: 8_000, cache_creation_input_tokens: 500, model: 'claude-opus-5-5' },
  })
  await $.agent.spawn({ prompt: 'explora', description: 'Buscar archivos', subagentType: 'Explore' })
  await $.turn.complete({
    answer: 'ok', durationMs: 5_000, isAborted: false, turnId: 't-x', agentId: 'id-Explore', reason: 'answer',
    usage: { input_tokens: 300, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'claude-haiku-5-5' },
  })

  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const sheet = String((await desk.find({ type: 'Svg' }))?.props.source)
  // Its own three agents, named from label / bold role / file name; none of the decision team.
  for (const piece of ['1 de 3 activos', '>Documentación<', '>Code reviewer<', '>Tests<', '>Otros (Explore)<', '>12.0k<', '>500<']) {
    expect(sheet).toContain(piece)
  }
  expect(sheet).not.toContain('Líder')
  // `order` decides the order: Documentación (1) before Code reviewer (2), then the rest.
  expect(sheet.indexOf('>Documentación<')).toBeLessThan(sheet.indexOf('>Code reviewer<'))
  expect(sheet.indexOf('>Code reviewer<')).toBeLessThan(sheet.indexOf('>Tests<'))
  await desk.unmount()

  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await term.find({ type: 'Text', text: /^◉ Code reviewer$/ })).toBeDefined()
  expect(await term.find({ type: 'Text', text: /^○ Documentación$/ })).toBeDefined()
  await term.unmount()
})

test('sin subagentes propios, cada agente usado tiene su fila', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  machine(on, {})
  on('agent.spawn', (_$, e) => ({ model: 'claude-sonnet-5-5', agentId: `id-${e.subagentType}` }))
  on('turn.complete', (_$, e) => ({ text: e.answer }))

  await $.session.start({ source: 'startup', cwd: '/home/ana/proyecto' } as never)
  await $.agent.spawn({ prompt: 'explora', description: 'Buscar', subagentType: 'Explore' })
  await $.turn.complete({
    answer: 'ok', durationMs: 1_000, isAborted: false, turnId: 't-x', agentId: 'id-Explore', reason: 'answer',
    usage: { input_tokens: 300, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'claude-sonnet-5-5' },
  })

  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const sheet = String((await desk.find({ type: 'Svg' }))?.props.source)
  expect(sheet).toContain('>Explore<')
  expect(sheet).not.toContain('Otros (')
  await desk.unmount()
})
