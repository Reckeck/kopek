import ru from '@/shared/config/i18n/locales/ru.json'
import { mergeLocale } from '@/shared/config/i18n/parts'
import type { LocaleMessages } from '@/shared/config/i18n/parts'

const parts = import.meta.glob<LocaleMessages>('./locales/parts/*.ru.json', { eager: true, import: 'default' })

/** Loaded on demand (`loadLocale`): the Russian messages stay out of the entry chunk. */
export default mergeLocale(ru, 'ru', parts)
