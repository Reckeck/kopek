/** The twelve areas an owner opens to an agent, in the order the rights editor shows them (docs/agent-access.md). */
export const AGENT_AREAS = [
  'operations',
  'accounts',
  'planning',
  'automations',
  'reports',
  'investments',
  'crypto',
  'property',
  'taxes',
  'settings',
  'contacts',
  'documents',
] as const satisfies readonly AgentArea[]

/** Areas with people's names and papers: closed to reading until the owner opens them on purpose (E5, C8). */
export const SENSITIVE_AREAS: ReadonlySet<AgentArea> = new Set<AgentArea>(['contacts', 'documents'])

/** Areas whose meaning is not obvious from the name: an ⓘ beside them (owner rule: only where needed). */
export const EXPLAINED_AREAS: ReadonlySet<AgentArea> = new Set<AgentArea>(['automations', 'settings', 'reports'])

export const ACCESS_LEVELS = ['none', 'read', 'read_write'] as const satisfies readonly AccessLevel[]

/** How many areas an agent may read and how many it may also change. */
export function rightsCount(rights: AgentRights): { read: number; write: number } {
  let read = 0
  let write = 0
  for (const area of AGENT_AREAS) {
    if (rights[area] === 'read') read += 1
    if (rights[area] === 'read_write') write += 1
  }
  return { read, write }
}

/** The table's area names come snake_case (`operations`) or as debug names (`Operations`, `DevicesSync`). */
export function areaKey(area: string): string {
  return area.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()
}

/** Agents still paired, then the revoked ones (newest revoke first). */
export function splitAgents(agents: readonly AgentView[]): { active: AgentView[]; revoked: AgentView[] } {
  const active = agents.filter((agent) => agent.revoked_at === null)
  const revoked = agents
    .filter((agent) => agent.revoked_at !== null)
    .sort((left, right) => (right.revoked_at ?? '').localeCompare(left.revoked_at ?? ''))
  return { active, revoked }
}
