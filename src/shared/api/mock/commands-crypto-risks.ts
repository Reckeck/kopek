/**
 * Commands: the risk findings of the followed crypto accounts (spec crypto-risks).
 *
 * The list is one fixed set, a finding of every kind the screen draws, so the card and its empty,
 * dismissed and «no data» states can be tried in the browser. Dismissing keeps the key in memory like the
 * application keeps it in the settings: hidden at that severity, back after a restore.
 */

import { type MockCommands, resolve } from './core'

const NOW = '2026-12-01T09:00:00Z'

const findings: CryptoRiskFindingView[] = [
  {
    id: 'aave_health|aave-v3|ethereum|0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    code: 'aave_health',
    severity: 'danger',
    params: { health_factor: '1.04', liquidatable: 'false', chain: 'Ethereum' },
    at: NOW,
    action: { kind: 'open_position', position_id: 'aave-v3|ethereum|0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' },
  },
  {
    id: 'address_poisoning|0xaaaa999999999999999999999999999999991111',
    code: 'address_poisoning',
    severity: 'warning',
    params: {
      fake: '0xaaaa999999999999999999999999999999991111',
      real: '0xaaaa000000000000000000000000000000001111',
      sent_to_fake: 'false',
    },
    at: NOW,
    action: { kind: 'open_operation', event_id: 'cev-poison-1' },
  },
  {
    id: 'stable_depeg|token:ethereum:USDC:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    code: 'stable_depeg',
    severity: 'warning',
    params: {
      symbol: 'USDC',
      price: '0.985',
      deviation_pct: '1.5',
      held_usd: '1970',
      source: 'coingecko',
      quote_at: NOW,
    },
    at: NOW,
    action: { kind: 'open_asset', asset_key: 'token:ethereum:USDC:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' },
  },
  {
    id: 'concentration|token:ETH',
    code: 'concentration',
    severity: 'warning',
    params: { symbol: 'ETH', share_pct: '72', usd: '5656' },
    at: NOW,
    action: { kind: 'open_asset', asset_key: 'coin:ethereum' },
    dismissal_key: 'concentration|mock-eth|warning',
  },
  {
    id: 'spam_tokens|tokens',
    code: 'spam_tokens',
    severity: 'info',
    params: { count: '3' },
    at: NOW,
    action: { kind: 'review_tokens' },
    dismissal_key: 'spam_tokens|mock|info',
  },
]

const codes: CryptoRiskCode[] = [
  'aave_health',
  'lp_out_of_range',
  'stable_depeg',
  'address_poisoning',
  'spam_tokens',
  'concentration',
]

const dismissed = new Set<string>()

export const cryptoRisksCommands: MockCommands = {
  crypto_list_risks: () => {
    const shown = findings.filter((finding) => !(finding.dismissal_key && dismissed.has(finding.dismissal_key)))
    const view: CryptoRisksView = {
      findings: shown,
      checks: codes.map((code) => ({ code, checked_at: code === 'lp_out_of_range' ? undefined : NOW })),
      dismissed: findings.length - shown.length,
    }
    return resolve(view)
  },
  crypto_dismiss_risk: ({ body }) => {
    const { key } = body as unknown as CryptoDismissRiskInput
    if (!findings.some((finding) => finding.dismissal_key === key)) {
      return Promise.reject({ code: 'INVALID_INPUT', message: 'crypto: this risk cannot be dismissed' })
    }
    dismissed.add(key)
    return resolve(null)
  },
  crypto_restore_risk: ({ body }) => {
    const { key } = (body ?? {}) as unknown as CryptoRestoreRiskInput
    if (key) dismissed.delete(key)
    else dismissed.clear()
    return resolve(null)
  },
}
