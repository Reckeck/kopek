<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'

import type { PlanRow } from '../lib/event-rows'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Купить» (boards 850637, 1011880): the plan's items with a check for the bought ones — who bought, for how much and
 * the plan (`2 400 ₽ из 2 500`), or «план 900 ₽ · никто не взял». A check opens the purchase of the item (a new one for
 * an unbought item); «Позиция ›» adds an item to the plan. «купил Петя» needs the person's gender: the line starts with the name.
 */
const props = defineProps<{ data: SharedEventData }>()
const emit = defineEmits<{ buy: [itemId: string]; open: [itemId: string]; add: [] }>()
const { t } = useI18n()

const titleOf = (row: PlanRow) => (row.qty && row.qty !== 1 ? `${row.title}, ${row.qty} ${row.unit}` : row.title)
const pick = (row: PlanRow) => (row.bought ? emit('open', row.id) : emit('buy', row.id))
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="event-plan" data-event-plan>
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-1">
      <h3 class="text-base font-medium">{{ t('eventScreen.toBuy') }}</h3>
      <Button variant="ghost" size="sm" class="-mr-2 gap-0.5 px-2 text-sm font-normal text-muted-foreground" data-event-plan-add @click="emit('add')">
        {{ t('eventScreen.planItem') }}<ChevronRight class="size-4" />
      </Button>
    </div>
    <p v-if="!props.data.plan.value.length" class="px-4 pb-4 text-sm text-muted-foreground">{{ t('eventScreen.noPlan') }}</p>
    <div v-else class="mx-4 mb-3 divide-y divide-border border-b border-border">
      <div v-for="row in props.data.plan.value" :key="row.id" class="flex min-h-16 items-center gap-3 py-2" :data-event-plan-row="row.id">
        <div class="min-w-0 flex-1">
          <p class="truncate text-base font-medium">{{ titleOf(row) }}</p>
          <p class="truncate text-sm text-muted-foreground">
            <template v-if="row.bought">
              {{ row.buyers.map((buyer) => props.data.buyerName(buyer)).join(', ') }} ·
              <Money :amount="row.cost" :currency="props.data.currency.value" :decimals="0" />
              <span v-if="row.planned !== null" class="ml-1">
                {{ t('eventScreen.ofPlan') }} <Money :amount="row.planned" :currency="props.data.currency.value" :decimals="0"
              /></span>
            </template>
            <template v-else>
              {{ t('eventScreen.planned') }} <Money :amount="row.planned ?? 0" :currency="props.data.currency.value" :decimals="0" /> ·
              {{ t('eventScreen.nobodyTook') }}
            </template>
          </p>
        </div>
        <Checkbox :model-value="row.bought" :aria-label="titleOf(row)" @update:model-value="pick(row)" />
      </div>
    </div>
  </Card>
</template>
