<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Clock, TriangleAlert } from 'lucide-vue-next'

import { isPartItem, useDistributionPart } from '@/features/distribution-part'
import { useExpectedActions } from '@/features/expected-settle'
import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * One planned or in-transit item in «Нужно сделать» (boards «Home — did money arrive», «Home — transit overdue»; BQ7):
 * «Пришли деньги?» from the first day of the window, «Деньги не пришли к …» after it, answered in place — «Записать»
 * books it, «Сдвинуть» moves the window a week, «Пропустить» cancels it. Each answer can be undone from its toast.
 * A planned distribution part (BQ8) asks «Перевести …?» with «Перевёл / Позже / Не буду».
 */
const props = defineProps<{ item: ExpectedView; title: string }>()
const { t } = useI18n()
const { settle, shift, cancel } = useExpectedActions()
const part = useDistributionPart()
const isPart = computed(() => isPartItem(props.item))
const busy = computed(
  () =>
    settle.isPending.value ||
    shift.isPending.value ||
    cancel.isPending.value ||
    part.complete.isPending.value ||
    part.drop.isPending.value,
)
const heading = computed(() => {
  if (isPart.value) return t('distributionPart.ask', { name: props.title })
  return props.item.overdue
    ? t('expected.home.overdue', { date: formatDayMonth(props.item.latest) })
    : t('expected.home.arrived')
})
const LABELS = computed(() =>
  isPart.value
    ? ['distributionPart.done', 'distributionPart.notNow', 'distributionPart.never']
    : ['expected.home.record', 'expected.home.shift', 'expected.home.skip'],
)
const record = () => (isPart.value ? part.complete.mutate(props.item) : settle.mutate({ item: props.item }))
const skip = () => (isPart.value ? part.drop.mutate(props.item) : cancel.mutate(props.item))
</script>

<template>
  <div class="grid gap-3 px-4 py-3" data-home-todo data-home-expected data-tour="home-expected" :data-home-expected-overdue="props.item.overdue || undefined">
    <div class="flex items-start gap-3">
      <IconBadge :icon="props.item.overdue ? TriangleAlert : Clock" size="md" />
      <div class="grid min-w-0 flex-1 gap-0.5">
        <p class="text-base font-medium">{{ heading }}</p>
        <p class="text-sm text-muted-foreground">
          {{ props.title }} · <Money :amount="props.item.amount" :currency="props.item.asset.symbol" :decimals="0" />
        </p>
      </div>
    </div>
    <div class="grid grid-cols-3 gap-2">
      <Button size="sm" :disabled="busy" data-home-expected-settle @click="record">
        {{ t(LABELS[0]) }}
      </Button>
      <Button size="sm" variant="outline" :disabled="busy" data-home-expected-shift @click="shift.mutate(props.item)">
        {{ t(LABELS[1]) }}
      </Button>
      <Button size="sm" variant="outline" :disabled="busy" data-home-expected-skip @click="skip">
        {{ t(LABELS[2]) }}
      </Button>
    </div>
  </div>
</template>
