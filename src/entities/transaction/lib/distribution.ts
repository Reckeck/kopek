import { type Component, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { CreditCard, Flag, Target, Vault } from 'lucide-vue-next'

import { call } from '@/shared/api/ipc'
import { formatPct } from '@/shared/lib/format'
import { txKind, txMeta } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'

/** Where a part of a distributed income went. */
export type PartPlace = 'store' | 'envelope' | 'goal' | 'none'

/** The stored parts of a distributed income (spec S6), the remainder last; none for anything else. */
export function incomeParts(tx: Transaction): DistributionPart[] {
  return txKind(tx) === 'topup' && 'topup' in tx ? (tx.topup.distribution ?? []) : []
}

/** The parts that went somewhere: the marker «разложено на 3» counts these (board 454015). */
export function movedParts(parts: DistributionPart[]): DistributionPart[] {
  return parts.filter((part) => part.kind !== 'remainder')
}

export function partPlace(part: DistributionPart): PartPlace {
  const target = part.target
  if (target === 'none') return 'none'
  if ('store' in target) return 'store'
  if ('envelope' in target) return 'envelope'
  return 'goal'
}

/** «5 %» of a part asked as a share of the income; `null` for a sum or the remainder. */
export function partPct(part: DistributionPart): string | null {
  return typeof part.kind === 'object' && 'percent' in part.kind
    ? formatPct(Number(part.kind.percent.pct), { decimals: 0 })
    : null
}

/** The income a transfer or an envelope move was distributed from (spec S9). */
export function incomeRefOf(tx: Transaction): string | null {
  return txMeta(tx).income_ref ?? null
}

export const PART_ICON: Record<PartPlace, Component> = { store: Vault, envelope: Target, goal: Flag, none: CreditCard }

/**
 * A part in words (boards 454015, 454204): «На счёт «Подушка»» with `Тинькофф → Альфа-Банк`, «В конверт
 * «Отпуск»» with `внутри Тинькофф · 5 %`, the remainder as «Остаётся на карте» with the income's wallet.
 */
export function useDistributionNames() {
  const { t } = useI18n()
  const context = useTxContext()
  const envelopes = useQuery({
    queryKey: ['envelopes', 'all'],
    queryFn: () => call<EnvelopeView[]>('list_envelopes'),
    placeholderData: (previous) => previous,
  })
  const goals = useQuery({
    queryKey: ['goals'],
    queryFn: () => call<Goal[]>('list_goals'),
    placeholderData: (previous) => previous,
  })
  const envelopeName = computed(
    () => new Map((envelopes.data.value ?? []).map((view) => [view.envelope.id, view.envelope.name])),
  )
  const goalName = computed(() => new Map((goals.data.value ?? []).map((goal) => [goal.id, goal.name])))

  function title(part: DistributionPart): string {
    const target = part.target
    if (target === 'none') return t('distribution.part.rest')
    if ('store' in target) return t('distribution.part.store', { name: context.storeName(target.store.id) })
    if ('envelope' in target)
      return t('distribution.part.envelope', { name: envelopeName.value.get(target.envelope.id) ?? '…' })
    return t('distribution.part.goal', { name: goalName.value.get(target.goal.goal_id) ?? '…' })
  }
  /** `storeId` is the income's wallet. */
  function line(part: DistributionPart, storeId: string): string {
    const target = part.target
    const own = context.storeName(storeId)
    const pct = partPct(part)
    if (target === 'none') return own
    if ('store' in target) return `${own} → ${context.storeName(target.store.id)}`
    return [t('distribution.part.inside', { name: own }), pct].filter(Boolean).join(' · ')
  }
  return { title, line }
}
