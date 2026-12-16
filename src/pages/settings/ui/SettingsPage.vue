<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { useAreas } from '@/shared/lib/areas'
import { useScreenTitle } from '@/shared/lib/page-title'
import { useIsPhone } from '@/shared/lib/phone'

import { listSectionOf, namesSection, SECTION_TITLE, sectionOf } from '../lib/sections'
import AgentsPage from './AgentsPage.vue'
import BankPushPage from './BankPushPage.vue'
import BackupsPage from './BackupsPage.vue'
import NotificationsPage from './NotificationsPage.vue'
import SecurityPage from './SecurityPage.vue'
import SettingsNav from './SettingsNav.vue'
import SourcesPage from './SourcesPage.vue'
import SyncHistoryPage from './SyncHistoryPage.vue'
import AboutPanel from './panels/AboutPanel.vue'
import AccountingPanel from './panels/AccountingPanel.vue'
import AppearancePanel from './panels/AppearancePanel.vue'
import DevicePanel from './panels/DevicePanel.vue'
import DocumentsPanel from './panels/DocumentsPanel.vue'
import ModulesPanel from './panels/ModulesPanel.vue'
import StorageCard from './panels/StorageCard.vue'
import SyncPanel from './panels/SyncPanel.vue'
import TaxesPanel from './panels/TaxesPanel.vue'
import VaultPanel from './panels/VaultPanel.vue'

/**
 * «Настройки» (boards 394733 phone, 396344 and 1071721…1072890 desktop). A phone shows the groups as cards — «Вид»,
 * «Учёт», «Хранилище», «О приложении» — whose rows open one section alone (`?section=`); a desktop keeps the list of
 * sections on the left and the open one on the right. The screens the rows open (protection, backups, sync history,
 * notifications, sources) are sections too since Q33, with their list row lit.
 */
const { t } = useI18n()
const route = useRoute()
const phone = useIsPhone()
const areas = useAreas()
const section = computed(() => sectionOf(route.query.section, areas.on.value))
/** A phone opens a section alone only when the address names one; otherwise the cards. */
const alone = computed(() => phone.value && namesSection(route.query.section, areas.on.value))
useScreenTitle(() => (alone.value ? t(SECTION_TITLE[section.value]) : null))
const PANELS = {
  appearance: AppearancePanel,
  accounting: AccountingPanel,
  modules: ModulesPanel,
  taxes: TaxesPanel,
  documents: DocumentsPanel,
  vault: VaultPanel,
  sync: SyncPanel,
  device: DevicePanel,
  about: AboutPanel,
  security: SecurityPage,
  agents: AgentsPage,
  backups: BackupsPage,
  'sync-history': SyncHistoryPage,
  notifications: NotificationsPage,
  sources: SourcesPage,
  'bank-push': BankPushPage,
}
</script>

<template>
  <div v-if="alone" data-settings-page>
    <component :is="PANELS[section]" :key="section" />
  </div>
  <div v-else-if="phone" class="grid gap-4" data-settings-page>
    <AppearancePanel />
    <AccountingPanel />
    <ModulesPanel />
    <StorageCard />
    <AboutPanel />
  </div>
  <div v-else class="grid items-start gap-6 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]" data-settings-page>
    <SettingsNav :active="listSectionOf(section)" />
    <component :is="PANELS[section]" :key="section" />
  </div>
</template>
