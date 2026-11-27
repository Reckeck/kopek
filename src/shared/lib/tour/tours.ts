import { AUTOMATIONS_TOURS } from './tours.automations.ts'
import { CATEGORIES_TOURS } from './tours.categories.ts'
import { OPERATIONS_TOURS } from './tours.operations.ts'
import { SETTINGS_TOURS } from './tours.settings.ts'
import { TOOLS_TOURS } from './tours.tools.ts'
import type { TourStep } from './tours.types.ts'

export type { TourStep } from './tours.types.ts'

/**
 * Tours by route name. Steps whose element is not on the screen are skipped. A screen rebuilt in W4 has its
 * tour back; the rest are in `PLACEHOLDER_ROUTES` until their W4 task brings the screen and its tour back
 * (the `check-onboarding` gate reads both, see the `onboarding` skill).
 */
/** The Budget month's steps, on the landing and on the month alike. */
const MONTH_STEPS: TourStep[] = [
  { target: 'budget-month', key: 'budgetScreen.month', side: 'bottom' },
  { target: 'budget-figures', key: 'money.monthLeft', side: 'bottom' },
  { target: 'budget-categories', key: 'planningBudgets.content', side: 'top' },
  { target: 'budget-upcoming', key: 'budgetScreen.upcoming', side: 'left' },
]

export const TOURS: Record<string, TourStep[]> = {
  ...OPERATIONS_TOURS,
  ...AUTOMATIONS_TOURS,
  ...SETTINGS_TOURS,
  ...TOOLS_TOURS,
  ...CATEGORIES_TOURS,
  // Home: the figures, the to-dos, where the money went; then the shell around it.
  dashboard: [
    { target: 'home-figures', key: 'dashboard.figures', side: 'bottom' },
    { target: 'home-tasks', key: 'dashboard.tasks', side: 'top' },
    { target: 'home-changes', key: 'dashboard.changes', side: 'top' },
    // Only on a phone.
    { target: 'bottom-nav', key: 'dashboard.bottomNav', side: 'top' },
    { target: 'quick-add', key: 'dashboard.quickAdd', side: 'bottom' },
    { target: 'command-palette', key: 'dashboard.palette', side: 'bottom' },
    { target: 'open-settings', key: 'dashboard.settings', side: 'right' },
    { target: 'profile-trigger', key: 'dashboard.contextMenu', side: 'bottom' },
  ],
  stores: [{ target: 'stores-list', key: 'stores.list', side: 'top' }],
  wallet: [
    { target: 'account-actions', key: 'wallet.actions', side: 'bottom' },
    { target: 'account-about', key: 'wallet.about', side: 'left' },
  ],
  // The balance history: the range switch and the chart, a day under the finger shows its balance.
  'wallet-history': [
    { target: 'account-history', key: 'wallet.history', side: 'bottom' },
    { target: 'chart-span', key: 'chartSpan.drag', side: 'bottom' },
  ],
  // The statement: a bar picks the month, the days below and «Сохранить выписку».
  'wallet-statement': [{ target: 'account-statement', key: 'wallet.statement', side: 'bottom' }],
  // «Капитал»: the capital card with its chart and shares, then the accounts by group.
  'money-wealth': [
    { target: 'wealth-head', key: 'money.wealthHead', side: 'bottom' },
    // A drag across the chart picks a span (`chart-span`).
    { target: 'chart-span', key: 'chartSpan.drag', side: 'bottom' },
    { target: 'wealth-table', key: 'capital.accounts', side: 'top' },
  ],
  // «Крипто»: the coins of every account and «Ещё».
  'capital-crypto': [{ target: 'capital-crypto', key: 'capital.crypto', side: 'bottom' }],
  // A crypto screen while the module is hidden: what it is, the raise or «Включить» (owner, Q17).
  'crypto-module': [{ target: 'crypto-module', key: 'cryptoModule.screen', side: 'bottom' }],
  'money-investments': [
    { target: 'invest-figures', key: 'money.investFigures', side: 'bottom' },
    { target: 'invest-table', key: 'money.investTable', side: 'top' },
  ],
  'crypto-positions': [
    { target: 'defi-list', key: 'defi.list', side: 'top' },
    { target: 'defi-net', key: 'defi.net', side: 'bottom' },
    { target: 'defi-fees', key: 'defi.fees', side: 'top' },
    { target: 'defi-yield', key: 'defi.yield', side: 'top' },
  ],
  'capital-asset': [
    { target: 'asset-hero', key: 'assetScreen.hero', side: 'bottom' },
    { target: 'asset-places', key: 'assetScreen.places', side: 'top' },
    { target: 'asset-price', key: 'assetScreen.price', side: 'top' },
    { target: 'asset-alerts', key: 'assetScreen.alerts', side: 'top' },
  ],
  'capital-position': [
    { target: 'position-hero', key: 'positionScreen.hero', side: 'bottom' },
    { target: 'position-breakdown', key: 'positionScreen.breakdown', side: 'top' },
  ],
  // The Budget plan: limits, regular payments and goals (the rest sits in «⋯» next to the switch).
  'money-plan': [
    { target: 'budget-month', key: 'budgetScreen.month', side: 'bottom' },
    { target: 'plan-limits', key: 'planningBudgets.content', side: 'top' },
    { target: 'budget-spent', key: 'planningBudgets.spent', side: 'bottom' },
    { target: 'plan-regular', key: 'budgetScreen.regular', side: 'top' },
    { target: 'plan-goals', key: 'planningGoals.content', side: 'top' },
  ],
  // The calculator: saved calculations, what to find, stages, data prefill, the result, comparison and the year table.
  'money-calculator': [
    { target: 'calc-scenarios', key: 'planningCalculator.scenarios', side: 'bottom' },
    { target: 'calc-mode', key: 'planningCalculator.mode', side: 'bottom' },
    { target: 'calc-stages', key: 'planningCalculator.stages', side: 'top' },
    { target: 'calc-prefill', key: 'planningCalculator.prefill', side: 'top' },
    { target: 'calc-result', key: 'planningCalculator.result', side: 'left' },
    { target: 'calc-compare', key: 'planningCalculator.compare', side: 'top' },
    { target: 'calc-overlay', key: 'planningCalculator.overlay', side: 'top' },
    { target: 'calc-table', key: 'planningCalculator.table', side: 'top' },
  ],
  // The Budget month (and its landing): what is left and the pace, the categories against their limits, what the plan still brings.
  // «Темп месяца»: the pool burning down, other ways to spend the rest, the days as a heat map.
  'money-pace': [
    { target: 'pace-chart', key: 'budgetPace.chart', side: 'bottom' },
    { target: 'pace-scenarios', key: 'budgetPace.scenarios', side: 'top' },
    { target: 'pace-days', key: 'budgetPace.days', side: 'top' },
  ],
  // A category's month: the burn-up, the limit's actions, six months, its operations.
  'money-category': [
    { target: 'category-chart', key: 'budgetCategory.chart', side: 'bottom' },
    { target: 'category-actions', key: 'budgetCategory.actions', side: 'bottom' },
    { target: 'category-months', key: 'budgetCategory.months', side: 'top' },
    { target: 'category-operations', key: 'budgetCategory.operations', side: 'top' },
  ],
  // A goal: the projection, the pills, the forecast, the money that came in.
  'money-goal': [
    { target: 'goal-hero', key: 'goalScreen.hero', side: 'bottom' },
    { target: 'goal-actions', key: 'goalScreen.actions', side: 'bottom' },
    { target: 'goal-forecast', key: 'goalScreen.forecast', side: 'top' },
    { target: 'goal-history', key: 'goalScreen.history', side: 'top' },
  ],
  // «Куда делись»: the month's split, the directions, the moves to own wallets.
  'money-where': [
    { target: 'where-summary', key: 'budgetWhere.summary', side: 'bottom' },
    { target: 'where-lines', key: 'budgetWhere.lines', side: 'top' },
    { target: 'where-moved', key: 'budgetWhere.moved', side: 'top' },
  ],
  // «Люди»: the totals open «Долги», «Разделить расход», the balances with each person.
  contacts: [
    { target: 'people-totals', key: 'peopleScreen.totals', side: 'bottom' },
    { target: 'people-split', key: 'peopleScreen.split', side: 'bottom' },
    { target: 'people-balances', key: 'peopleScreen.balances', side: 'top' },
  ],
  // A person: the debt with its month and the way to record a repayment or remind, the operations with them.
  'people-contact': [
    { target: 'contact-debt', key: 'peopleScreen.debt', side: 'bottom' },
    { target: 'contact-history', key: 'peopleScreen.history', side: 'top' },
    { target: 'contact-requisites', key: 'peopleScreen.requisites', side: 'top' },
  ],
  // A company's requisites version by version.
  'people-contact-requisites': [{ target: 'requisites-history', key: 'requisitesHistory.list', side: 'bottom' }],
  'contacts-list': [
    { target: 'contacts-filter', key: 'peopleScreen.filter', side: 'bottom' },
    { target: 'contacts-layout', key: 'contactsGroups.layout', side: 'bottom' },
    { target: 'contacts-groups', key: 'peopleScreen.groups', side: 'top' },
  ],
  // A shared event: the box opens «Итог», the tabs, who pays whom with the payments, everyone's share.
  'money-together-event': [
    { target: 'event-hero', key: 'eventScreen.hero', side: 'bottom' },
    { target: 'event-tabs', key: 'eventScreen.tabs', side: 'bottom' },
  ],
  'money-together': [
    { target: 'events-new', key: 'eventScreen.newEvent', side: 'bottom' },
    { target: 'events-list', key: 'eventScreen.events', side: 'top' },
  ],
  'people-debts': [
    { target: 'debts-months', key: 'peopleScreen.months', side: 'bottom' },
    { target: 'debts-longest', key: 'peopleScreen.longest', side: 'top' },
  ],
  money: MONTH_STEPS,
  'money-month': MONTH_STEPS,
  // Account settings: the group decides the budget, the danger zone changes the kind or merges.
  'wallet-settings': [
    { target: 'account-settings-general', key: 'walletSettings.purpose', side: 'bottom' },
    { target: 'account-settings-accounting', key: 'walletSettings.accounting', side: 'left' },
    { target: 'account-settings-danger', key: 'walletSettings.change', side: 'left' },
  ],
  // Before a vault is open: the sandbox.
  unlock: [{ target: 'unlock-sandbox', key: 'unlock.sandbox', side: 'top' }],
}

/** Routes whose body is the shared placeholder until the W4 task that rebuilds the screen (spec D14). */
const PLACEHOLDER_ROUTES = ['money-health']

/** Routes that show another route's tour: a saved workflow opens the same editor as a new one. */
export const TOUR_ALIASES: Record<string, string> = {
  'workflow-edit': 'workflow-new',
}

/** Routes with no tour, and why (the `check-onboarding` gate reads this). */
export const TOURLESS_ROUTES: Record<string, string> = {
  ...Object.fromEntries(
    PLACEHOLDER_ROUTES.map((route) => [
      route,
      'The shared route placeholder: the W4 task that rebuilds the screen brings its tour back.',
    ]),
  ),
  'workflow-edit': 'The same editor as workflow-new; it shows that tour (TOUR_ALIASES).',
  'transactions-day': 'A redirect to the calendar with the day open in its panel; the calendar tour covers it.',
}

/** The tour a route shows. */
export function tourIdOf(routeName: string): string {
  return TOUR_ALIASES[routeName] ?? routeName
}
