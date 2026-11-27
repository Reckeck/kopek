<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDateRange } from '@/shared/lib/date-range'
import { activeLocale } from '@/shared/lib/locale'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'

import type { SharedEventData } from '../model/use-shared-event'
import PaidBars from './PaidBars.vue'
import TransferFlow from './TransferFlow.vue'

/**
 * «Итог» of an event (phone 858899, desktop 1014216): the equal share per person, who paid how much against it, who pays
 * whom, and «Рассчитаться». The desktop puts the bars on the left and the payments with the button on the right.
 */
const props = defineProps<{ data: SharedEventData }>()
const emit = defineEmits<{ settle: [] }>()
const { t } = useI18n()
const isPhone = useIsPhone()

const event = computed(() => props.data.event.value)
const dates = computed(() => formatDateRange({ start: event.value?.starts_on ?? null, end: event.value?.ends_on ?? null }, activeLocale.value))
</script>

<template>
  <div :class="isPhone ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-2 items-start gap-6'" data-event-summary>
    <div class="grid min-w-0 gap-4 md:gap-6">
      <section class="grid min-w-0 gap-0.5 rounded-xl border border-border bg-card p-5" data-event-summary-hero>
        <p class="truncate text-sm text-muted-foreground">
          {{ event?.title }} · <Money :amount="props.data.spent.value" :currency="props.data.currency.value" :decimals="0" />
        </p>
        <p class="figure truncate">
          <Money :amount="props.data.perPerson.value" :currency="props.data.currency.value" :decimals="0" /> {{ t('eventScreen.summary.perPerson') }}
        </p>
        <p class="truncate text-sm text-muted-foreground">
          {{ t('peopleScreen.peopleCount', { count: props.data.people.value }, props.data.people.value) }} ·
          {{ t('eventScreen.summary.purchases', { count: props.data.purchaseCount.value }, props.data.purchaseCount.value) }}
          <template v-if="dates"> · {{ dates }}</template>
        </p>
      </section>
      <PaidBars :data="props.data" />
    </div>
    <div class="grid min-w-0 gap-4 md:gap-6">
      <TransferFlow :data="props.data" />
      <Button class="h-11 text-base" data-event-summary-settle @click="emit('settle')"><Check class="size-5" />{{ t('eventScreen.settleAction') }}</Button>
    </div>
  </div>
</template>
