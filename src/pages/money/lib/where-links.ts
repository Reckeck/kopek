import type { RouteLocationRaw } from 'vue-router'

import { drillTo } from '@/shared/lib/drill'

import type { WhereLine } from './where-view'

/**
 * Where a figure of «Куда делись» leads (LINKS-AUDIT, Budget): the operations behind it for the month — spending the
 * payments, the moves the transfers and exchanges, the investments the spot trades, the losses those that paid a fee;
 * the loans the people who owe, what stayed the capital.
 */
export function whereLineTo(key: WhereLine['key'], month: string): RouteLocationRaw {
  switch (key) {
    case 'spending':
      return drillTo({ from: month, kinds: ['payment'] })
    case 'moved':
      return drillTo({ from: month, kinds: ['transfer', 'convert'] })
    case 'invested':
      return drillTo({ from: month, kinds: ['trade_spot'] })
    case 'losses':
      return drillTo({ from: month, withFee: true })
    case 'lent':
      return { name: 'contacts' }
    case 'left':
      return { name: 'money-wealth' }
  }
}

/** «пришло 1 593»: the month's income, the operations that brought money in. */
export const whereIncomeTo = (month: string): RouteLocationRaw => drillTo({ from: month, kinds: ['topup'] })
