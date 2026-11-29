import { describe, expect, it } from 'vitest'

import { txOriginMark } from './tx-origin'

const topup = (origin: unknown, categories: string[] = ['salary']) =>
  ({
    topup: {
      meta: {
        id: 'tx-1',
        timestamp: '2026-11-05T09:00:00Z',
        comment: '',
        categories,
        flow_id: null,
        contact_id: null,
        origin,
      },
      store_id: 'card',
      asset: { symbol: 'RUB', kind: 'fiat' },
      amount: '100',
    },
  }) as unknown as Transaction

describe('txOriginMark', () => {
  it('names the automation that booked it, with the moment it was for', () => {
    const tx = topup({ automation: { automation_id: 'salary', planned_at: '2026-11-05T09:00:00Z' } })
    expect(txOriginMark(tx)).toEqual({
      kind: 'automation',
      automationId: 'salary',
      runId: null,
      planned: '2026-11-05T09:00:00Z',
      backdated: false,
    })
  })

  it('names a scheme by its workflow and run, the planned day first', () => {
    const tx = topup({
      workflow: { workflow_id: 'wf', run_id: 'run-1', planned_at: '2026-11-05T09:00:00Z', planned_date: '2026-11-05' },
    })
    expect(txOriginMark(tx)).toEqual({
      kind: 'automation',
      automationId: 'wf',
      runId: 'run-1',
      planned: '2026-11-05',
      backdated: false,
    })
  })

  it('says a run started «задним числом» and dates it by the moment it ran as of', () => {
    const tx = topup({ workflow: { workflow_id: 'wf', run_id: 'run-1', planned_at: null } })
    const runs = [
      { tx_ids: ['other'], as_of: '2026-10-01T09:00:00Z' },
      { tx_ids: ['tx-1'], as_of: '2026-10-05T09:00:00Z' },
    ]
    expect(txOriginMark(tx, runs)).toMatchObject({
      kind: 'automation',
      backdated: true,
      planned: '2026-10-05T09:00:00Z',
    })
  })

  it('tells the interest the app accrued on a deposit from an automation', () => {
    const tx = topup({ automation: { automation_id: 'interest:dep-1', planned_at: '2026-10' } }, ['deposit_interest'])
    expect(txOriginMark(tx)).toEqual({ kind: 'interest', storeId: 'dep-1', period: '2026-10' })
  })

  it('marks an exchange import, unless its category already says so', () => {
    expect(txOriginMark(topup({ import: { exec_id: 'fill' } }, []))).toEqual({ kind: 'import' })
    expect(txOriginMark(topup({ import: { exec_id: 'fill' } }, ['exchange_import']))).toBeNull()
  })

  it('has no mark for what the user entered, an opening balance included', () => {
    expect(txOriginMark(topup('manual'))).toBeNull()
    expect(txOriginMark(topup('manual', ['opening_balance']))).toBeNull()
  })
})
