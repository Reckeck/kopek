<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, useRoute } from 'vue-router'

import { Money } from '@/entities/currency'
import { entityLocation } from '@/shared/lib/entity-link'
import { formatPct } from '@/shared/lib/format'
import { unitPriceDecimals } from '@/shared/lib/unit-price'
import { Card } from '@/shared/ui/card'
import { Delta } from '@/shared/ui/delta'
import { interactiveVariants } from '@/shared/ui/interactive'
import { ListRow } from '@/shared/ui/list-row'

import { movers, ownMonths } from '../../lib/personal-inflation'
import { monthShort } from '../../lib/reports-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/** What rose and what fell most in «Моя инфляция»: the first and the last price of one unit; a row opens the product. */
const props = defineProps<{ figure: PersonalInflationFigure; currency: string }>()
const { t } = useI18n()
const route = useRoute()
const lists = computed(() => {
  const { risen, fallen } = movers(props.figure.products)
  return [
    { key: 'risen', rows: risen },
    { key: 'fallen', rows: fallen },
  ].filter((list) => list.rows.length > 0)
})
const monthsOf = (row: PersonalInflationProduct) => {
  const own = ownMonths(row, props.figure)
  return own ? ` · ${monthShort(own.from)} — ${monthShort(own.to)}` : ''
}
</script>

<template>
  <Card v-for="list in lists" :key="list.key" flush class="overflow-hidden" :data-personal-movers="list.key">
    <BudgetCardHeader :title="t(`personalInflation.${list.key}`)" />
    <div class="divide-y divide-border">
      <RouterLink
        v-for="row in list.rows"
        :key="row.product_id"
        :to="entityLocation({ kind: 'product', id: row.product_id }, route.query)"
        class="flex items-center gap-2 px-4"
        :class="interactiveVariants({ kind: 'row' })"
        data-personal-mover
      >
        <ListRow class="min-w-0 flex-1" :title="row.name" wrap-subtitle>
          <template #subtitle>
            <Money :amount="row.first_price" :currency="props.currency" :decimals="unitPriceDecimals(row.first_price)" /> →
            <Money :amount="row.last_price" :currency="props.currency" :decimals="unitPriceDecimals(row.last_price)" />{{
              row.unit ? ` / ${row.unit}` : ''
            }}{{ monthsOf(row) }}
          </template>
          <template #value><Delta :value="row.change_pct" :text="formatPct(Math.abs(Number(row.change_pct)), { decimals: 1 })" inverse /></template>
        </ListRow>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </RouterLink>
    </div>
  </Card>
</template>
