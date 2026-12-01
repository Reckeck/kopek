import { describe, expect, it } from 'vitest'

import { defaultWalletName, isEvmAddress, isStartDate, shortAddress } from './address'

const ADDRESS = '0x7a3F000000000000000000000000000000009bC1'

describe('crypto address rules', () => {
  it('accepts only 0x and 40 hex digits', () => {
    expect(isEvmAddress(ADDRESS)).toBe(true)
    expect(isEvmAddress(` ${ADDRESS} `)).toBe(true)
    expect(isEvmAddress('0x123')).toBe(false)
    expect(isEvmAddress(`${ADDRESS}z`)).toBe(false)
  })

  it('shortens a long address in the middle', () => {
    expect(shortAddress(ADDRESS)).toBe('0x7a3F…9bC1')
    expect(shortAddress('0x12')).toBe('0x12')
  })

  it('takes a real day since 2009 as a start date', () => {
    expect(isStartDate('2024-02-29')).toBe(true)
    expect(isStartDate('2023-02-29')).toBe(false)
    expect(isStartDate('2008-12-31')).toBe(false)
    expect(isStartDate('')).toBe(false)
  })

  it('names a wallet after the network and the address, and numbers a repeat', () => {
    expect(defaultWalletName('Ethereum', ADDRESS, [])).toBe('Ethereum · 0x7a3F…9bC1')
    expect(defaultWalletName('Ethereum', ADDRESS, ['ethereum · 0x7a3f…9bc1'])).toBe('Ethereum · 0x7a3F…9bC1 (2)')
    expect(defaultWalletName('Base', '', [])).toBe('Base')
  })
})
