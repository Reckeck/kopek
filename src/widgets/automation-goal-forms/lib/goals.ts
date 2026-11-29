/** The four goals a new automation starts from (spec automations-manager, D2), in the picker's order. */
import { Bell, CalendarClock, Eye, PiggyBank } from 'lucide-vue-next'
import type { Component } from 'vue'

export type AutomationGoal = 'regular' | 'setAside' | 'remind' | 'watch'

export type AutomationKind = 'repeat' | 'scheme' | 'reminder' | 'alert'

export interface AutomationGoalCard {
  goal: AutomationGoal
  icon: Component
  titleKey: string
  hintKey: string
}

export const AUTOMATION_GOALS: readonly AutomationGoalCard[] = [
  {
    goal: 'regular',
    icon: CalendarClock,
    titleKey: 'automationGoals.regular.title',
    hintKey: 'automationGoals.regular.hint',
  },
  {
    goal: 'setAside',
    icon: PiggyBank,
    titleKey: 'automationGoals.setAside.title',
    hintKey: 'automationGoals.setAside.hint',
  },
  { goal: 'remind', icon: Bell, titleKey: 'automationGoals.remind.title', hintKey: 'automationGoals.remind.hint' },
  { goal: 'watch', icon: Eye, titleKey: 'automationGoals.watch.title', hintKey: 'automationGoals.watch.hint' },
]
