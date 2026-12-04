import { type Ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { PRESET_KEY } from '@/shared/lib/regular-preset'

import type { GoalCard } from './goal-kit'
import { useMine } from './use-mine'

/** What the automations editor shows: the goal picker, a new automation of a goal, or an existing one. */
export type AutomationEditorState =
  | { mode: 'pick' }
  | { mode: 'goal'; goal: string }
  | { mode: 'edit'; id: string; kind: MineKind }

const KINDS: readonly MineKind[] = ['repeat', 'scheme', 'reminder', 'alert']

/** The address of a row's editor (D6): `?edit=<id>&kind=<kind>`, any picker closed. */
export const editorQuery = (item: Pick<MineItem, 'id' | 'kind'>) => ({
  new: undefined,
  edit: item.id,
  kind: item.kind,
})

/** The address of the goal picker, `?new=` (an empty value), or of a goal's form, `?new=<goal>`. */
export const pickerQuery = (goal = '') => ({
  edit: undefined,
  kind: undefined,
  new: goal,
})

/**
 * The editor read from the address (spec automations-manager, «Goal picker», D6), the same on «Автоматизации» and on
 * an account's page (Q128): `?new=` the picker, `?new=<goal>` its form, `?edit=<id>&kind=` an existing automation (the
 * kind found in the list when a link leaves it out). Any other `?new=` (`blank`, `salary`, …) is the older forms' and gives `null`. `close` drops all the keys.
 * `account`: what a new automation starts on — the «Счёт» chip, or the account whose page hosts the editor.
 */
export function useAutomationEditor(goals: readonly GoalCard[], account: Ref<string | null>) {
  const route = useRoute()
  const router = useRouter()
  const { list } = useMine()
  const text = (key: string) => (typeof route.query[key] === 'string' ? (route.query[key] as string) : null)

  const state = computed<AutomationEditorState | null>(() => {
    const id = text('edit')
    if (id) {
      const named = KINDS.find((kind) => kind === text('kind'))
      const kind = named ?? list.data.value?.find((item) => item.id === id)?.kind
      return kind ? { mode: 'edit', id, kind } : null
    }
    const goal = text('new')
    if (goal === '') return { mode: 'pick' }
    const card = goals.find((entry) => entry.goal === goal)
    return card ? { mode: 'goal', goal: card.goal } : null
  })
  const replace = (patch: Record<string, string | undefined>) =>
    void router.replace({ query: { ...route.query, ...patch } })
  const close = () => replace({ new: undefined, edit: undefined, kind: undefined, [PRESET_KEY]: undefined })
  const pick = (goal: string) => replace(pickerQuery(goal))
  /** The key the panel swaps its content by (Q85). */
  const key = computed(() => {
    const now = state.value
    if (!now) return undefined
    return now.mode === 'edit' ? `edit-${now.id}` : now.mode === 'goal' ? `goal-${now.goal}` : 'pick'
  })
  return { state, account, close, pick, key }
}

export type AutomationEditor = ReturnType<typeof useAutomationEditor>
