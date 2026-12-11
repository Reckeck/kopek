import { beforeEach, describe, expect, it } from 'vitest'

import { attachments } from './card-purchases'
import { cryptoOperationsCommands } from './commands-crypto-operations'
import { cryptoPurchasesCommands } from './commands-crypto-purchases'
import { bybitImportStagingCommands } from './commands-exchange'
import { conversionCommands } from './conversion'
import { mockKeyStatus } from './exchange-data'

const ask = <T>(commands: Record<string, (call: never) => Promise<unknown>>, cmd: string, input: unknown) =>
  commands[cmd]({ cmd, args: { input }, body: input as Record<string, unknown> } as never) as Promise<T>

const detail = (id: string) =>
  ask<CryptoOperationDetail>(cryptoOperationsCommands, 'crypto_operation_detail', { id, with_candidates: false })

beforeEach(() => attachments.clear())

describe('the card purchases mock', () => {
  it('lists five purchases and the refund of one, with a guessed category and one the user gave', async () => {
    const rows = await ask<CardPurchaseRow[]>(cryptoPurchasesCommands, 'list_card_purchases', {
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(rows).toHaveLength(5)
    expect(rows.filter((row) => row.refund)).toHaveLength(1)
    expect(rows.filter((row) => row.state === 'pending')).toHaveLength(1)
    expect(rows.find((row) => row.event_id === 'card:mock-3')?.categories_guessed).toBe(false)
    expect(rows.find((row) => row.event_id === 'card:mock-2')?.categories_guessed).toBe(true)
    expect(rows.map((row) => row.time)).toEqual([...rows.map((row) => row.time)].sort().reverse())
    const groceries = await ask<CardPurchaseRow[]>(cryptoPurchasesCommands, 'list_card_purchases', {
      from: '2026-11-01',
      to: '2026-11-30',
      category: 'groceries',
    })
    expect(groceries.map((row) => row.event_id).sort()).toEqual(['card-refund:mock-2', 'card:mock-2', 'card:mock-4'])
  })

  it('shows the whole purchase and its cost on the card of the operation', async () => {
    const card = await detail('card:mock-1')
    expect(card.row.legs.map((leg) => leg.symbol)).toEqual(['USDT', 'USDC'])
    expect(card.purchase?.counted).toBe('yes')
    expect(card.purchase?.shop_source).toBe('source')
    expect(card.purchase?.cost?.price).toBe('1200')
    expect(card.can_attach).toBe(true)
  })

  it('attaches a purchase to an outgoing move and takes it off again', async () => {
    expect((await detail('cev:2')).purchase).toBeUndefined()
    await ask(cryptoPurchasesCommands, 'set_crypto_purchase', {
      event_id: 'cev:2',
      purchase: { price: '900', price_currency: ' thb ', shop: ' Invented Shop ' },
    })
    const attached = await detail('cev:2')
    expect(attached.purchase).toMatchObject({
      price: '900',
      price_currency: 'THB',
      price_source: 'user',
      shop: 'Invented Shop',
    })
    expect(attached.row.corrected).toBe(true)
    await ask(cryptoPurchasesCommands, 'set_crypto_purchase', { event_id: 'cev:2', purchase: null })
    expect((await detail('cev:2')).purchase).toBeUndefined()
    await expect(
      ask(cryptoPurchasesCommands, 'set_crypto_purchase', {
        event_id: 'cev:1',
        purchase: { price: '1', price_currency: 'THB' },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })

  it('counts the purchases in the conversion report, the refund apart', async () => {
    const report = await ask<ConversionReport>(conversionCommands, 'get_conversion_report', {
      from: '2026-11-01',
      to: '2026-11-30',
    })
    const ids = report.operations.map((row) => row.tx_id)
    expect(ids).toEqual(expect.arrayContaining(['card:mock-1', 'card:mock-2']))
    expect(ids).not.toContain('card-refund:mock-2')
  })

  it('answers sync_running to a second sync of the same wallet', async () => {
    mockKeyStatus.value = { ...mockKeyStatus.value, configured: true }
    const sync = () =>
      ask<{ notice: string | null }>(bybitImportStagingCommands, 'import_bybit_history', { store_id: 'mock-wallet' })
    expect((await sync()).notice).toBeNull()
    expect((await sync()).notice).toBe('sync_running')
  })
})
