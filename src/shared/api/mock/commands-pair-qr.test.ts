import { describe, expect, it } from 'vitest'

import { pairQrCommands } from './commands-pair-qr'

const run = (cmd: string, body?: unknown, args?: Record<string, unknown>) =>
  pairQrCommands[cmd]?.({ cmd, args, body: body as Record<string, unknown> | undefined })

const SCANNED = 'kopek-pair:1:t:00112233445566778899aabbccddeeff:abcdefghijklmnopqrstuvwxyz'

describe('pair-qr mock', () => {
  it('start answers a picture and a typed code for either flow', async () => {
    const transfer = (await run('pair_qr_start', undefined, { purpose: 'transfer' })) as PairQrView
    expect(transfer.payload_svg).toContain('<svg')
    expect(transfer.code).toMatch(/^\d{6}$/)
    const sync = (await run('pair_qr_start', undefined, { purpose: 'sync' })) as PairQrView
    expect(sync.code).toMatch(/^\d{6}$/)
  })

  it('a typed code connects only when it equals the code of the channel', async () => {
    await expect(run('pair_code_connect', undefined, { purpose: 'sync', code: '12' })).rejects.toMatch(/^SYNC_BAD_CODE/)
    await expect(run('pair_code_connect', undefined, { purpose: 'sync', code: '000000' })).rejects.toMatch(
      /^SYNC_BAD_CODE/,
    )
    await expect(run('pair_code_connect', undefined, { purpose: 'sync', code: '482913' })).resolves.toBeNull()
  })

  it('never puts the payload string into what it answers', async () => {
    const view = await run('pair_qr_start', undefined, { purpose: 'transfer' })
    expect(JSON.stringify(view)).not.toContain('kopek-pair')
  })

  it('scan refuses text that is not ours', async () => {
    await expect(run('pair_qr_scan', undefined, { text: 'https://example.com', purpose: 'transfer' })).rejects.toMatch(
      /^SYNC_QR_INVALID/,
    )
  })

  it('scan then connect works once, with the password for a transfer', async () => {
    const target = (await run('pair_qr_scan', undefined, { text: SCANNED, purpose: 'transfer' })) as PairTarget
    expect(target.purpose).toBe('transfer')
    await expect(run('pair_qr_connect', { token: target.token, password: 'nope' })).rejects.toMatch(/^SECRET/)
    await expect(run('pair_qr_connect', { token: target.token, password: 'secret' })).resolves.toBeNull()
    await expect(run('pair_qr_connect', { token: target.token, password: 'secret' })).rejects.toMatch(/^NOT_FOUND/)
  })

  it('scan refuses a code of the other flow', async () => {
    await expect(run('pair_qr_scan', undefined, { text: SCANNED, purpose: 'sync' })).rejects.toMatch(/^SYNC_QR_INVALID/)
  })

  it('cancel forgets a scan', async () => {
    const target = (await run('pair_qr_scan', undefined, { text: SCANNED, purpose: 'transfer' })) as PairTarget
    await run('pair_qr_cancel', undefined, { purpose: 'transfer' })
    await expect(run('pair_qr_connect', { token: target.token, password: 'secret' })).rejects.toMatch(/^NOT_FOUND/)
  })
})
