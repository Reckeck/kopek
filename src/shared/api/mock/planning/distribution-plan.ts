/** BQ8 planned distribution parts in the mock (T113): `crates/usecases/src/usecases/planning/distribution_plan.rs`. */

import { txId } from '@/shared/lib/transactions'

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockTransactions } from '../demo'
import { createEffect, dropEffect } from './distribution'
import { expectedCommands, mockExpected } from './expected'
import { fail } from './state'

function incomeOf(id: string): TopupTx {
  const found = mockTransactions.find((tx) => txId(tx) === id)
  if (!found || !('topup' in found) || !found.topup.distribution) return fail('only a distributed income has parts')
  return found.topup
}

function sourceOf(itemId: string): { item: ExpectedItem; income: TopupTx; index: number } {
  const item = mockExpected.find((entry) => entry.id === itemId) ?? fail(`expected item ${itemId}`, 'NOT_FOUND')
  const source = item.source
  if (!source || !('distribution' in source)) return fail('the item is not a distribution part')
  return { item, income: incomeOf(source.distribution.income_id), index: source.distribution.part }
}

const run = (name: string, body?: Record<string, unknown>, args?: Record<string, unknown>) =>
  expectedCommands[name]({ cmd: name, body, args }) as Promise<ExpectedItem>

export const distributionPlanCommands: MockCommands = {
  plan_distribution_part: async ({ body }) => {
    const input = body as PlanDistributionPartInput
    const income = incomeOf(input.income_id)
    const part = income.distribution?.[input.part]
    const target = part?.target
    if (!part || !part.effect || !('transfer' in part.effect) || target === 'none' || !target || !('store' in target))
      return fail('only a done transfer to an account is planned')
    dropEffect(part.effect)
    part.status = 'planned'
    delete part.effect
    const made = await run('create_expected', {
      kind: 'transfer',
      from: { store: income.store_id },
      to_store_id: target.store.id,
      asset: income.asset,
      amount: part.amount,
      earliest: input.date,
      latest: input.date,
      state: 'planned',
      reserve: true,
      note: '',
    })
    const source: ExpectedSource = { distribution: { income_id: input.income_id, part: input.part } }
    const stored = mockExpected.find((entry) => entry.id === made.id)
    if (stored) stored.source = source
    return resolve({ ...made, source })
  },
  complete_distribution_part: async ({ args }) => {
    const { item, income, index } = sourceOf(String(args?.id))
    const part = income.distribution?.[index]
    if (!part) return fail('no such part')
    part.effect = createEffect(income, part)
    part.status = 'done'
    const effect = part.effect
    const settled = (await expectedCommands.settle_expected({
      cmd: 'settle_expected',
      args: undefined,
      body: { id: item.id, categories: [], tx_id: 'transfer' in effect ? effect.transfer.tx_id : undefined },
    })) as SettledExpected
    return resolve(settled.item)
  },
  drop_distribution_part: async ({ args }) => {
    const { item, income, index } = sourceOf(String(args?.id))
    const parts = income.distribution ?? []
    if (parts[index]?.status !== 'planned') return fail('only a planned part is dropped')
    const [gone] = parts.splice(index, 1)
    const rest = parts.find((part) => part.kind === 'remainder')
    if (rest) rest.amount = String(Number(rest.amount) + Number(gone.amount))
    else parts.push({ kind: 'remainder', target: 'none', amount: gone.amount, status: 'done' })
    return run('set_expected_state', undefined, { id: item.id, expectedState: 'cancelled' })
  },
}
