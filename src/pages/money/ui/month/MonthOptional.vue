<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { GROUP_KEYS, categoryOf } from '../../lib/flow-view'
import { optionalName } from '../../lib/optional-name'
import { optionalScale } from '../../lib/optional-bar'
import type { OptionalBlock, OptionalRow } from '../../lib/month-blocks'
import type { BudgetPage } from '../../model/use-budget-page'
import MonthOptionalRow from './MonthOptionalRow.vue'

/**
 * M3, «Необязательные»: the head with the group's sum (a tap shows the whole group against the usual month), the
 * categories against their limit or usual-by-today with the biggest excess first, five and the rest in place («Все · N»
 * beside «Лимиты» in the head). A row opens its category in the page's panel (a sheet on a phone); its menu opens
 * «Лимиты» on that category.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow; block: OptionalBlock }>()
const { t } = useI18n()

const whole = GROUP_KEYS.flexible ?? 'flexible'
const expanded = ref(false)
/** A row picked from elsewhere (a to-do's «Почему») is shown even when it is among the rest. */
const showRest = computed(
  () => expanded.value || props.block.rest.some((row) => row.key === props.page.selected.value),
)
const rows = computed(() => (showRest.value ? [...props.block.top, ...props.block.rest] : props.block.top))
const nameOf = (row: OptionalRow) => optionalName(categoryOf(row.key), row.name, props.page.nameOf, t('money.categories.none'))
const scale = computed(() => optionalScale(props.block))
const limitOf = (row: OptionalRow) => props.page.sheets.show('limits', categoryOf(row.key) ?? '')
</script>

<template>
  <Card class="min-w-0 gap-2" data-month-optional data-tour="month-optional">
    <section class="grid min-w-0 gap-2" data-flow-group="flexible" data-open>
      <div class="flex min-w-0 flex-wrap items-center gap-2" :data-flow-row="whole" :class="props.page.selected.value === whole && 'rounded-md bg-accent'">
        <Button
          variant="row"
          class="h-auto min-h-12 min-w-max flex-1 justify-between gap-3 rounded-md px-1 py-2 text-left"
          :aria-pressed="props.page.selected.value === whole"
          data-flow-pick
          @click="props.page.pick(whole)"
        >
          <h2 class="truncate text-base font-semibold">{{ t('monthBudget.optional.title') }}</h2>
          <Money class="text-sm text-muted-foreground tabular-nums" :amount="props.block.actual" :currency="props.flow.currency" :decimals="0" data-flow-caption />
        </Button>
        <div class="ml-auto flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" data-bar="limits" data-tour="flow-limits" @click="props.page.sheets.show('limits')">
            {{ t('budgetTabs.action.limits') }}
          </Button>
          <Button v-if="props.block.rest.length" variant="ghost" size="sm" data-optional-more @click="expanded = !showRest">
            {{ showRest ? t('monthBudget.optional.less') : t('monthBudget.optional.all', { count: props.block.top.length + props.block.rest.length }) }}
          </Button>
        </div>
      </div>
      <ul class="divide-y divide-border overflow-hidden rounded-md border border-border" data-flow-rows>
        <MonthOptionalRow
          v-for="row in rows"
          :key="row.key"
          :row="row"
          :name="nameOf(row)"
          :scale="scale"
          :currency="props.flow.currency"
          :selected="props.page.selected.value === row.key"
          @pick="props.page.pick(row.key)"
          @limit="limitOf(row)"
        />
        <li v-if="!rows.length" class="px-3 py-3 text-sm text-muted-foreground" data-flow-none>{{ t('monthBudget.optional.none') }}</li>
      </ul>
    </section>
  </Card>
</template>
