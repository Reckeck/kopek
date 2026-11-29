import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDate } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'

import { topupMarks } from '../lib/deposit-topup'

/**
 * Q106: the `marks` of a money-in («Куда») picker: a deposit whose top-up window has closed by the form's date is shown
 * disabled with «Пополнение закрыто с …». `day` is that date (`YYYY-MM-DD…`, blank — today); `null` / `undefined`
 * means the picker takes no money in (a source) and marks nothing.
 */
export function useTopupMarks(
  nodes: MaybeRefOrGetter<readonly StoreTreeNode[]>,
  day: MaybeRefOrGetter<string | null | undefined>,
) {
  const { t } = useI18n()
  return computed(() => {
    const raw = toValue(day)
    if (raw == null) return undefined
    const on = raw.slice(0, 10) || localDate(new Date())
    const marks = topupMarks(
      toValue(nodes).map((node) => node.store),
      on,
      (since) => t('depositTopup.closedSince', { date: formatDate(since) }),
    )
    return Object.keys(marks).length ? marks : undefined
  })
}
