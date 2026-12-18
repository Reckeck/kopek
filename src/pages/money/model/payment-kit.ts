import { computed } from 'vue'

import { AUTOMATION_GOALS, AutomationGoalForm } from '@/widgets/automation-goal-forms'
import type { GoalKit } from '@/widgets/automation-list'
import { useAreas } from '@/shared/lib/areas'

/** The simple level edits regular payments only (spec app-levels). */
const REGULAR_KIT: GoalKit = {
  goals: AUTOMATION_GOALS.filter((card) => card.goal === 'regular'),
  form: AutomationGoalForm,
}
/** The advanced level's editor offers every goal, as on «Автоматизации». */
const ALL_GOALS_KIT: GoalKit = { goals: AUTOMATION_GOALS, form: AutomationGoalForm }

/** What the payment editor on «Месяц» opens at the current app level (D11). */
export function usePaymentKit() {
  const areas = useAreas()
  return computed(() => (areas.on.value.advanced ? ALL_GOALS_KIT : REGULAR_KIT))
}
