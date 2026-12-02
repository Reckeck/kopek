<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Coins } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { usePersonalTaxes } from '@/features/tax-export'
import { Badge } from '@/shared/ui/badge'
import { ListRow } from '@/shared/ui/list-row'

/**
 * The crypto tax of the calendar year the period lies in, as an estimate at the user's own rate (receipt-tax-cashback
 * M5, D15): a line of its own, never in the sum paid. Nothing shows without a rate or when the period spans two years.
 */
const props = defineProps<{ first: string; last: string }>()
const { t } = useI18n()
const year = computed(() => Number(props.first.slice(0, 4)))
const sameYear = computed(() => props.first.slice(0, 4) === props.last.slice(0, 4))
const view = usePersonalTaxes(year)
const crypto = computed(() => view.data.value?.crypto)
const shown = computed(() => sameYear.value && crypto.value?.tax !== undefined && crypto.value.rows.length > 0)
</script>

<template>
  <div v-if="shown && crypto" class="grid grid-cols-[minmax(0,1fr)]" data-taxes-crypto-estimate>
    <ListRow :title="t('taxesPaid.crypto.title', { year })" :subtitle="t('taxesPaid.crypto.note')" :icon="Coins">
      <template #value>
        <span class="flex items-center gap-2">
          <Badge variant="outline">{{ t('taxesPaid.crypto.badge') }}</Badge>
          <Money :amount="crypto.tax ?? 0" :currency="view.data.value?.currency" :convert="false" />
        </span>
      </template>
    </ListRow>
  </div>
</template>
