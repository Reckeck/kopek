import type { TourStep } from './tours.types.ts'

/** The tours of page 11 of the mockup: the regular payments, their utilities and the payments calendar. */
export const AUTOMATIONS_TOURS: Record<string, TourStep[]> = {
  // «Платежи» (budget rework W2): the month's list is the first view; the calendar has its own tour.
  'money-regular': [
    { target: 'budget-tabs', key: 'budgetTabs.tabs', side: 'bottom' },
    { target: 'regular-views', key: 'fewerPages.regularViews', side: 'bottom' },
    { target: 'payments-list', key: 'payments.list', side: 'top' },
    { target: 'payments-new', key: 'payments.new', side: 'bottom' },
  ],
  'money-utilities': [
    { target: 'utilities-bill', key: 'utilitiesScreen.tour.bill', side: 'bottom' },
    { target: 'utilities-open', key: 'propertyUtilities.tour.open', side: 'bottom' },
    // «Записать расход» in a row's menu.
    { target: 'utilities-open', key: 'utilityRecord.tour', side: 'bottom' },
    // Shown only while an item's sheet is open.
    { target: 'utility-delete', key: 'utilityDelete.tour', side: 'top' },
    // Q93b: «За прошлые месяцы…»; shown only while its sheet is open.
    { target: 'utility-backdate', key: 'utilityBackdate.tour', side: 'top' },
    // Bill-move C: «Сверка с формулой»; shown only while a meter's sheet is open.
    { target: 'utility-formula-audit', key: 'formulaAudit', side: 'top' },
    // Meter-from-sum M5: «Посчитать показания по оплатам»; shown only while a one-rate meter's sheet is open.
    { target: 'utility-backfill', key: 'utilityBackfill', side: 'top' },
  ],
  'money-payments-calendar': [
    { target: 'payments-month', key: 'paymentsCalendar.tour.month', side: 'bottom' },
    { target: 'payments-days', key: 'paymentsCalendar.tour.days', side: 'top' },
  ],
}
