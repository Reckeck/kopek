import type { TourStep } from './tours.types.ts'

/** The tours of page 11 of the mockup: the regular payments, their utilities and the payments calendar. */
export const AUTOMATIONS_TOURS: Record<string, TourStep[]> = {
  // «Счета и напоминания» (budget v2, D12): the page opens on the utilities; each view has its own tour.
  'money-bills': [
    { target: 'bills-utilities', key: 'budgetV2.bills.utilities', side: 'bottom' },
    { target: 'utilities-bill', key: 'utilitiesScreen.tour.bill', side: 'bottom' },
    { target: 'bills-reminders', key: 'budgetV2.bills.reminders', side: 'top' },
    { target: 'reminder-new', key: 'planningReminders.content', side: 'bottom' },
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
}
