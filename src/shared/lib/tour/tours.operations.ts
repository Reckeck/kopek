import type { TourStep } from './tours.types.ts'

/** The tour each `?view=` of «Operations» shows; the ids keep the old route names, so the tours already seen stay seen. */
export const OPERATIONS_VIEW_TOURS: Record<string, string> = {
  bank: 'transactions-bank',
  calendar: 'transactions-calendar',
  bonuses: 'transactions-bonuses',
  taxes: 'transactions-taxes',
  conversion: 'transactions-conversion',
  crypto: 'crypto-operations',
}

/** Every «Operations» view starts with the strip over its four routes, then its own content. */
function operations(own: TourStep[]): TourStep[] {
  return [
    { target: 'budget-tabs', key: 'budgetTabs.tabs', side: 'bottom' },
    { target: 'section-tabs', key: 'transactions.tabs', side: 'bottom' },
    ...own,
  ]
}

/** Every automations tab starts with the tabs, then its own content. */
function workflows(own: TourStep[]): TourStep[] {
  return [{ target: 'section-tabs', key: 'workflows.tabs', side: 'bottom' }, ...own]
}

/** The tabs «More» holds share the planning strip text. */
function planning(own: TourStep[]): TourStep[] {
  return [{ target: 'section-tabs', key: 'planning.tabs', side: 'bottom' }, ...own]
}

/** The node editor: new and saved workflows alike (a saved one shows this tour, see `TOUR_ALIASES`). */
const WORKFLOW_EDITOR: TourStep[] = [
  { target: 'workflow-canvas', key: 'workflowEditor.canvas', side: 'top' },
  { target: 'workflow-words', key: 'workflowEditor.words', side: 'bottom' },
  { target: 'workflow-steps', key: 'workflowEditor.steps', side: 'top' },
  // On an empty editor and on a touch screen.
  { target: 'workflow-add-first', key: 'workflowEditor.addFirst', side: 'top' },
  { target: 'workflow-add-touch', key: 'workflowEditor.addTouch', side: 'left' },
  { target: 'workflow-quick-hint', key: 'workflowEditor.quick', side: 'top' },
  { target: 'workflow-settings', key: 'workflowEditor.inspector', side: 'left' },
  { target: 'workflow-inspector', key: 'workflowEditor.node', side: 'left' },
  { target: 'workflow-node-flows', key: 'workflowEditor.flows', side: 'left' },
  { target: 'workflow-lesson', key: 'workflowEditor.lesson', side: 'left' },
  { target: 'workflow-tests', key: 'workflowEditor.tests', side: 'left' },
  { target: 'workflow-emulate', key: 'workflowEditor.emulate', side: 'bottom' },
  { target: 'workflow-run', key: 'workflowEditor.runFrom', side: 'bottom' },
  { target: 'workflow-emulation-question', key: 'workflowEditor.question', side: 'top' },
  { target: 'workflow-event-runs', key: 'workflowEditor.eventRuns', side: 'top' },
  { target: 'workflow-active', key: 'workflowEditor.active', side: 'bottom' },
  { target: 'workflow-edit-commands', key: 'workflowEditor.editCommands', side: 'bottom' },
  { target: 'workflow-save', key: 'workflowEditor.save', side: 'bottom' },
  { target: 'workflow-discard', key: 'workflowEditor.discard', side: 'bottom' },
  { target: 'workflow-draft', key: 'workflowEditor.draft', side: 'bottom' },
  { target: 'workflow-automation', key: 'workflowEditor.automation', side: 'bottom' },
]

/** Tours of the «Operations» section and of automations; steps whose element is not on the screen are skipped. */
export const OPERATIONS_TOURS: Record<string, TourStep[]> = {
  // The journal (budget rework W2: a tab of «Бюджет»; the tour took the route's new name).
  'money-operations': operations([
    { target: 'tx-filter', key: 'transactions.filter', side: 'bottom' },
    { target: 'section-content', key: 'transactions.list', side: 'top' },
    // Shown only when the list has them: a result by month, a distributed income, a chain.
    { target: 'tx-result', key: 'transactions.result', side: 'bottom' },
    { target: 'tx-parts', key: 'transactions.parts', side: 'bottom' },
    // A transfer of an income's split, labelled with the income it came from.
    { target: 'tx-linked-income', key: 'transactions.linkedIncome', side: 'bottom' },
    // An operation for another month than its date's: «за окт».
    { target: 'tx-period', key: 'transactions.period', side: 'bottom' },
    { target: 'tx-chain', key: 'transactions.chain', side: 'bottom' },
    // Shown while an operation's or a chain's card is open beside the list (Q79).
    { target: 'tx-card-chain', key: 'transactions.chainAttach', side: 'left' },
    // ‹ › of a card opened from a list: its neighbours in place (budget rework, W1b).
    { target: 'tx-card-step', key: 'transactions.cardStep', side: 'left' },
    // An income's or an expense's period in its card (spec redesign-b, Operation detail).
    { target: 'tx-card-period', key: 'txCard.period', side: 'left' },
    // A payment with a receipt amount: the card's rate against the market (receipt-tax-cashback M1).
    // What was bought, above the cost block (purchase-items W1.6).
    { target: 'tx-card-items', key: 'txCard.items', side: 'left' },
    { target: 'tx-card-receipt', key: 'txCard.receipt', side: 'left' },
    // Shown only while «Ещё» of an expense is open: the receipt's taxes (receipt-tax-cashback M3), then their card lines.
    { target: 'purchase-tax', key: 'quickAdd.purchaseTax', side: 'left' },
    { target: 'tx-card-taxes', key: 'txCard.purchaseTax', side: 'left' },
    // The tax withheld from an income: «Ещё» of an income, then gross · tax · arrived in its card (receipt-tax-cashback M4).
    { target: 'withheld-tax', key: 'quickAdd.withheldTax', side: 'left' },
    { target: 'tx-card-withheld', key: 'txCard.withheldTax', side: 'left' },
    // A purchase with a cashback or a rule on its card: spent, cashback, net (receipt-tax-cashback M2).
    { target: 'tx-card-cashback', key: 'txCard.cashback', side: 'left' },
    // An income not laid out yet: «Разложить по счетам».
    { target: 'tx-card-split', key: 'txCard.split', side: 'left' },
    { target: 'tx-card-parts', key: 'txCard.parts', side: 'left' },
    // Shown only while an operation with files or links is open.
    { target: 'tx-attachments', key: 'txCard.files', side: 'left' },
    { target: 'tx-chain-add', key: 'transactions.chainAdd', side: 'left' },
  ]),
  'transactions-calendar': operations([
    { target: 'calendar-grid', key: 'transactionsCalendar.content', side: 'bottom' },
    { target: 'calendar-metric', key: 'transactionsCalendar.metric', side: 'bottom' },
    // Shown only while a day is open: its panel.
    { target: 'calendar-day', key: 'transactionsCalendar.day', side: 'left' },
    { target: 'calendar-balance', key: 'transactionsCalendar.balance', side: 'left' },
    // Shown only when the open day has my part of a shared event someone else paid (Q101).
    { target: 'calendar-shares', key: 'transactionsCalendar.shares', side: 'left' },
  ]),
  // «Из банка»: what waits to be booked, the banks and the access (spec bank-push).
  'transactions-bank': operations([
    { target: 'bank-inbox-list', key: 'bankPush.list', side: 'top' },
    { target: 'bank-inbox-settings', key: 'bankPush.settings', side: 'bottom' },
  ]),
  'transactions-bonuses': operations([{ target: 'bonuses-cashback', key: 'bonuses.cashback', side: 'top' }]),
  // «Налоги»: the period and the total with its split (receipt-tax-cashback M3).
  'transactions-taxes': operations([
    { target: 'taxes-paid-period', key: 'taxesPaid.period', side: 'bottom' },
    { target: 'taxes-paid-total', key: 'taxesPaid.total', side: 'top' },
  ]),
  // «Конвертация»: the period and the account, the answer, the payments (card-fx D8).
  'transactions-conversion': operations([
    { target: 'conversion-period', key: 'transactionsConversion.period', side: 'bottom' },
    { target: 'conversion-total', key: 'transactionsConversion.total', side: 'top' },
    { target: 'conversion-operations', key: 'transactionsConversion.operations', side: 'top' },
  ]),
  'crypto-operations': operations([
    { target: 'crypto-operations', key: 'cryptoOperations.list', side: 'top' },
    // With an operation's card open beside the list.
    { target: 'crypto-op-card', key: 'cryptoOperations.card', side: 'left' },
    { target: 'crypto-op-attach', key: 'cryptoOperations.attach', side: 'left' },
  ]),
  // Q116: «+ Автоматизация» (the goal picker), «⋯», the «Счёт» chip, the groups, the app's own lines.
  automations: workflows([
    { target: 'automations-create', key: 'automationsManager.create', side: 'bottom' },
    { target: 'automations-more', key: 'automationsManager.more', side: 'bottom' },
    // Q103: «Счёт: …» narrows the list to one account and its sub-accounts.
    { target: 'automations-account-filter', key: 'accountAutomations.filter', side: 'bottom' },
    { target: 'automations-list', key: 'automationsManager.groups', side: 'top' },
    // Q62, Q88: «Задним числом…» in a row's menu.
    { target: 'automations-list', key: 'backdate.tourMenu', side: 'top' },
    // «Запустить сейчас» in a row's menu.
    { target: 'automations-list', key: 'automationRunNow.tour', side: 'top' },
    { target: 'automations-app', key: 'automationsManager.app', side: 'top' },
    // Shown only while the picker is open.
    { target: 'automations-goals', key: 'automationsManager.goals', side: 'left' },
    // Q116 step B: shown only while a goal form is open.
    { target: 'goal-regular-kind', key: 'automationGoals.tour.kind', side: 'left' },
    { target: 'goal-regular-category', key: 'automationGoals.tour.category', side: 'left' },
    { target: 'goal-regular-to', key: 'automationGoals.tour.to', side: 'left' },
    { target: 'goal-regular-when', key: 'automationGoals.tour.when', side: 'left' },
    { target: 'goal-regular-mode', key: 'automationGoals.tour.mode', side: 'left' },
    // Budget rework D4: whether the payment is mandatory in the month's flow.
    { target: 'goal-regular-mandatory', key: 'automationGoals.tour.mandatory', side: 'left' },
    // T89: «Куда раскладывать» of a regular income (B10, B11).
    { target: 'goal-regular-distribution', key: 'goals.regularDistribution', side: 'left' },
    { target: 'goal-set-aside-share', key: 'automationGoals.tour.share', side: 'left' },
    { target: 'goal-remind-text', key: 'automationGoals.tour.remind', side: 'left' },
    { target: 'goal-watch-mode', key: 'automationGoals.tour.watch', side: 'left' },
    // Q130: shown only while a scheme without a goal form is open.
    { target: 'goal-scheme-steps', key: 'automationGoals.tour.schemeSteps', side: 'left' },
    { target: 'goal-name', key: 'automationGoals.tour.name', side: 'left' },
    { target: 'goal-actions', key: 'automationGoals.tour.actions', side: 'top' },
    { target: 'goal-runs', key: 'automationGoals.tour.runs', side: 'top' },
    // Q65, Q76: shown only while «Зарплата» is open.
    { target: 'salary-bonus', key: 'salaryBonus.switch', side: 'top' },
    { target: 'salary-employer', key: 'salaryEmployer.field', side: 'top' },
  ]),
  'automation-rule': [
    { target: 'rule-when', key: 'rule.when', side: 'bottom' },
    { target: 'rule-then', key: 'rule.then', side: 'top' },
    { target: 'rule-summary', key: 'rule.summary', side: 'top' },
    { target: 'rule-actions', key: 'rule.actions', side: 'top' },
  ],
  'automations-journal': workflows([
    { target: 'automations-journal', key: 'workflows.runs', side: 'top' },
    { target: 'journal-confirm', key: 'workflows.questions', side: 'left' },
    { target: 'journal-book', key: 'workflows.book', side: 'left' },
    { target: 'workflow-queue', key: 'workflows.queue', side: 'top' },
  ]),
  // «Регулярные › Напоминания» (Q33): the reminders and «Новое».
  'automations-reminders': [
    { target: 'reminder-new', key: 'planningReminders.content', side: 'bottom' },
    // Shown only while the sheet of a repeating reminder is open.
    { target: 'reminder-finish-series', key: 'reminderFinishSeries.tour', side: 'top' },
  ],
  'automations-alerts': planning([{ target: 'section-content', key: 'planningAlerts.content', side: 'top' }]),
  'automation-source': [
    { target: 'source-url', key: 'planningSources.url', side: 'bottom' },
    { target: 'source-picker', key: 'planningSources.picker', side: 'top' },
    { target: 'source-method', key: 'planningSources.method', side: 'top' },
    { target: 'source-test', key: 'planningSources.test', side: 'top' },
    { target: 'source-uses', key: 'planningSources.uses', side: 'top' },
  ],
  'workflow-new': WORKFLOW_EDITOR,
}
