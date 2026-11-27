import type { TourStep } from './tours.types.ts'

/** «Инструменты» and «Курсы» (owner, 27.11, Q18/Q20): the tools page, the converter and the followed rates. */
export const TOOLS_TOURS: Record<string, TourStep[]> = {
  tools: [{ target: 'tools-list', key: 'toolsScreen.list', side: 'bottom' }],
  'tools-converter': [{ target: 'tools-converter', key: 'toolsScreen.converter', side: 'bottom' }],
  'settings-rates': [{ target: 'settings-rates', key: 'settingsRates.list', side: 'bottom' }],
}
