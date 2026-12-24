<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDateRange } from '@/shared/lib/date-range'
import { activeLocale } from '@/shared/lib/locale'
import { useIsPhone } from '@/shared/lib/phone'
import { localDay } from '@/shared/lib/datetime'
import { Skeleton } from '@/shared/ui/skeleton'
import { Interactive } from '@/shared/ui/interactive'

import { eventPhase } from '../lib/event-phase'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * The event's box (boards 850508, 852491: radius 24, padding 20, label 14, figure 28, line 14): «Шашлыки · идёт», what
 * was spent, how many people and my share; the desktop adds the dates. It opens «Итог» (board 858899, «Итог» of the way note).
 */
const props = defineProps<{ data: SharedEventData }>()
const { t } = useI18n()
const isPhone = useIsPhone()

const event = computed(() => props.data.event.value)
const share = computed(() => props.data.view.value?.mine?.share ?? null)
const phase = computed(() =>
  props.data.view.value && event.value ? eventPhase({ ...event.value, status: props.data.view.value.status }, localDay()) : null,
)
const dates = computed(() => formatDateRange({ start: event.value?.starts_on ?? null, end: event.value?.ends_on ?? null }, activeLocale.value))
</script>

<template>
  <Interactive as-child kind="card">
    <RouterLink
      :to="{ query: { view: 'summary' } }"
      class="grid min-w-0 gap-0.5 rounded-xl border border-border bg-card p-5"
      data-tour="event-hero"
      data-event-hero
    >
      <p class="truncate text-sm text-muted-foreground">
        {{ event?.title }}<template v-if="phase"> · {{ t(`eventScreen.status.${phase}`) }}</template>
      </p>
      <p class="figure truncate">
        <Skeleton v-if="!props.data.view.value" class="my-1 h-6.5 w-32" />
        <Money v-else :amount="props.data.spent.value" :currency="props.data.currency.value" :decimals="0" />
      </p>
      <p class="truncate text-sm text-muted-foreground">
        {{ t('peopleScreen.peopleCount', { count: props.data.people.value }, props.data.people.value) }}
        <template v-if="!isPhone && dates"> · {{ dates }}</template>
        <template v-if="share !== null">
          · {{ t('eventScreen.myShare') }} <Money :amount="share" :currency="props.data.currency.value" :decimals="0" />
        </template>
      </p>
    </RouterLink>
  </Interactive>
</template>
