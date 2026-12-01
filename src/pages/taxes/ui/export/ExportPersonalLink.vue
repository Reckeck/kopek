<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, User } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { useTaxSettings } from '@/features/tax-settings-edit'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

/** «Личное: 3-НДФЛ и зарубежные счета» under «Что выгрузить» (board «Tax export»): shown when a personal tax is kept. */
const { t } = useI18n()
const settings = useTaxSettings()
const shown = computed(() => {
  const personal = settings.data.value?.settings.personal
  return Boolean(personal && (personal.crypto || personal.foreign_accounts || personal.deposits || personal.deductions))
})
</script>

<template>
  <Card v-if="shown" flush class="overflow-hidden">
    <RouterLink
      :to="{ name: 'money-tax-personal' }"
      class="flex items-center gap-3 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:hover:bg-muted/50"
      data-tax-export-personal
    >
      <IconBadge :icon="User" />
      <span class="grid min-w-0 flex-1 gap-0.5">
        <span class="text-base font-medium">{{ t('taxPersonal.open') }}</span>
        <span class="text-sm text-muted-foreground">{{ t('taxPersonal.openHint') }}</span>
      </span>
      <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
    </RouterLink>
  </Card>
</template>
