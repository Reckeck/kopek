import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { txOriginMark } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { formatDayMonthShort, formatMonthKey } from '@/shared/lib/format'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'

/**
 * The card's «who made it» line (Q111): «Создано автоматизацией «Зарплата» · за 5 нояб.» leading to the automation,
 * «задним числом» for a back-dated run; the deposit's interest leads to its account. `null` for one entered by hand.
 */
export function useTxOrigin(tx: MaybeRefOrGetter<Transaction>) {
  const { t } = useI18n()
  const automationId = computed(() => {
    const mark = txOriginMark(toValue(tx))
    return mark?.kind === 'automation' ? mark.automationId : null
  })
  const card = useQuery({
    queryKey: computed(() => WORKFLOW_KEYS.card(automationId.value)),
    queryFn: () => call<AutomationCard>('get_automation_card', { id: automationId.value }),
    enabled: computed(() => automationId.value !== null),
    retry: false,
    placeholderData: keepPreviousData,
  })
  const current = computed(() => (card.data.value?.id === automationId.value ? card.data.value : null))

  return computed((): { text: string; target: EntityRef | null } | null => {
    const mark = txOriginMark(toValue(tx), current.value?.runs ?? [])
    if (!mark) return null
    if (mark.kind === 'import') return { text: t('txOrigin.card.import'), target: null }
    if (mark.kind === 'interest') {
      const period = mark.period ? t('txOrigin.card.for', { day: formatMonthKey(mark.period, { month: 'long' }) }) : ''
      return {
        text: [t('txOrigin.card.interest'), period].filter(Boolean).join(' · '),
        target: { kind: 'store', id: mark.storeId },
      }
    }
    const name = current.value?.name
    const who = name ? t('txOrigin.card.automation', { name }) : t('txOrigin.card.automationUnnamed')
    const head = mark.backdated ? `${who} ${t('txOrigin.card.backdated')}` : who
    const day = mark.planned ? t('txOrigin.card.for', { day: formatDayMonthShort(mark.planned) }) : ''
    // A deleted automation has no card to open: the line stays, without the link.
    const target: EntityRef | null = card.isError.value ? null : { kind: 'automation', id: mark.automationId }
    return { text: [head, day].filter(Boolean).join(' · '), target }
  })
}
