import { type Ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCategories, useContactSummaries } from '@/shared/api/queries'
import { formatMoney } from '@/shared/lib/format'
import { useTxContext } from '@/shared/lib/tx-context'
import { useSettingsStore } from '@/shared/store/settings'

import { categoryLine, personLine } from './palette-lines'
import type { PaletteHit } from './use-palette-search'

/**
 * The second line of a found entity (board 432447): a category's group, a person's balance, otherwise what kind of
 * thing it is. The balances load only while something is typed.
 */
export function usePaletteLines(searching: Ref<boolean>) {
  const { t } = useI18n()
  const context = useTxContext()
  const settings = useSettingsStore()
  const categories = useCategories()
  const summaries = useContactSummaries(searching)

  const byContact = computed(
    () => new Map((summaries.data.value ?? []).map((summary) => [summary.contact_id, summary])),
  )
  const money = (value: number) => formatMoney(value, { decimals: 0, currency: settings.baseCurrency })

  function lineOf(hit: PaletteHit): string {
    const { kind, id } = hit.target
    if (kind === 'category') {
      const category = categories.data.value?.find((entry) => entry.key === id)
      return categoryLine(category, t, context.categoryName)
    }
    if (kind === 'contact') return personLine(byContact.value.get(id), t, money) || t('entity.kind.contact')
    return t(`entity.kind.${kind}`)
  }

  return { lineOf }
}
