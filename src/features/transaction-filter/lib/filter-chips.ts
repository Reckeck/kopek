import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'

import { categoryIcon } from '@/shared/lib/category-icons'
import { formatDay, formatMonthKey } from '@/shared/lib/format'
import { presetOf } from '@/shared/lib/period'
import { useTxContext } from '@/shared/lib/tx-context'

import { FILTER_PERIODS } from '../transaction-filter.constants'
import { dayPeriodLabel, filterMonths, forPeriodMonths } from './filter-period'

/** One set filter as a chip: its short name and what takes it off. */
export interface FilterChip {
  key: string
  label: string
  /** Merged into the filter to clear just this one. */
  clear: Partial<TxFilter>
  /** The category's own icon on its chip (board 437954: «Такси» with the arrow). */
  icon?: Component
}

/** Chips a computer shows in the row itself: they have no field there (a report or a link set them). */
export const ROW_CHIP_KEYS = ['kinds', 'fee', 'realized', 'flow', 'asset', 'property']

/**
 * Every set filter but the search, in the order of the `Filters` screen: the phone's line under the
 * search, the computer's row chips, the `Nothing matches the filter` sentence. A wallet fixed by the
 * page (`fixedScope`) is not a filter the user set.
 */
export function useFilterChips(): (filter: TxFilter, fixedScope?: boolean) => FilterChip[] {
  const { t, locale } = useI18n()
  const context = useTxContext()
  return (filter, fixedScope = false) => {
    const chips: FilterChip[] = []
    const add = (key: string, on: unknown, label: () => string, clear: Partial<TxFilter>, icon?: Component) => {
      if (on) chips.push({ key, label: label(), clear, icon })
    }
    const stores = filter.scope.store_ids
    add(
      'scope',
      !fixedScope && stores.length,
      () => (stores.length === 1 ? context.storeName(stores[0]) : t('filter.storesCount', { n: stores.length })),
      { scope: { store_ids: [], include_children: true } },
    )
    add(
      'kinds',
      filter.kinds.length,
      () =>
        filter.kinds.length === 1
          ? t(`tx.kind.${filter.kinds[0]}`)
          : t('filter.kindsCount', { n: filter.kinds.length }),
      { kinds: [] },
    )
    add('period', filter.from || filter.to, () => periodLabel(filter), { from: null, to: null })
    add(
      'for-period',
      filter.period,
      () => {
        const months = forPeriodMonths(filter)
        const span = months ? periodLabel({ ...filter, from: `${months.from}-01`, to: filter.period?.to ?? null }) : ''
        return t('filter.forPeriod.chip', { period: span })
      },
      { period: null },
    )
    add(
      'category',
      filter.category !== null,
      () => (filter.category ? context.categoryName(filter.category) : t('filter.withoutCategory')),
      { category: null },
      filter.category ? categoryIcon(filter.category) : undefined,
    )
    add('asset', filter.asset, () => (filter.asset ?? '').toUpperCase(), { asset: undefined })
    add('contact', filter.contact_id, () => context.contactName(filter.contact_id ?? ''), { contact_id: null })
    add(
      'amount',
      filter.amount_min || filter.amount_max,
      () => `${t('filter.amount')} ${filter.amount_min ?? ''}–${filter.amount_max ?? ''}`,
      { amount_min: null, amount_max: null },
    )
    add(
      'property',
      filter.property_id,
      () => t('filter.property', { name: context.storeName(filter.property_id ?? '') }),
      { property_id: undefined },
    )
    add('flow', filter.flow_id, () => t('filter.flow'), { flow_id: null })
    add('fee', filter.with_fee, () => t('filter.withFee'), { with_fee: false })
    add('realized', filter.realized, () => t('filter.realized'), { realized: false })
    add('auto', filter.auto_only, () => t('filter.chipShort.auto'), { auto_only: false })
    add('manual', filter.manual_only, () => t('filter.chipShort.manual'), { manual_only: false })
    add('debt', filter.debt_only, () => t('filter.chipShort.debt'), { debt_only: false })
    add('files', filter.with_attachments, () => t('filter.chipShort.files'), { with_attachments: false })
    add('internal', filter.hide_internal, () => t('filter.chipShort.internal'), { hide_internal: false })
    add('unpriced', filter.unpriced, () => t('filter.unpriced'), { unpriced: false })
    add('card', filter.card_purchases, () => t('filter.cardPurchases'), { card_purchases: false })
    return chips
  }

  /** Days not on month bounds as days («12 мар – 4 июн»), a quick period by its name («Этот год»), one month by its name. */
  function periodLabel(filter: TxFilter): string {
    const days = dayPeriodLabel(filter, locale.value)
    if (days) return days
    const months = filterMonths(filter)
    const preset = presetOf(months)
    if (preset && FILTER_PERIODS.some((item) => item.preset === preset)) return t(`period.preset.${preset}`)
    const year = months.from.slice(0, 4)
    if (months.from === `${year}-01` && months.to === `${year}-12`) return t('filter.yearChip', { year })
    if (months.from === months.to) {
      const name = formatMonthKey(months.from, { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '')
      return name.charAt(0).toUpperCase() + name.slice(1)
    }
    if (filter.from && filter.to) return `${formatDay(filter.from)} – ${formatDay(filter.to)}`
    return filter.from ? `${t('filter.from')} ${formatDay(filter.from)}` : `${t('filter.to')} ${formatDay(filter.to)}`
  }
}
