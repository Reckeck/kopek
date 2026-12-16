/** `What's new`: agents (spec vault-cli) — pairing and rights, the owner's «Разрешить», the journal. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_AGENTS_MCP: WhatsNewEntry[] = [
  {
    id: 'agentsMcp',
    date: '2026-12-17',
    points: [{ key: 'command', route: 'settings-agents' }],
  },
]

export const WHATS_NEW_AGENTS: WhatsNewEntry[] = [
  {
    id: 'agents',
    date: '2026-12-13',
    points: [
      { key: 'access', route: 'settings-agents' },
      { key: 'approval' },
      { key: 'journal', route: 'settings-agents' },
    ],
  },
]
