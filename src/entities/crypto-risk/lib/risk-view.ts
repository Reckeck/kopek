import type { RouteLocationRaw } from 'vue-router'

import { OP_QUERY_KEY } from '@/shared/lib/entity-link'
import { formatMoney, formatPct } from '@/shared/lib/format'
import { shortHex } from '@/shared/lib/short-hex'

const WEIGHT: Record<CryptoRiskSeverity, number> = { danger: 0, warning: 1, info: 2 }

/** The findings worst first; equal severities keep the order the backend gave. */
export function bySeverity(findings: readonly CryptoRiskFindingView[]): CryptoRiskFindingView[] {
  return findings
    .map((finding, index) => ({ finding, index }))
    .sort((left, right) => WEIGHT[left.finding.severity] - WEIGHT[right.finding.severity] || left.index - right.index)
    .map((entry) => entry.finding)
}

/** How many of the findings are `danger`. */
export function dangerCount(findings: readonly CryptoRiskFindingView[]): number {
  return findings.filter((finding) => finding.severity === 'danger').length
}

/** Where an action leads: a screen, or a part of the crypto screen the user is already on. */
export type RiskTarget = { to: RouteLocationRaw } | { scroll: string }

/** The one thing a finding offers to do. */
export function actionTarget(action: CryptoRiskAction): RiskTarget {
  switch (action.kind) {
    case 'open_position':
      return { to: { name: 'capital-position', params: { id: action.position_id } } }
    case 'open_operation':
      return { to: { name: 'money-operations', query: { view: 'crypto', [OP_QUERY_KEY]: action.event_id } } }
    case 'open_asset':
      return { to: { name: 'capital-asset', params: { id: action.asset_key } } }
    case 'review_tokens':
      return { scroll: '[data-positions-addresses]' }
    case 'filter_protocol':
      // The list has no protocol filter (only kind, network, closed): this scrolls to it.
      return { scroll: '[data-tour="defi-list"]' }
  }
}

const USD = { currency: 'USD', decimals: 0 }

/**
 * The text of a finding: the i18n key (under `cryptoRisks.finding.`) that fits its parameters, and the values to put
 * in. The backend sends plain decimals and names; the numbers are formatted here.
 */
export function findingText(finding: CryptoRiskFindingView): { key: string; values: Record<string, string | number> } {
  const params = finding.params
  const num = (name: string) => Number(params[name] ?? 0)
  switch (finding.code) {
    case 'aave_health':
      return {
        key: params.liquidatable === 'true' ? 'aave_health_now' : 'aave_health',
        values: { hf: params.health_factor ?? '', chain: params.chain ?? '' },
      }
    case 'address_poisoning':
      return {
        key: params.sent_to_fake === 'true' ? 'address_poisoning_sent' : 'address_poisoning',
        values: { fake: shortHex(params.fake ?? ''), real: shortHex(params.real ?? '') },
      }
    case 'spam_tokens':
      return { key: 'spam_tokens', values: { count: num('count') } }
    case 'stable_depeg':
      return {
        key: 'stable_depeg',
        values: {
          symbol: params.symbol ?? '',
          price: params.price ?? '',
          deviation: formatPct(params.deviation_pct, { decimals: 1 }),
          // money: plain — a part of the sentence of the finding
          held: formatMoney(params.held_usd, USD),
        },
      }
    case 'lp_out_of_range':
      return {
        key: `lp_out_of_range.${params.place ?? 'below'}`,
        values: { name: params.name ?? '', asset: params.asset ?? '' },
      }
    case 'concentration':
      return {
        key: params.protocol ? 'concentration.protocol' : 'concentration.asset',
        values: {
          name: params.protocol ?? params.symbol ?? '',
          share: formatPct(params.share_pct, { decimals: 0 }),
          // money: plain — a part of the sentence of the finding
          usd: formatMoney(params.usd, USD),
          unpriced: num('unpriced_count'),
        },
      }
  }
}
