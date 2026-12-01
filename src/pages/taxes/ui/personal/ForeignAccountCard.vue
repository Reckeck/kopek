<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

/**
 * One foreign account on «Зарубежные счета» (board «Tax export — foreign accounts»): its balance at the year's end and
 * the movement — start, in, out, end — in the account's own currency, as the report form has it.
 */
const props = defineProps<{ row: ForeignAccountYear; year: number }>()
const { t } = useI18n()
const code = computed(() => props.row.asset.toLowerCase())
const rows = computed(() => [
  { key: 'start', amount: props.row.start },
  { key: 'incoming', amount: props.row.incoming, signed: true },
  { key: 'outgoing', amount: props.row.outgoing, signed: true },
  { key: 'end', amount: props.row.end },
])
</script>

<template>
  <Card flush class="overflow-hidden" :data-tax-foreign-account="row.store_id">
    <div class="grid gap-1 px-5 pt-5 pb-3">
      <p class="text-sm text-muted-foreground">{{ row.name }} · {{ row.asset }}</p>
      <p class="figure"><Money :amount="row.end" :currency="code" /></p>
      <p class="text-sm text-muted-foreground">
        {{ t('taxForeign.endOf', { year }) }}<template v-if="row.country"> · {{ row.country }}</template>
      </p>
    </div>
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="line in rows" :key="line.key" class="flex items-center justify-between gap-3 py-3 text-sm" :data-tax-foreign-row="line.key">
        <span class="text-muted-foreground">{{ t(`taxForeign.row.${line.key}`) }}</span>
        <Money :amount="line.amount" :currency="code" :signed="line.signed" class="font-medium" />
      </div>
    </div>
  </Card>
</template>
