<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Blocks, ChevronRight, Eye, FileText, Info, Percent, RefreshCw, Shield, SlidersHorizontal, Smartphone } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { useTaxSummary } from '@/features/tax-settings-edit'
import { useAreas } from '@/shared/lib/areas'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import { SETTINGS_SECTIONS, type SettingsListSection, sectionShown } from '../lib/sections'
import { useSettingsSummary } from '../model/use-settings-summary'

/**
 * The desktop list of «Настройки» (board 396344): a row per section — its icon in a circle, the name and what is in
 * it (or its state) — the open one filled. Each row is a link to `?section=`.
 */
const props = defineProps<{ active: SettingsListSection }>()
const { t } = useI18n()
const summary = useSettingsSummary()
const crypto = useCryptoModule()
const taxes = useTaxSummary()
const areas = useAreas()
/** «Налоги» and «Документы» leave the list while the «Бизнес» module is off (D7). */
const sections = computed(() => SETTINGS_SECTIONS.filter((id) => sectionShown(id, areas.on.value)))

const ICONS = {
  appearance: Eye,
  accounting: SlidersHorizontal,
  modules: Blocks,
  taxes: Percent,
  documents: FileText,
  vault: Shield,
  sync: RefreshCw,
  device: Smartphone,
  about: Info,
}
const hints = computed<Record<SettingsListSection, string>>(() => ({
  appearance: t('settingsScreen.section.appearanceHint'),
  accounting: t('settingsScreen.section.accountingHint'),
  modules: t(crypto.reachable.value ? (crypto.on.value ? 'cryptoModule.navOn' : 'cryptoModule.navOff') : 'cryptoModule.navLocked'),
  taxes: taxes.label.value,
  documents: t('documentSettings.hint'),
  vault: t('settingsScreen.section.vaultHint'),
  sync: summary.devices.value,
  device: t('settingsScreen.section.deviceHint'),
  about: summary.version.value,
}))
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="settings-sections">
    <nav class="flex flex-col divide-y divide-border" :aria-label="t('settingsShell.title')">
      <Button
        v-for="id in sections"
        :key="id"
        as-child
        variant="ghost"
        size="block"
        :class="cn('min-h-16 gap-3 rounded-none px-4 py-2.5', props.active === id && 'bg-accent')"
      >
        <RouterLink :to="{ name: 'settings', query: { section: id } }" :aria-current="props.active === id ? 'page' : undefined" data-settings-section>
          <IconBadge :icon="ICONS[id]" size="md" :class="props.active === id && 'bg-transparent'" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-base font-medium">{{ t(`settingsScreen.section.${id}`) }}</span>
            <span class="truncate text-sm text-muted-foreground">{{ hints[id] }}</span>
          </span>
          <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
        </RouterLink>
      </Button>
    </nav>
  </Card>
</template>
