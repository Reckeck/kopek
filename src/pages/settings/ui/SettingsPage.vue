<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { useIsPhone } from '@/shared/lib/phone'

import { sectionOf } from '../lib/sections'
import SettingsNav from './SettingsNav.vue'
import AboutPanel from './panels/AboutPanel.vue'
import AccountingPanel from './panels/AccountingPanel.vue'
import AppearancePanel from './panels/AppearancePanel.vue'
import DevicePanel from './panels/DevicePanel.vue'
import ModulesPanel from './panels/ModulesPanel.vue'
import StorageCard from './panels/StorageCard.vue'
import SyncPanel from './panels/SyncPanel.vue'
import TaxesPanel from './panels/TaxesPanel.vue'
import VaultPanel from './panels/VaultPanel.vue'

/**
 * «Настройки» (boards 394733 phone, 396344 and 1071721…1072890 desktop). A phone shows the groups as cards — «Вид»,
 * «Учёт», «Хранилище», «О приложении» — whose rows lead on; a desktop keeps the list of sections on the left and the
 * open one (`?section=`) on the right.
 */
const route = useRoute()
const phone = useIsPhone()
const section = computed(() => sectionOf(route.query.section))
const PANELS = {
  appearance: AppearancePanel,
  accounting: AccountingPanel,
  modules: ModulesPanel,
  taxes: TaxesPanel,
  vault: VaultPanel,
  sync: SyncPanel,
  device: DevicePanel,
  about: AboutPanel,
}
</script>

<template>
  <div v-if="phone" class="grid gap-4" data-settings-page>
    <AppearancePanel />
    <AccountingPanel />
    <ModulesPanel />
    <StorageCard />
    <AboutPanel />
  </div>
  <div v-else class="grid items-start gap-6 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]" data-settings-page>
    <SettingsNav :active="section" />
    <component :is="PANELS[section]" :key="section" />
  </div>
</template>
