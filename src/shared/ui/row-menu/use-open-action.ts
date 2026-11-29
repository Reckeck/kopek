import { useI18n } from 'vue-i18n'
import { ExternalLink } from 'lucide-vue-next'

import type { UiAction } from '@/shared/ui/context-menu'

/** «Открыть» for the menu of a row that has no entity card: what its click does. */
export function useOpenAction() {
  const { t } = useI18n()
  return (run: () => void): UiAction => ({ id: 'open', label: t('actions.open'), icon: ExternalLink, run })
}
