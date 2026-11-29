import { describe, expect, it } from 'vitest'

import { rateLine, syncRate } from './rate-sync'

const state = (gave: string, got: string, rate: string) => ({ gave, got, rate })

describe('syncRate (Q81)', () => {
  it('a new own rate keeps what was got with it', () => {
    expect(syncRate(state('45000', '', ''), state('45000', '480', '93.75'), '', 2)).toEqual({ written: '480' })
  })

  it('a new given amount at an own rate recomputes what is got', () => {
    expect(syncRate(state('45000', '480', '93.75'), state('30000', '480', '93.75'), '480', 2)).toEqual({
      got: '320',
      written: '320',
    })
    expect(syncRate(state('45000', '480', '93.75'), state('', '480', '93.75'), '480', 2)).toEqual({
      got: '',
      written: '',
    })
  })

  it('typing what was got drops the own rate: the two amounts make it', () => {
    expect(syncRate(state('45000', '480', '93.75'), state('45000', '470', '93.75'), '480', 2)).toEqual({ rate: '' })
  })

  it('without an own rate nothing is recomputed', () => {
    expect(syncRate(state('45000', '480', ''), state('30000', '480', ''), '', 2)).toEqual({})
  })
})

describe('rateLine', () => {
  it('names the own rate, the market one and a deal off the market', () => {
    expect(rateLine({ rate: '93.75', gave: '45000', got: '480', market: '92.4' })).toEqual({
      value: '93.75',
      source: 'own',
      deviation: '1.5',
    })
    expect(rateLine({ rate: '', gave: '45000', got: '', market: '92.4' })).toEqual({
      value: '92.4',
      source: 'market',
      deviation: null,
    })
    expect(rateLine({ rate: '', gave: '45000', got: '487', market: '92.4' })).toEqual({
      value: '92.40246407',
      source: 'market',
      deviation: null,
    })
    expect(rateLine({ rate: '', gave: '45000', got: '470', market: '92.4' })).toEqual({
      value: '95.74468085',
      source: 'deal',
      deviation: '3.6',
    })
    expect(rateLine({ rate: '', gave: '45000', got: '470', market: null })).toEqual({
      value: '95.74468085',
      source: 'deal',
      deviation: null,
    })
    expect(rateLine({ rate: '', gave: '', got: '', market: null })).toEqual({
      value: null,
      source: 'none',
      deviation: null,
    })
  })
})
