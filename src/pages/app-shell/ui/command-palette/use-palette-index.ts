import { type Ref, computed } from 'vue'
import { type RouteLocationRaw, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

export interface PaletteEntry {
  id: string
  label: string
  /** Hidden words the search also matches (`Password` finds the vault). */
  keywords: string
  to: RouteLocationRaw
}

/**
 * Views of a page that were pages of their own (Q49): «Операции › Календарь» and the rest, each by its tour id (the old
 * route name, which the keywords keep) and the key of its label.
 */
const PAGE_VIEWS: readonly { id: string; route: string; view: string; section: string; label: string }[] = [
  {
    id: 'transactions-calendar',
    route: 'money-operations',
    view: 'calendar',
    section: 'nav.transactions',
    label: 'transactions.tab.calendar',
  },
  {
    id: 'transactions-bonuses',
    route: 'money-operations',
    view: 'bonuses',
    section: 'nav.transactions',
    label: 'transactions.tab.bonuses',
  },
  {
    id: 'transactions-taxes',
    route: 'money-operations',
    view: 'taxes',
    section: 'nav.transactions',
    label: 'transactions.tab.taxes',
  },
  {
    id: 'crypto-operations',
    route: 'money-operations',
    view: 'crypto',
    section: 'nav.transactions',
    label: 'cryptoTrack.operations.title',
  },
]

/**
 * What the palette finds beyond the screens and wallets: every sub-tab, and the views of a page.
 */
export function usePaletteIndex(screenNames: Ref<string[]>) {
  const { t, te } = useI18n()
  const router = useRouter()
  const words = (key: string) => (te(`palette.keywords.${key}`) ? t(`palette.keywords.${key}`) : '')

  /** «Planning › Goals»: a tab's own name after its section's, from the key the page itself uses. */
  const TAB_PREFIXES = ['planning.tab', 'transactions.tab', 'workflow.tab', 'analytics.group']
  function tabTitle(name: string, section: string): string {
    const tab = name.split('-').slice(1).join('-') || 'list'
    const key = TAB_PREFIXES.map((prefix) => `${prefix}.${tab}`).find((candidate) => te(candidate))
    return key ? `${t(section)} › ${t(key)}` : t(section)
  }

  /** Named routes with a title that are not in the sidebar: tabs inside sections. */
  const tabs = computed<PaletteEntry[]>(() =>
    router
      .getRoutes()
      .filter((entry) => typeof entry.name === 'string' && entry.meta?.i18n && !entry.path.includes(':'))
      .filter((entry) => !screenNames.value.includes(String(entry.name)))
      .map((entry) => ({
        id: `tab-${String(entry.name)}`,
        label: tabTitle(String(entry.name), String(entry.meta.i18n)),
        keywords: words(String(entry.name)),
        to: { name: String(entry.name) },
      }))
      .concat(
        PAGE_VIEWS.map((entry) => ({
          id: `tab-${entry.id}`,
          label: `${t(entry.section)} › ${t(entry.label)}`,
          keywords: words(entry.id),
          to: { name: entry.route, query: { view: entry.view } },
        })),
      ),
  )

  return { tabs }
}
