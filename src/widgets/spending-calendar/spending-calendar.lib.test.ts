import { describe, expect, it } from 'vitest'

import { numberFormat } from '@/shared/lib/format'

import { shortSum } from './spending-calendar.lib'

const mark = (value: string) => `${value}k`
const one = (value: number) => numberFormat({ maximumFractionDigits: 1 }).format(value)

describe('shortSum', () => {
  it('keeps the sign and small sums whole', () => {
    expect(shortSum(-800, mark)).toBe('−800')
    expect(shortSum(25, mark)).toBe('+25')
  })
  it('shortens thousands to one decimal', () => {
    expect(shortSum(-1240, mark)).toBe(`−${one(1.2)}k`)
    expect(shortSum(30000, mark)).toBe('+30k')
    expect(shortSum(-4680, mark)).toBe(`−${one(4.7)}k`)
  })
})
