export type UsageTokens = {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/** Un turno del hilo principal que terminó. */
export type UsageSample = {
  tokens: UsageTokens
  durationMs: number
  model: string
  /** Coste de la sesión al empezar el turno; null si aún no había lectura. */
  costAtStartUsd: number | null
  /** Lo que costó el turno; null hasta la primera medición posterior. */
  costUsd: number | null
}

export type UsageContext = { tokens?: number; window: number; percent?: number }

export type UsageLimit = { kind: string; percentUsed: number; resetsAt?: string }

/** Lo que lleva un tipo de agente en este chat. */
export type AgentStat = {
  /** Veces que se ha lanzado. */
  runs: number
  /** Ejecuciones en curso. */
  running: number
  tokens: UsageTokens
  /** Tiempo total de sus ejecuciones terminadas. */
  durationMs: number
  /** Cuándo terminó o empezó por última vez, en milisegundos de `$.clock.now()`. */
  lastAt: number | null
  /** La descripción de su último encargo. */
  lastTask: string
  model: string
}

export type UsageStats = {
  /** Prompts enviados por la persona. */
  prompts: number
  /** Suma de todos los turnos, subagentes incluidos. */
  total: UsageTokens
  /** La parte de `total` que gastaron los subagentes. */
  subagents: UsageTokens
  /** Los últimos turnos del hilo principal, el más reciente al final. */
  history: UsageSample[]
  /** El porcentaje de contexto tras cada medición que lo movió. */
  contextTrend: number[]
  /** Coste de la sesión cuando empezó el turno en curso. */
  costAtTurnStartUsd: number | null
  context: UsageContext | null
  limits: UsageLimit[]
  costUsd: number | null
  startedAt: number | null
  /** Si hay un turno en curso. */
  isWorking: boolean
  /** Cuándo llegó la última lectura, en milisegundos de `$.clock.now()`. */
  updatedAt: number | null
  /** Por tipo de agente (`equipo-lider`, `Explore`...). */
  agents: Record<string, AgentStat>
  /** De qué tipo es cada agente lanzado, por su id. */
  agentTypes: Record<string, string>
}

declare module 'claude-code' {
  interface PluginState {
    'usage-monitor': { stats: UsageStats; tick: number; side: 'left' | 'right' }
  }
}
