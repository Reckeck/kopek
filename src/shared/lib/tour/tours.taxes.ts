import type { TourStep } from './tours.types.ts'

/** «Налоги»: the years list, the personal, foreign and export screens, the reserve and the calendar. */
export const TAX_TOURS: Record<string, TourStep[]> = {
  // v3.5 «Налоги».
  'money-taxes': [{ target: 'taxes-years', key: 'taxes.years', side: 'bottom' }],
  'money-tax-personal': [
    { target: 'tax-personal', key: 'taxPersonal.years', side: 'bottom' },
    { target: 'crypto-rows', key: 'taxPersonal.rows', side: 'top' },
  ],
  'money-tax-foreign': [{ target: 'tax-foreign', key: 'taxForeign.years', side: 'bottom' }],
  'money-tax-export': [{ target: 'tax-export-kinds', key: 'taxExport.kinds', side: 'bottom' }],
  'money-tax-reserve': [{ target: 'tax-reserve', key: 'taxReserve.hero', side: 'bottom' }],
  'money-tax-calendar': [{ target: 'tax-calendar', key: 'taxCalendar.list', side: 'bottom' }],
}
