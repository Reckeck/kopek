<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import { ME } from '../lib/event-rows'
import { type PaidBar, paidBars } from '../lib/event-summary'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Кто сколько заплатил» (boards 858899, 1014216): a bar per person on one scale — ink up to the equal share, green over
 * it («это вернут»), a tick at the equal share — with «5 005 ₽ из 2 060 ₽» on the right. «внёс / внесла» needs the
 * person's gender, so the line under the title names the leader without a verb when it is not me.
 */
const props = defineProps<{ data: SharedEventData }>()
const { t } = useI18n()

const people = computed(() => props.data.shares.value.map((row) => ({ id: row.id, paid: row.paid })))
const bars = computed(() => paidBars(people.value, props.data.perPerson.value))
const leader = computed(() => [...people.value].sort((first, second) => second.paid - first.paid)[0] ?? null)
const pct = (value: number) => `${value * 100}%`
/** Nobody's bar is empty: a stub marks «ничего не платил». */
const fill = (bar: PaidBar) => (bar.base + bar.over ? pct(bar.base + bar.over) : '0.25rem')
const ink = (bar: PaidBar) => (bar.base + bar.over ? pct(bar.base / (bar.base + bar.over)) : '100%')
</script>

<template>
  <Card flush class="grid gap-4 p-4" data-tour="event-paid" data-event-paid>
    <div>
      <h3 class="text-base font-medium">{{ t('eventScreen.summary.paid') }}</h3>
      <p v-if="leader && leader.paid > 0" class="text-xs text-muted-foreground">
        {{ leader.id === ME ? t('eventScreen.summary.youMost') : t('eventScreen.summary.most', { name: props.data.nameOf(leader.id) }) }}
      </p>
    </div>
    <div v-for="bar in bars" :key="bar.id" class="grid gap-2" :data-paid-bar="bar.id">
      <div class="flex items-baseline justify-between gap-3">
        <span class="truncate text-sm font-medium">{{ props.data.nameOf(bar.id) }}</span>
        <span class="shrink-0 text-sm font-medium tabular-nums">
          <Money :amount="bar.paid" :currency="props.data.currency.value" :decimals="0" />
          <span class="ml-1.5 text-xs font-normal text-muted-foreground">
            {{ t('eventScreen.ofPlan') }} <Money :amount="props.data.perPerson.value" :currency="props.data.currency.value" :decimals="0" />
          </span>
        </span>
      </div>
      <div class="relative h-2 rounded-full bg-muted" aria-hidden="true">
        <div class="absolute inset-y-0 left-0 flex overflow-hidden rounded-full" :style="{ width: fill(bar) }">
          <div class="h-full bg-foreground" :style="{ width: ink(bar) }" />
          <div class="h-full flex-1 bg-success" />
        </div>
        <div class="absolute -inset-y-0.5 w-0.5 rounded-full bg-muted-foreground" :style="{ left: pct(bar.mark) }" />
      </div>
      <p v-if="!bar.paid" class="text-xs text-muted-foreground">{{ t('eventScreen.summary.nothingPaid') }}</p>
    </div>
    <p class="text-xs text-muted-foreground">
      {{ t('eventScreen.summary.legendMark') }} <Money :amount="props.data.perPerson.value" :currency="props.data.currency.value" :decimals="0" />.
      {{ t('eventScreen.summary.legendOver') }}
    </p>
  </Card>
</template>
