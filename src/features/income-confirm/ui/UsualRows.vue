<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useDistributionNames } from '@/entities/transaction'

/** «Как обычно: 20 000 ₽ на вклад, 6 000 ₽ в «Отпуск», 91 000 ₽ остаётся на карте» (board Home — salary day). */
const props = defineProps<{ preview: DistributionPreview | undefined; currency: string }>()
const { t } = useI18n()
const names = useDistributionNames()
const parts = computed(() =>
  (props.preview?.rows ?? []).map((resolved) => ({
    amount: resolved.amount,
    title: lower(names.title({ kind: 'remainder', target: resolved.row.target, amount: resolved.amount, status: 'done' })),
  })),
)
/** The rest shows once: as the rule's own remainder row, else from the preview's `remainder`. */
const rest = computed(() =>
  props.preview && Number(props.preview.remainder) > 0 && !props.preview.rows.some((resolved) => resolved.row.target === 'none')
    ? props.preview.remainder
    : null,
)
function lower(text: string): string {
  return text.charAt(0).toLocaleLowerCase() + text.slice(1)
}
</script>

<template>
  <p v-if="parts.length" class="text-sm text-muted-foreground" data-income-usual>
    {{ t('incomeConfirm.usual') }}
    <template v-for="(part, index) in parts" :key="index">
      <Money :amount="part.amount" :currency="props.currency" :decimals="0" /> {{ part.title }}{{ index < parts.length - 1 ? ', ' : '' }}
    </template>
    <template v-if="rest">, <Money :amount="rest" :currency="props.currency" :decimals="0" /> {{ t('incomeConfirm.stays') }}</template>
  </p>
</template>
