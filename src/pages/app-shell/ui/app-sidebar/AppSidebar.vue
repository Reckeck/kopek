<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Lock, Plus, Settings } from 'lucide-vue-next'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from '@/shared/ui/sidebar'
import { useAreas } from '@/shared/lib/areas'
import { hotkeyLabel } from '@/shared/lib/hotkeys'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { useVaultStore } from '@/shared/store/vault'

import { NAV_SECTIONS, type NavSection, sectionOfRoute } from '../../lib/nav-sections'

/**
 * Shell · 7 (board 459404): the brand block, «New operation», the five sections, then settings and
 * lock. Ctrl B and the rail fold it (the board has no fold row). Folded to icons, every row keeps a tooltip. The wallet, pinned and events
 * groups are gone (spec D9): wallets live in Капитал, events in Люди, pinned items in the palette.
 */
const emit = defineEmits<{ lock: []; openSettings: [] }>()

const { t } = useI18n()
const route = useRoute()
const vault = useVaultStore()

/** The open vault: «Личное хранилище» (the sandbox says so); the file's path is in the tooltip. */
const vaultPath = computed(() => vault.status?.path ?? '')
const vaultLabel = computed(() => (vault.sandbox ? t('sandbox.sidebar') : t('sidebar.vault')))

const { setOpenMobile, setOpen, narrow, toggleSidebar, open: unfolded } = useSidebar()
/** The brand's name for what a click does: fold an open panel, unfold a folded one. */
const brandAction = computed(() => t(unfolded.value ? 'sidebar.collapse' : 'sidebar.expand'))
/** A picked section closes the phone's sheet, and the sidebar lying over a narrow window. */
watch(
  () => route.fullPath,
  () => {
    setOpenMobile(false)
    if (narrow.value) setOpen(false)
  },
)

const activeSection = computed(() => sectionOfRoute(String(route.name ?? ''))?.id)
/** The month travels between the pages of «Бюджет» (the month, the payments calendar and the reports read it). */
const pageQuery = computed(() =>
  activeSection.value === 'budget' && typeof route.query.month === 'string' ? { month: route.query.month } : {},
)
/** The five sections; one that belongs to a hidden area waits for it (and for the settings: no jump). */
const areas = useAreas()
const NAV_ROWS = computed(() => NAV_SECTIONS.filter((row) => areas.shown(row.root)))

/** The open sidebar marks the section's open page under its row instead of the row; a screen under a page marks the row. */
const marksPage = (section: NavSection) => unfolded.value && !!section.pages?.some((page) => page.name === route.name)
/** Section ids whose tour anchor stays on the item. */
const TOUR_TARGETS: Partial<Record<string, string>> = { people: 'open-contacts' }
/** A navigation row of board 459404 (Navigation item, 1108285). */
const NAV_ITEM = 'h-10 gap-3 rounded-sm px-3 font-medium [&>svg]:size-5'
/** A page under a section's row: the same height as a row, quieter until it is the open one. */
const NAV_PAGE = 'h-9 rounded-sm px-3 text-muted-foreground data-[active=true]:font-medium data-[active=true]:text-foreground'
// check-ui-ignore interactive-states: the quick-add call to action sits on the shadcn sidebar button, whose own hover is sidebar-accent; this swaps it for a primary tint
</script>

<template>
  <!-- Floating: a rounded card 4 px clear of the window, like the sandbox bar (the owner's wish, 27.11). -->
  <Sidebar collapsible="icon" variant="floating">
    <!-- Board 459404, Sidebar 1108267: padding 20/12/16/12, gap 4; items 40 high, radius 8, icon 20, 14 Medium. -->
    <SidebarHeader class="px-3 pt-5 pb-4">
      <SidebarMenu>
        <SidebarMenuItem>
          <!-- Brand 961272: 36 high (the names), padding 0/8, gap 10; 16 below it to the button. -->
          <!-- The brand folds and unfolds the panel (like Ctrl+B); «Главная» is the home link (owner, 27.11). -->
          <SidebarMenuButton
            class="h-9 gap-2.5 px-2 py-0 group-data-[collapsible=icon]:p-1.5!"
            :tooltip="`${brandAction} · ${hotkeyLabel('sidebar')}`"
            :aria-label="brandAction"
            data-sidebar-brand
            @click="toggleSidebar()"
          >
              <!-- Brand 1108268: a 28 px dark square with «₽», the name 14 Medium over «Личное хранилище» 12. -->
              <span class="flex size-7 shrink-0 items-center justify-center rounded-sm bg-foreground text-sm font-medium text-background" aria-hidden="true">₽</span>
              <div class="grid flex-1 text-left">
                <span class="truncate text-sm leading-5 font-medium">{{ t('app.title') }}</span>
                <span class="truncate text-xs leading-4 text-muted-foreground" :title="vaultPath">{{ vaultLabel }}</span>
              </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>

    <SidebarContent class="gap-0">
      <SidebarGroup class="px-3 pt-1 pb-0">
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                class="mb-4 h-11 justify-center gap-2 rounded-md px-4.5 font-medium bg-primary text-primary-foreground
                  hover:bg-primary/90 hover:text-primary-foreground [&>svg]:size-5"
                :tooltip="`${t('quickAdd.title')} · ${hotkeyLabel('quickAdd')}`"
                data-tour="quick-add"
                @click="openQuickAdd()"
              >
                <Plus />
                <!-- Folded: the label goes, or with the gap it pulls the centred «+» to the left. -->
                <span class="group-data-[collapsible=icon]:hidden">{{ t('quickAdd.title') }}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem v-for="section in NAV_ROWS" :key="section.id">
              <SidebarMenuButton
                as-child
                :class="NAV_ITEM"
                :is-active="activeSection === section.id && !marksPage(section)"
                :tooltip="t(section.key)"
                :data-tour="TOUR_TARGETS[section.id]"
              >
                <RouterLink :to="{ name: section.root }" :aria-current="activeSection === section.id ? 'page' : undefined">
                  <component :is="section.icon" />
                  <span>{{ t(section.key) }}</span>
                </RouterLink>
              </SidebarMenuButton>
              <!-- The section's pages (budget rework W2): always open, so every page is one click away from anywhere
                   and nothing moves when the section changes; folded to icons, the page's own tab row takes over. -->
              <SidebarMenuSub
                v-if="section.pages"
                class="mx-0 ml-5 gap-0.5 px-2 py-1"
                data-section-pages
                :data-tour="unfolded ? 'budget-tabs' : undefined"
              >
                <SidebarMenuSubItem v-for="page in section.pages" :key="page.name">
                  <SidebarMenuSubButton as-child :class="NAV_PAGE" :is-active="route.name === page.name">
                    <RouterLink
                      :to="{ name: page.name, query: pageQuery }"
                      :aria-current="route.name === page.name ? 'page' : undefined"
                      :data-section-page="page.name"
                    >
                      <span>{{ t(page.key) }}</span>
                    </RouterLink>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              </SidebarMenuSub>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>

    <SidebarFooter class="px-3 pb-4">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton :class="NAV_ITEM" :tooltip="t('settingsShell.title')" data-tour="open-settings" @click="emit('openSettings')">
            <Settings />
            <span>{{ t('settingsShell.title') }}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <!-- A vault without a password has nothing to lock with (Full-New-Encrypt 3). -->
        <SidebarMenuItem v-if="vault.encrypted">
          <SidebarMenuButton :class="NAV_ITEM" :tooltip="t('auth.lock')" @click="emit('lock')">
            <Lock />
            <span>{{ t('auth.lock') }}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>

    <SidebarRail />
  </Sidebar>
</template>
