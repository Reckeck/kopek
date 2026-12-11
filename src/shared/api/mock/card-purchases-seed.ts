/**
 * Invented card purchases of the followed exchange account for the browser mock (card-fx): five of them in baht,
 * paid with USDT and USDC, one pending, one refund, one with a category the user gave, one with a long shop name.
 * The shops, cities and amounts are made up. Mirrors the shape of `CryptoTx.purchase` (`crates/model`).
 */

import type { MockEvent } from './crypto-operations-seed'

const leg = (symbol: 'USDT' | 'USDC', amount: string, direction: 'in' | 'out' = 'out') => ({
  direction,
  symbol,
  assetKey: `fiat|${symbol.toLowerCase()}`,
  amount,
})

const base = (id: string, time: string): Omit<MockEvent, 'legs' | 'card'> => ({
  id,
  time,
  kind: 'transfer',
  direction: 'out',
  symbol: 'USDT',
  assetKey: 'fiat|usdt',
  amount: '0',
  from: '',
  to: '',
  exchange: 'bybit',
  hash: id.replace('card:', ''),
})

/** The six events: five purchases and the refund of the second. */
export function cardEvents(): MockEvent[] {
  return [
    {
      ...base('card:mock-1', '2026-11-18T08:40:00Z'),
      legs: [leg('USDT', '20'), leg('USDC', '16.5')],
      card: {
        price: '1200',
        price_currency: 'THB',
        network_amount: '36.38',
        fee: '0.42',
        charged: '36.80',
        charged_currency: 'USD',
        shop: 'Invented Cafe',
        country: 'THA',
        city: 'Invented City',
        mcc: '5814',
        points: '36',
        state: 'cleared',
      },
    },
    {
      ...base('card:mock-2', '2026-11-12T11:10:00Z'),
      legs: [leg('USDT', '62.5')],
      card: {
        price: '2150',
        price_currency: 'THB',
        network_amount: '61.4',
        fee: '1.1',
        charged: '62.5',
        charged_currency: 'USD',
        shop: 'Invented Market',
        country: 'THA',
        city: 'Invented City',
        mcc: '5411',
        points: '62',
        state: 'cleared',
      },
    },
    {
      ...base('card-refund:mock-2', '2026-11-19T09:00:00Z'),
      direction: 'in',
      legs: [leg('USDT', '61.4', 'in')],
      card: {
        price: '2150',
        price_currency: 'THB',
        network_amount: '61.4',
        charged: '61.4',
        charged_currency: 'USD',
        shop: 'Invented Market',
        country: 'THA',
        city: 'Invented City',
        mcc: '5411',
        state: 'refund',
      },
    },
    {
      ...base('card:mock-3', '2026-11-20T15:25:00Z'),
      legs: [leg('USDC', '9.9')],
      card: {
        price: '340',
        price_currency: 'THB',
        network_amount: '9.7',
        fee: '0.2',
        charged: '9.9',
        charged_currency: 'USD',
        shop: 'Invented Cinema',
        country: 'THA',
        mcc: '7832',
        state: 'pending',
      },
      givenCategories: ['entertainment'],
    },
    {
      ...base('card:mock-4', '2026-11-21T07:05:00Z'),
      legs: [leg('USDT', '14.2')],
      card: {
        price: '490',
        price_currency: 'THB',
        network_amount: '14',
        fee: '0.2',
        charged: '14.2',
        charged_currency: 'USD',
        shop: 'Invented Artisan Bakery And Coffee Roasters Of The Old Quarter Branch Number Seven',
        country: 'THA',
        city: 'Invented City',
        mcc: '5462',
        state: 'cleared',
      },
    },
  ]
}
