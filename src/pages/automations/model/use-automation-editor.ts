import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { AUTOMATION_GOALS, type AutomationGoal, type AutomationKind } from '@/widgets/automation-goal-forms'
import { useMine } from '@/widgets/automation-list'

/** What the editor of «Автоматизации» shows: the goal picker, a new automation of a goal, or an existing one. */
export type AutomationEditorState =
  | { mode: 'pick' }
  | { mode: 'goal'; goal: AutomationGoal }
  | { mode: 'edit'; id: string; kind: AutomationKind }

const KINDS: readonly AutomationKind[] = ['repeat', 'scheme', 'reminder', 'alert']

/** The address of a row's editor (D6): `?edit=<id>&kind=<kind>`, any picker closed. */
export const editorQuery = (item: Pick<MineItem, 'id' | 'kind'>) => ({
  new: undefined,
  card: undefined,
  edit: item.id,
  kind: item.kind,
})

/** The address of the goal picker, `?new=` (an empty value), or of a goal's form, `?new=<goal>`. */
export const pickerQuery = (goal: AutomationGoal | '' = '') => ({
  edit: undefined,
  kind: undefined,
  card: undefined,
  new: goal,
})

/**
 * The editor read from the address (spec automations-manager, «Goal picker», D6): `?new=` the picker, `?new=<goal>`
 * its form, `?edit=<id>&kind=` an existing automation (the kind found in the list when a link leaves it out; the
 * older `?card=<id>` of the journal and Home opens the same editor — the page has no card any more). Any
 * other `?new=` (`blank`, `salary`, …) is the older forms' and gives `null`. `close` drops all three keys.
 */
export function useAutomationEditor() {
  const route = useRoute()
  const router = useRouter()
  const { list } = useMine()
  const text = (key: string) => (typeof route.query[key] === 'string' ? (route.query[key] as string) : null)

  const state = computed<AutomationEditorState | null>(() => {
    const id = text('edit') ?? text('card')
    if (id) {
      const named = KINDS.find((kind) => kind === text('kind'))
      const kind = named ?? list.data.value?.find((item) => item.id === id)?.kind
      return kind ? { mode: 'edit', id, kind } : null
    }
    const goal = text('new')
    if (goal === '') return { mode: 'pick' }
    const card = AUTOMATION_GOALS.find((entry) => entry.goal === goal)
    return card ? { mode: 'goal', goal: card.goal } : null
  })
  const account = computed(() => text('account'))
  const replace = (patch: Record<string, string | undefined>) =>
    void router.replace({ query: { ...route.query, ...patch } })
  const close = () => replace({ new: undefined, edit: undefined, kind: undefined, card: undefined })
  const pick = (goal: AutomationGoal) => replace(pickerQuery(goal))
  const back = () => replace(pickerQuery())
  const scheme = () => void router.push({ name: 'workflow-new' })
  /** The key the panel swaps its content by (Q85). */
  const key = computed(() => {
    const now = state.value
    if (!now) return undefined
    return now.mode === 'edit' ? `edit-${now.id}` : now.mode === 'goal' ? `goal-${now.goal}` : 'pick'
  })
  return { state, account, close, pick, back, scheme, key }
}
