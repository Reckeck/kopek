import type { TourStep } from './tours.types.ts'

/** The tours of page 11 of the mockup: the regular payments, their utilities and the payments calendar. */
export const AUTOMATIONS_TOURS: Record<string, TourStep[]> = {
  'money-regular': [
    { target: 'regular-views', key: 'fewerPages.regularViews', side: 'bottom' },
    { target: 'regular-summary', key: 'regularScreen.tour.summary', side: 'bottom' },
    { target: 'regular-list', key: 'regularScreen.tour.list', side: 'top' },
  ],
  'money-utilities': [
    { target: 'utilities-bill', key: 'utilitiesScreen.tour.bill', side: 'bottom' },
    { target: 'utilities-meters', key: 'utilitiesScreen.tour.meters', side: 'top' },
  ],
  'money-payments-calendar': [
    { target: 'payments-month', key: 'paymentsCalendar.tour.month', side: 'bottom' },
    { target: 'payments-days', key: 'paymentsCalendar.tour.days', side: 'top' },
  ],
}
