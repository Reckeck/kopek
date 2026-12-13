<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Store } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonthShort, pluralForm } from '@/shared/lib/format'
import { ListRow } from '@/shared/ui/list-row'

/** «Где покупали» of a product (purchase-items W2.5): the places, the most visited first, with the last price there. */
const props = defineProps<{ places: ProductPlace[] }>()
const { t, locale } = useI18n()
</script>

<template>
  <section v-if="props.places.length" class="grid gap-1" data-product-places>
    <h3 class="text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ t('product.places') }}</h3>
    <div class="divide-y divide-border">
      <ListRow
        v-for="place in props.places"
        :key="place.label"
        :icon="Store"
        :title="place.label"
        :subtitle="`${t(`budgetCategory.times.${pluralForm(place.count, locale)}`, { count: place.count })} · ${formatDayMonthShort(place.last_date)}`"
        data-product-place
      >
        <template #value><Money :amount="place.last_price" :currency="place.last_currency.toUpperCase()" /></template>
      </ListRow>
    </div>
  </section>
</template>
