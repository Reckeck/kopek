import { useI18n } from 'vue-i18n'
import { CopyPlus } from 'lucide-vue-next'

import { copyText } from '@/shared/lib/clipboard'
import { formatMoney, type MoneyFormatOptions } from '@/shared/lib/format'
import type { UiAction } from '@/shared/ui/context-menu'

/** «Копировать сумму» for the menu of a row that shows a sum: copies it as the row reads (`3 420 ₽`), unsigned. */
export function useCopyAmountAction() {
  const { t } = useI18n()
  return (amount: string | number, options: MoneyFormatOptions = {}): UiAction => ({
    id: 'copy-amount',
    label: t('tx.menu.copyAmount'),
    icon: CopyPlus,
    run: () => void copyText(formatMoney(String(amount).replace(/^-/, ''), options), 'tx.menu.amountCopied'),
  })
}
