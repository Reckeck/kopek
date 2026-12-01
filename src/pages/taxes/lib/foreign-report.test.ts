import { describe, expect, it } from 'vitest'

import { foreignReportCsv, reportYear } from './foreign-report'

describe('foreign accounts report', () => {
  it('writes a line per account in its currency, the outgoing without its sign', () => {
    const row: ForeignAccountYear = {
      store_id: 'bybit',
      name: 'Bybit; UAE',
      country: 'AE',
      asset: 'USDT',
      start: '1420',
      incoming: '3100',
      outgoing: '-2440',
      end: '2080',
    }
    expect(foreignReportCsv([row], ['Счёт', 'Страна', 'Валюта', 'Начало', 'Зачислено', 'Списано', 'Конец'])).toBe(
      'Счёт;Страна;Валюта;Начало;Зачислено;Списано;Конец\n"Bybit; UAE";AE;USDT;1420;3100;2440;2080',
    )
    expect(reportYear('2026-12-01')).toBe(2025)
  })
})
