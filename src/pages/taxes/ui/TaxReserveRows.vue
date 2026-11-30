<script setup lang="ts">
import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import TaxCardHead from './TaxCardHead.vue'

/** A card of label and sum rows on «Резерв на налоги» («Как накопилось», «На что»). */
defineProps<{ title: string; rows: { key: string; label: string; amount: string | number; danger?: boolean }[] }>()
</script>

<template>
  <Card flush class="overflow-hidden">
    <TaxCardHead :title="title" />
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="row in rows" :key="row.key" class="flex items-center justify-between gap-3 py-3 text-sm" :data-tax-reserve-row="row.key">
        <span class="text-muted-foreground">{{ row.label }}</span>
        <Money :amount="row.amount" currency="rub" :decimals="0" class="font-medium" :class="row.danger && 'text-destructive'" />
      </div>
    </div>
  </Card>
</template>
