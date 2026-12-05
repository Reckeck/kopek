import en from '@/shared/config/i18n/locales/en.json'
import { mergeLocale } from '@/shared/config/i18n/parts'
import type { LocaleMessages } from '@/shared/config/i18n/parts'

const parts = import.meta.glob<LocaleMessages>('./locales/parts/*.en.json', { eager: true, import: 'default' })

/** Loaded on demand (`loadLocale`): the English messages stay out of the entry chunk. */
export default mergeLocale(en, 'en', parts)
