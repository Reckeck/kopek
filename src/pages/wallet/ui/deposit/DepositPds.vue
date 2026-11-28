<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDate } from '@/shared/lib/format'

/** Q69: the ПДС year in «Проценты» — what was put in, what the state adds, what is left to the full 36 000 ₽, the deduction. */
const props = defineProps<{ pds: PdsReport; currency: string }>()
const { t } = useI18n()
const ROW = 'flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0'
</script>

<template>
  <div class="grid pt-2" data-deposit-pds>
    <h4 class="pt-1 text-sm font-medium">{{ t('deposit.pds.title') }}</h4>
    <div :class="ROW">
      <span class="text-muted-foreground">{{ t('deposit.pds.contributions') }}</span>
      <Money :amount="props.pds.contributions" :currency="props.currency" class="font-medium" />
    </div>
    <div :class="ROW">
      <span class="text-muted-foreground">{{ t('deposit.pds.cofinancing', { ratio: props.pds.ratio }) }}</span>
      <Money :amount="props.pds.cofinancing" :currency="props.currency" class="font-medium" />
    </div>
    <div :class="ROW">
      <span class="text-muted-foreground">{{ t('deposit.pds.toFull') }}</span>
      <Money :amount="props.pds.to_full_cofinancing" :currency="props.currency" class="font-medium" />
    </div>
    <div :class="ROW">
      <span class="text-muted-foreground">{{ t('deposit.pds.deduction') }}</span>
      <Money :amount="props.pds.deduction" :currency="props.currency" class="font-medium" />
    </div>
    <p class="py-2 text-xs text-muted-foreground">
      {{ t('deposit.pds.due', { date: formatDate(props.pds.cofinancing_due), end: formatDate(props.pds.ends_at) }) }}
    </p>
  </div>
</template>
