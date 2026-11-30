import { AUTOMATION_GOALS, AutomationGoalForm } from '@/widgets/automation-goal-forms'
import type { GoalKit } from '@/widgets/automation-list'

/** The goal cards and form the automations editor opens (a widget cannot import another; the page joins them, Q128). */
export const GOAL_KIT: GoalKit = { goals: AUTOMATION_GOALS, form: AutomationGoalForm }
