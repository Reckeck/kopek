/** The stages of the move to level 3, in the order the backend runs them. */
export const RAISE_STAGES: readonly RaiseStage[] = ['backup', 'reencrypt', 'verify']

export type StageState = 'done' | 'running' | 'waiting'

/** Where one stage is while `current` runs; `finished` marks them all done. */
export function stageState(stage: RaiseStage, current: RaiseStage | null, finished: boolean): StageState {
  if (finished) return 'done'
  const at = current ? RAISE_STAGES.indexOf(current) : 0
  const mine = RAISE_STAGES.indexOf(stage)
  if (mine < at) return 'done'
  return mine === at ? 'running' : 'waiting'
}
