import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/** The quick add's title: «Изменить операцию», a link of a chain, the n-th of a row, or plain «Новая операция». */
export function useQuickTitle(state: { editing: () => boolean; inChain: () => boolean; inRow: () => number }) {
  const { t } = useI18n()
  return computed(() => {
    if (state.editing()) return t('quickAdd.editTitle')
    if (state.inChain()) return `${t('quickAdd.title')} · ${t('quickAdd.inChain')}`
    const row = state.inRow()
    return row ? `${t('quickAdd.title')} · ${t('quickAdd.inRow', { n: row + 1 })}` : t('quickAdd.title')
  })
}
