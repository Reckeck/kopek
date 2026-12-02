import { AUTOMATION_GOALS, AutomationGoalForm } from '@/widgets/automation-goal-forms'
import type { GoalKit } from '@/widgets/automation-list'

/**
 * What the simple level's editor on the Budget opens: the regular payment's form only (spec app-levels: regular
 * payments stay simple, the rest of the automations are the advanced level's).
 */
export const REGULAR_KIT: GoalKit = {
  goals: AUTOMATION_GOALS.filter((card) => card.goal === 'regular'),
  form: AutomationGoalForm,
}
