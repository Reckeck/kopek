<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Download, TriangleAlert } from 'lucide-vue-next'

import { useTaxExports } from '@/features/tax-export'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import TaxCardHead from '../TaxCardHead.vue'

/** «История» (boards «Export history», «changed»): each saved export, and whether its data changed since. */
const { t } = useI18n()
const history = useTaxExports()
</script>

<template>
  <Card v-if="history.data.value?.length" flush class="overflow-hidden" data-tax-export-history>
    <TaxCardHead :title="t('taxExport.history')" />
    <div class="divide-y divide-border">
      <div v-for="item in history.data.value" :key="item.export.id" class="flex items-center gap-3 px-4 py-3" :data-tax-export-record="item.changed ? 'changed' : 'current'">
        <IconBadge :icon="item.changed ? TriangleAlert : Download" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="text-base font-medium">{{ t(`taxExport.kind.${item.export.kind}`) }} · {{ item.export.year }}</span>
          <span class="text-sm text-muted-foreground">
            {{ formatDayMonth(item.export.created_at.slice(0, 10)) }} · {{ t('taxExport.rows', { count: item.export.rows }) }} ·
            {{ t(item.changed ? 'taxExport.changed' : 'taxExport.current') }}
          </span>
        </span>
      </div>
    </div>
  </Card>
</template>
