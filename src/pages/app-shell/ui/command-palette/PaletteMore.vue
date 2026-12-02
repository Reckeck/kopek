<script setup lang="ts">
import { type Component, computed } from 'vue'
import { type RouteLocationRaw, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, Calculator, CircleHelp, Flag, LayoutGrid, Lock, Plus, RefreshCw, Settings, Sparkles, TrendingUp } from 'lucide-vue-next'

import { walletRow } from '@/entities/store'
import { usePriceRefresh } from '@/features/price-refresh'
import { useStoreTree } from '@/shared/api/queries'
import { CommandGroup } from '@/shared/ui/command'
import { openConverter } from '@/shared/lib/converter'
import { openCalculator, openRates } from '@/shared/lib/tools'
import { AREA_OFF_ROUTE, useAreas } from '@/shared/lib/areas'
import { CRYPTO_MODULE_OFF_ROUTE, isCryptoModuleLocation, useCryptoModule } from '@/shared/lib/crypto-module'
import { entityKey } from '@/shared/lib/entity-link'
import { hotkeyLabel } from '@/shared/lib/hotkeys'
import { useCoarsePointer } from '@/shared/lib/phone'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useSettingsStore } from '@/shared/store/settings'
import { useVaultStore } from '@/shared/store/vault'

import { useHelp } from '../../model/use-help'
import { NAV_SECTIONS, sectionOfRoute } from '../../lib/nav-sections'
import PaletteRow from './PaletteRow.vue'
import { pageLines } from './palette-lines'
import { usePaletteIndex } from './use-palette-index'

/**
 * What a typed query also finds (Shell · 4): the app's actions, the wallets,
 * settings and sub-tabs. An empty Ctrl K keeps to `PaletteStart`.
 */
const props = defineProps<{ run: (action: () => void) => void }>()
const emit = defineEmits<{ quickAdd: []; settings: []; lock: [] }>()
const vault = useVaultStore()
const help = useHelp()

const { t } = useI18n()
const router = useRouter()
const settings = useSettingsStore()
const priceRefresh = usePriceRefresh()
const go = (to: RouteLocationRaw) => props.run(() => void router.push(to))

const tree = useStoreTree()
/** Live wallets first; archived ones (Q132) after them, muted and marked, so they can be found and restored. */
const wallets = computed(() => {
  const nodes = flattenStoreTree(tree.data.value ?? [])
  const row = (node: StoreTreeNode) => {
    const base = walletRow(node, t, settings.baseCurrency)
    if (!node.store.archived) return { ...base, archived: false }
    return { ...base, detail: [base.detail, t('subAccount.archivedBadge')].join(' · '), archived: true }
  }
  return [...nodes.filter((node) => !node.store.archived), ...nodes.filter((node) => node.store.archived)].map(row)
})
const index = usePaletteIndex(computed(() => NAV_SECTIONS.map((section) => section.root)))
/** Sub-tabs: a heading and its entries. */
const crypto = useCryptoModule()
const areas = useAreas()
/** The screens of the crypto module, the advanced level and the modules only while their area shows (owner, Q17; spec app-levels D6); an explain screen is never a destination. */
const tabs = computed(() =>
  index.tabs.value.filter((entry) => {
    const { name, query } = entry.to as { name?: string; query?: Record<string, string> }
    return (
      name !== CRYPTO_MODULE_OFF_ROUTE &&
      name !== AREA_OFF_ROUTE &&
      (crypto.on.value || !isCryptoModuleLocation(name, query)) &&
      areas.shown(name, query)
    )
  }),
)
const pages = computed(() =>
  tabs.value.map((entry) => {
    const name = String((entry.to as { name?: string }).name ?? '')
    return { ...entry, ...pageLines(entry.label), icon: sectionOfRoute(name)?.icon ?? LayoutGrid }
  }),
)

interface PaletteCommand {
  id: string
  icon: Component
  label: string
  /** The key that runs it without the palette: the row's second line. */
  key?: string
  keywords?: string
  run: () => void
}
/** A finger has no keys: the line stays empty there (as `CommandShortcut` hid them). */
const coarse = useCoarsePointer()
const keyOf = (key: string) => (coarse.value ? undefined : key)
const actions = computed<PaletteCommand[]>(() =>
  [
    { id: 'quick-add', icon: Plus, label: t('quickAdd.title'), key: keyOf(hotkeyLabel('quickAdd')), run: () => props.run(() => emit('quickAdd')) },
    ...(areas.shown('money-together')
      ? [
          {
            id: 'new-event',
            icon: Flag,
            label: t('eventScreen.new.title'),
            keywords: t('palette.keywords.money-together'),
            run: () => go({ name: 'money-together', query: { new: '1' } }),
          },
        ]
      : []),
    { id: 'refresh', icon: RefreshCw, label: t('store.refresh'), run: () => props.run(() => priceRefresh.mutate()) },
    { id: 'settings', icon: Settings, label: t('settingsShell.title'), run: () => props.run(() => emit('settings')) },
    { id: 'whats-new', icon: Sparkles, label: t('whatsNew.title'), run: () => go({ name: 'settings', query: { section: 'about', whatsNew: '1' } }) },
    { id: 'help', icon: CircleHelp, label: t('helpCenter.title'), key: keyOf('?'), keywords: t('palette.keywords.help'), run: () => props.run(() => help.show()) },
    { id: 'converter', icon: ArrowLeftRight, label: t('palette.converter'), run: () => props.run(() => openConverter()) },
    { id: 'calculator', icon: Calculator, label: t('tools.calculator'), keywords: t('palette.keywords.tools'), run: () => props.run(() => openCalculator()) },
    { id: 'rates', icon: TrendingUp, label: t('tools.rates'), keywords: t('palette.keywords.tools'), run: () => props.run(() => openRates()) },
    ...(vault.encrypted ? [{ id: 'lock', icon: Lock, label: t('auth.lock'), run: () => props.run(() => emit('lock')) }] : []),
  ],
)
</script>

<template>
  <CommandGroup :heading="t('palette.actions')">
    <!-- Board 432447: a command's second line is its key. -->
    <PaletteRow
      v-for="action in actions"
      :key="action.id"
      :value="`action-${action.id}`"
      :icon="action.icon"
      :title="action.label"
      :subtitle="action.key"
      :data-palette-help="action.id === 'help' || undefined"
      @select="action.run()"
    >
      <span v-if="action.keywords" class="sr-only">{{ action.keywords }}</span>
    </PaletteRow>
  </CommandGroup>
  <CommandGroup :heading="t('palette.wallets')">
    <!-- The same two lines as «To» in an operation: the name, then parent or kind · asset · balance. -->
    <PaletteRow
      v-for="row in wallets"
      :key="row.id"
      :value="`wallet-${row.id}`"
      :icon="row.icon"
      :icon-style="row.color ? { color: row.color } : undefined"
      :title="row.title"
      :subtitle="row.detail"
      :class="row.archived && 'opacity-60'"
      :data-entity="entityKey({ kind: 'store', id: row.id })"
      :data-title="row.title"
      :data-archived="row.archived || undefined"
      @select="go({ name: 'wallet', params: { id: row.id } })"
    />
  </CommandGroup>
  <CommandGroup v-if="pages.length" :heading="t('palette.tabs')">
    <!-- A page: its own name, the section path under it. -->
    <PaletteRow
      v-for="entry in pages"
      :key="entry.id"
      :value="entry.id"
      :icon="entry.icon"
      :title="entry.title"
      :subtitle="entry.path"
      data-palette-page
      @select="go(entry.to)"
    >
      <span class="sr-only">{{ entry.keywords }}</span>
    </PaletteRow>
  </CommandGroup>
</template>
