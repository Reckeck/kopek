<script setup lang="ts">
// check-ui-ignore router-key: keyed by the page record and its params, not by the path
import { computed, onScopeDispose, ref, useTemplateRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useQuery } from '@tanstack/vue-query'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { EnrichmentConsentDialog } from '@/features/enrichment-consent'
import { ReconcileEditHost } from '@/features/transaction-create'
import { QuickAddDialog } from '@/widgets/quick-add'
import { AutomationGlance, WalletGlance } from '@/widgets/quick-glance'
import { useTxRowMenu } from '@/widgets/tx-row-menu'
import { UpdateNotice, useUpdateEvents } from '@/features/app-update'
import { SyncBanner, SyncPairingDialog, SyncPlanDialog, useSyncEvents } from '@/features/vault-sync'
import { MoneyCardHost, MoneyTooltipHost } from '@/entities/currency'
import { PageContainer } from '@/shared/ui/page-container'
import { SidebarInset, SidebarProvider } from '@/shared/ui/sidebar'
import { registerDefaultBack } from '@/shared/lib/drill'
import { withOpenStack } from '@/shared/lib/entity-link'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { SECTION_HOTKEYS, useHotkey } from '@/shared/lib/hotkeys'
import { useIsPhone } from '@/shared/lib/phone'
import { screenTitle } from '@/shared/lib/page-title'
import { useTheme } from '@/shared/lib/theme'
import { provideTxGlances } from '@/shared/lib/tx-glances'
import { provideTxMenu } from '@/shared/lib/tx-menu'
import { useSettingsStore } from '@/shared/store/settings'
import { useVaultStore } from '@/shared/store/vault'

import { showsBottomFab } from './lib/bottom-fab'
import { PAGE_BOTTOM_CLASS, pageBottomInset } from './lib/page-bottom'
import { breadcrumbs } from './lib/breadcrumbs'
import { walletAncestors } from './lib/wallet-trail'
import { NAV_SECTIONS, SECTION_TOP_ROUTES } from './lib/nav-sections'
import { useBackButton } from './model/use-back-button'
import { usePageScroller } from './model/use-page-scroller'
import { useBackendNotices } from './model/use-backend-notices'
import { useCacheEvents } from './model/use-cache-events'
import { useRecordPlaces } from './model/use-recent-places'
import {
  useConnectivity,
  useNativeMenuBlock,
  useShellActions,
  useTourAutostart,
} from './model/use-shell-state'
import { AppBottomNav } from './ui/app-bottom-nav'
import { BOTTOM_SLOT_ID, bottomSlotTaken } from '@/shared/lib/bottom-slot'
import { AppHeader } from './ui/app-header'
import { AppSidebar } from './ui/app-sidebar'
import { CommandPalette } from './ui/command-palette'
import { EntityHost } from './ui/entity-host'
import { HelpDialog } from './ui/help-dialog'
import { SandboxBar } from './ui/sandbox-bar'
import { ToolDialogs } from './ui/tool-dialogs'
import { call } from '@/shared/api/ipc'
import { useCategories, useContacts, useStoreTree } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { Scroller } from '@/shared/ui/scroller'

/**
 * The frame around every unlocked screen: sidebar, top bar, the page, and the
 * app-wide dialogs. Background events are handled here once for all screens.
 */
// Every list of operations below makes a wallet's name and `Auto` a glance.
provideTxGlances({ wallet: WalletGlance, automation: AutomationGlance })
// …and every row of an operation has the same right-click menu / long-press sheet.
provideTxMenu(useTxRowMenu())
const { t } = useI18n()
const route = useRoute()
const settingsStore = useSettingsStore()
const vault = useVaultStore()

useTheme()
useNativeMenuBlock()
useCacheEvents()
useBackendNotices()
useSyncEvents()
useUpdateEvents()
useBackButton()

const { isOnline } = useConnectivity()
useTourAutostart()
const { quickAddOpen, openSettings, lock } = useShellActions()

/** On a wallet page and its balance history (board 442549) the bar names the wallet; elsewhere the screen. */
const tree = useStoreTree()
/** Its history, statement and settings are the wallet page's `?view=` (Q49): the bar names the wallet on each. */
const walletName = computed(() => {
  if (route.name !== 'wallet') return null
  return flattenStoreTree(tree.data.value ?? []).find((node) => node.store.id === route.params.id)?.store.name ?? null
})
/** «Бюджет › План ›» before a nested page's title on a desktop: the way back without a Back button (owner, 27.11). */
const crumbs = computed(() => [
  ...breadcrumbs(route).map((crumb) => ({ label: t(crumb.key), to: crumb.to })),
  // A sub-account goes through the accounts above it: «Капитал › Тинькофф › Подушка».
  ...(route.name === 'wallet'
    ? walletAncestors(tree.data.value ?? [], String(route.params.id)).map((node) => ({
        label: node.store.name,
        to: { name: 'wallet', params: { id: node.store.id } },
      }))
    : []),
])
// Home says `No connection` in its own bar, with the rates' age (Currency-2 · 8); the red badge is for the other screens.
const headerOnline = computed(() => isOnline.value || route.name === 'dashboard')
/** A category's month (board 475463) is titled by the category: «Кафе». */
const categories = useCategories()
const categoryTitle = computed(() =>
  route.name === 'money-category' ? categoryKeyLabel(String(route.params.key), categories.data.value, t) : null,
)
/** A person's page (board 858478) is titled by the name: «Олег». */
const contacts = useContacts(() => route.name === 'people-contact')
const contactTitle = computed(() =>
  route.name === 'people-contact' ? ((contacts.data.value ?? []).find((entry) => entry.id === route.params.id)?.name ?? null) : null,
)
/** A shared event (board 850508) is titled by the event: «Шашлыки» (the same cache entry as its screen). */
const onEvent = computed(() => route.name === 'money-together-event')
const sharedEvent = useQuery({
  // no placeholder: another event's title must not stay over this one
  queryKey: computed(() => ['shared-events', 'detail', String(route.params.id ?? '')]),
  queryFn: () => call<SharedEventView>('get_shared_event', { id: String(route.params.id ?? '') }),
  enabled: onEvent,
})
const eventTitle = computed(() => (onEvent.value ? (sharedEvent.data.value?.event.title ?? null) : null))
/** A goal (board 529264) is titled by its name: «Отпуск в Грузии» (the same cache entry as its screen). */
const onGoal = computed(() => route.name === 'money-goal')
const goals = useQuery({ queryKey: ['goal-progress'], queryFn: () => call<GoalProgress[]>('get_goal_progress'), enabled: onGoal })
const goalTitle = computed(() => (onGoal.value ? (goals.data.value?.find((entry) => entry.goal.id === route.params.id)?.goal.name ?? null) : null))
const pageTitle = computed(
  () =>
    walletName.value ??
    categoryTitle.value ??
    contactTitle.value ??
    eventTitle.value ??
    goalTitle.value ??
    // A screen named after its thing (an asset, a DeFi position) says so itself (`useScreenTitle`).
    screenTitle() ??
    t(route.meta.i18n ?? 'app.title'),
)
useRecordPlaces(pageTitle)
useHotkey('quickAdd', () => (quickAddOpen.value = true))
const router = useRouter()
/** A jump to a list of operations from here offers «← <this screen>» (docs/ui-links.md, 22–23); an open card is not part of the way back. */
onScopeDispose(
  registerDefaultBack(() => ({
    to: router.resolve({ path: route.path, query: withOpenStack(route.query, []) }).fullPath,
    label: pageTitle.value,
  })),
)
/** Alt 1…5: a section without the search (Paths 1 · 7). */
for (const [index, id] of SECTION_HOTKEYS.entries()) useHotkey(id, () => void router.push({ name: NAV_SECTIONS[index]?.root ?? 'dashboard' }))

/** The shell's child page and its params: a section's own sub-routes do not change it. */
const pageKey = computed(() => `${route.matched[1]?.path ?? route.path}?${JSON.stringify(route.params)}`)

const phone = useIsPhone()
/** A full-screen route (the workflow editor) has the phone to itself; on a desktop it fills the window without scrolling. */
const fullscreen = computed(() => phone.value && route.meta.fullscreen === true)
/** Typing: the keyboard is up, the bottom bar would only sit on top of it. */
const typing = ref(false)
const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable="true"]'
useEventListener(document, 'focusin', (event: FocusEvent) => {
  typing.value = event.target instanceof Element && event.target.matches(TEXT_FIELD)
})
useEventListener(document, 'focusout', () => {
  typing.value = false
})
const bottomNav = computed(() => phone.value && !fullscreen.value && !typing.value)
/** Top of the page; its sides come from PageContainer, its bottom from the body's padding (Q38, `lib/page-bottom`). */
const pageClass = computed(() => {
  // The sandbox bar above takes the status bar's inset itself.
  if (fullscreen.value) return ['overflow-hidden pb-safe', !vault.sandbox && 'pt-safe']
  return 'pt-2'
})
/** What covers the scroller's bottom: the «+» over a section root, the bottom bar, or the gesture bar. */
const bottomInset = computed(() => {
  if (!bottomNav.value) return pageBottomInset('edge')
  return pageBottomInset(showsBottomFab(route.name, SECTION_TOP_ROUTES) && !bottomSlotTaken.value ? 'fab' : 'bar')
})
const { scrolled, fabHidden, scrollerStyle } = usePageScroller(useTemplateRef<{ $el: HTMLElement }>('scroller'), fullscreen, bottomInset)
</script>

<template>
  <SidebarProvider class="h-full min-h-0">
    <AppSidebar @lock="lock" @open-settings="openSettings()" />

    <SidebarInset class="min-h-0 min-w-0 overflow-hidden">
      <!-- On a desktop the sandbox bar lines up with the page; a phone keeps it edge to edge under the status bar. -->
      <PageContainer v-if="vault.sandbox" class="shrink-0 overflow-hidden scrollbar-stable max-md:px-0 md:pt-2">
        <SandboxBar />
      </PageContainer>
      <AppHeader
        v-if="!fullscreen"
        :title="pageTitle"
        :crumbs="crumbs"
        :online="headerOnline"
        :covered="vault.sandbox"
        :scrolled="scrolled"
      >
        <template #search>
          <CommandPalette @quick-add="quickAddOpen = true" @settings="openSettings()" @lock="lock" />
        </template>
      </AppHeader>

      <!-- Under the header, outside the scroller (its edge fade): an arriving banner must not push the page (rule 17). -->
      <div class="banner-stack pointer-events-none fixed inset-x-0 z-banner flex flex-col items-center gap-2 px-4">
        <div class="grid w-full max-w-md gap-2">
          <SyncBanner />
          <UpdateNotice />
        </div>
      </div>
      <PageContainer
        ref="scroller" :as="Scroller"
        :inset="fullscreen ? 'none' : 'page'"
        class="@container min-h-0 flex-1 scrollbar-stable"
        :class="pageClass"
        :style="scrollerStyle"
        :body-class="route.meta.fullscreen ? 'h-full max-w-none' : ['min-h-full', PAGE_BOTTOM_CLASS]"
        data-page-scroller
      >
        <!-- Keyed by the page and its params, not the path: /stores/a → /stores/b gets a fresh
             page (its widgets keep local state per wallet), while a sub-tab of a section
             (/money/operations?view=calendar) keeps the section mounted (rule 17). -->
        <RouterView :key="pageKey" />
      </PageContainer>
      <!-- A page's own bar (the picked operations) takes the bottom bar's place on a phone. -->
      <div :id="BOTTOM_SLOT_ID" class="shrink-0 empty:hidden" data-bottom-bar />
      <AppBottomNav v-if="bottomNav && !bottomSlotTaken" :fab-hidden="fabHidden" @quick-add="quickAddOpen = true" />
    </SidebarInset>

    <MoneyTooltipHost />
    <MoneyCardHost />
    <EntityHost />
    <ToolDialogs />
    <HelpDialog />
    <QuickAddDialog v-model:open="quickAddOpen" />
    <ReconcileEditHost />
    <SyncPairingDialog />
    <SyncPlanDialog />
    <EnrichmentConsentDialog v-model:open="settingsStore.enrichmentConsentOpen" />
  </SidebarProvider>
</template>

<style scoped>
/* Under the header (3.5rem + the status bar); the header's height lives in AppHeader. */
.banner-stack {
  top: calc(var(--safe-top) + 4rem);
}
</style>
