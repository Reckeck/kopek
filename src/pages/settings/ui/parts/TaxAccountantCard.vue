<script setup lang="ts">
import { Download, Tag, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { IconBadge } from '@/shared/ui/icon-badge'

import SettingsCard from './SettingsCard.vue'

/** «Что будет в приложении» (board «Taxes setup — accountant only»): what ОСНО / ООО gets, and no tax estimate. */
const { t } = useI18n()
const rows = [
  { icon: Tag, title: 'taxSettings.accountant.marks', hint: 'taxSettings.accountant.marksHint' },
  { icon: Download, title: 'taxSettings.accountant.export', hint: 'taxSettings.accountant.exportHint' },
  { icon: X, title: 'taxSettings.accountant.board', hint: 'taxSettings.none' },
]
</script>

<template>
  <SettingsCard :title="t('taxSettings.accountant.title')" data-settings-tax-accountant>
    <div v-for="row in rows" :key="row.title" class="flex items-center gap-3 py-3">
      <IconBadge :icon="row.icon" />
      <span class="grid min-w-0 gap-0.5">
        <span class="text-base font-medium">{{ t(row.title) }}</span>
        <span class="text-sm text-muted-foreground">{{ t(row.hint) }}</span>
      </span>
    </div>
  </SettingsCard>
</template>
