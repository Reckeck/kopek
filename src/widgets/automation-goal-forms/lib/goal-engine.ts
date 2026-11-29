import { type RuleDraft, ruleOfGraph } from '@/shared/lib/rule-graph'

import type { AutomationGoal, AutomationKind } from './goals'

/** What a new goal is saved as (spec, «Engine mapping»). */
export const GOAL_ENGINE: Record<AutomationGoal, AutomationKind> = {
  regular: 'repeat',
  setAside: 'scheme',
  remind: 'reminder',
  watch: 'scheme',
}

/** The goal form an existing automation opens in, or `null`: a scheme the goal forms cannot hold («Открыть в схеме»). */
export function goalOf(
  kind: AutomationKind,
  graph: string | null,
): { goal: AutomationGoal; rule: RuleDraft | null } | null {
  if (kind === 'repeat') return { goal: 'regular', rule: null }
  if (kind === 'reminder') return { goal: 'remind', rule: null }
  if (kind === 'alert') return { goal: 'watch', rule: null }
  const rule = graph ? readRule(graph) : null
  if (!rule) return null
  if (rule.event === 'topup' && rule.action === 'transfer') return { goal: 'setAside', rule }
  if (rule.event === 'balance' && rule.action === 'notify') return { goal: 'watch', rule }
  return null
}

function readRule(graph: string): RuleDraft | null {
  try {
    return ruleOfGraph(JSON.parse(graph) as WorkflowGraph)
  } catch {
    return null
  }
}
