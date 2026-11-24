// Captura del panel de /consumo con datos de ejemplo, dibujada por el propio código del mod
// (usage-monitor/hooks/svg.ts, función panel). El equipo es genérico, no el de ninguna persona.
// Ejecutar desde la raíz del repo (Node 24):
//   node --experimental-strip-types assets/generar-panel.ts
import { writeFileSync } from 'node:fs'
import { panel } from '../usage-monitor/hooks/svg.ts'
import type { Panel, TeamRow } from '../usage-monitor/hooks/svg.ts'

const agente = (
  name: string, color: string, status: TeamRow['status'], runs: number,
  tokens: string, last: string, note: string,
): TeamRow => ({
  name, color, status, isTeam: true, runs, tokens, last, note,
  detail: runs === 0 ? `${name}: sin usar en este chat` : `${name}: ${runs} usos · ${tokens} tokens · ${note}`,
})

const datos: Panel = {
  isLive: true,
  subtitle: 'sesión 1h 47m · actualizado hace 3s',
  cards: [
    { percent: 38, title: '5 horas', lines: ['reinicia en', '2h 14m'] },
    { percent: 71, title: '7 días', lines: ['reinicia en', '54h 20m'] },
    { percent: 54, title: 'Contexto', lines: ['91.8k', 'libres'] },
  ],
  context: { percent: 54, used: '108.2k de 200.0k', free: '91.8k libres' },
  session: {
    total: '2.41M',
    kinds: [
      { name: 'Entrada', color: '#60a5fa', value: '142.3k', share: 5.9 },
      { name: 'Salida', color: '#f472b6', value: '61.8k', share: 2.6 },
      { name: 'Caché leída', color: '#34d399', value: '1.98M', share: 82.1 },
      { name: 'Caché escrita', color: '#fbbf24', value: '226.4k', share: 9.4 },
    ],
  },
  footer: { prompts: '23', cost: '$4.82', cache: '84%' },
  team: [
    agente('Arquitecto', '#a78bfa', 'used', 2, '96.4k', 'hace 18m', '6m 05s · opus-5-5 · Diseñar el esquema de datos'),
    agente('Programador', '#34d399', 'running', 5, '412.7k', 'trabajando', '14m 32s · sonnet-5-5 · Migrar el módulo de pagos'),
    agente('Revisor', '#fbbf24', 'used', 3, '188.0k', 'hace 6m', '4m 41s · opus-5-5 · Revisar el diff de la rama'),
    agente('Probador', '#22d3ee', 'used', 1, '52.3k', 'hace 31m', '2m 10s · haiku-5-5 · Lanzar las pruebas de pagos'),
    agente('Documentador', '#f472b6', 'idle', 0, '—', '—', 'sin usar en este chat'),
    {
      name: 'Otros (Explore)', color: '#8b9099', status: 'used', isTeam: false, runs: 4, tokens: '73.9k',
      last: 'hace 9m', note: '1m 52s · haiku-5-5 · Buscar el cálculo del IVA',
      detail: 'Otros (Explore): 4 usos · 73.9k tokens',
    },
  ],
  last: '41.6k · $0.190 · 38s',
}

writeFileSync(new URL('./panel-ejemplo-oscuro.svg', import.meta.url), panel(datos) + '\n')
console.log('panel-ejemplo-oscuro.svg escrito')
