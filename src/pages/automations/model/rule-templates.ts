import type { Component } from 'vue'
import { ChartPie, Coins, Landmark, Repeat, Split, TrendingUp, TriangleAlert, Vault } from 'lucide-vue-next'

export const TEMPLATE_KINDS = ['all', 'savings', 'order', 'regular', 'crypto'] as const
export type TemplateKind = (typeof TEMPLATE_KINDS)[number]

/** How a template starts: its own form (`?new=`), a ready-made scheme with a short form, or the scheme editor. */
export type TemplateStart = { form: string } | { gallery: string } | { scheme: string }

export interface RuleTemplate {
  id: string
  icon: Component
  kinds: TemplateKind[]
  start: TemplateStart
}

/** «Шаблоны правил» (boards 1031874 desktop, 485144 phone), in the board's order. */
export const RULE_TEMPLATES: RuleTemplate[] = [
  { id: 'salary', icon: Split, kinds: ['order', 'regular'], start: { form: 'salary' } },
  { id: 'payYourself', icon: Vault, kinds: ['savings'], start: { gallery: 'pay_yourself_first' } },
  { id: 'roundUp', icon: Coins, kinds: ['savings'], start: { gallery: 'round_up' } },
  { id: 'budgetPace', icon: ChartPie, kinds: ['order'], start: { gallery: 'budget_pace' } },
  { id: 'bigSpend', icon: TriangleAlert, kinds: ['order'], start: { gallery: 'big_spend' } },
  { id: 'subscriptions', icon: Repeat, kinds: ['order', 'regular'], start: { gallery: 'subscription_watch' } },
  { id: 'dca', icon: TrendingUp, kinds: ['crypto', 'regular'], start: { scheme: 'weeklyBuy' } },
  { id: 'loan', icon: Landmark, kinds: ['regular'], start: { scheme: 'workdayPayment' } },
]
