<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Download, FileText, Percent } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { useTaxBoard, useTaxSettings } from '@/features/tax-settings-edit'
import { Money } from '@/entities/currency'
import { useModule } from '@/shared/lib/modules'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * «Налоги и отчётность» in the Budget (board «Report — taxes entry», v35-q11), only for an entrepreneur: the year's
 * estimate and what is left lead to «Налоги»; «Документы» to the documents. «Настроить» opens the settings.
 */
const { t } = useI18n()
const settings = useTaxSettings()
const business = useModule('business')
const on = computed(() => {
  if (!business.on.value) return false
  const value = settings.data.value?.settings
  return Boolean(value?.enabled && value.regime !== 'none')
})
const board = useTaxBoard(on)
const usn = computed(() => board.data.value?.usn_income)
const regime = computed(() => settings.data.value?.settings.regime ?? 'none')
const ROW = 'flex items-center gap-3 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:hover:bg-muted/50'
</script>

<template>
  <Card v-if="on" flush class="overflow-hidden" data-taxes-entry>
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
      <h3 class="truncate text-base font-medium">{{ t('taxBoard.entry.title') }}</h3>
      <RouterLink :to="{ name: 'settings', query: { section: 'taxes' } }" class="inline-flex items-center gap-0.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        {{ t('taxBoard.entry.setup') }}<ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <div class="divide-y divide-border">
      <RouterLink :to="{ name: 'money-taxes' }" :class="ROW" data-taxes-entry-board>
        <IconBadge :icon="Percent" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="text-base font-medium">{{ t('taxBoard.entry.row', { year: board.data.value?.year ?? new Date().getFullYear() }) }}</span>
          <span class="text-sm text-muted-foreground">
            {{ t(`taxSettings.regime.${regime}`) }}<template v-if="usn"> · <Money :amount="usn.total" currency="rub" :decimals="0" /></template>
          </span>
        </span>
        <span v-if="board.data.value" class="shrink-0 text-xs text-muted-foreground tabular-nums">
          {{ t('taxBoard.entry.left') }} <Money :amount="board.data.value.reserve.need" currency="rub" :decimals="0" />
        </span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </RouterLink>
      <RouterLink :to="{ name: 'money-tax-export' }" :class="ROW" data-taxes-entry-export>
        <IconBadge :icon="Download" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="text-base font-medium">{{ t('taxBoard.entry.export') }}</span>
          <span class="text-sm text-muted-foreground">{{ t('taxBoard.entry.exportHint') }}</span>
        </span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </RouterLink>
      <RouterLink :to="{ name: 'documents' }" :class="ROW" data-taxes-entry-documents>
        <IconBadge :icon="FileText" />
        <span class="min-w-0 flex-1 text-base font-medium">{{ t('taxBoard.documents') }}</span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </RouterLink>
    </div>
  </Card>
</template>
