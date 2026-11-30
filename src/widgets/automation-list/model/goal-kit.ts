import type { Component } from 'vue'

/** One goal card of the picker (D2): the goal's id, its icon and its texts. */
export interface GoalCard {
  goal: string
  icon: Component
  titleKey: string
  hintKey: string
}

/**
 * What the editor host takes from the goal forms (spec automations-manager, D2/D6): the four goal cards and the form
 * that opens one goal or an existing automation. A widget never imports another widget (FSD), so the page that
 * composes the manager hands both in: `{ goals: AUTOMATION_GOALS, form: AutomationGoalForm }`.
 */
export interface GoalKit {
  goals: readonly GoalCard[]
  form: Component
}
