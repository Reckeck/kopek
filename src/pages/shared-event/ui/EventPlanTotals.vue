<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import type { SharedEventData } from '../model/use-shared-event'

/** «План / Факт / Вне плана» (boards 850637, 1011880: rows 45 with a rule under each, label 14 muted, value 14 medium). */
const props = defineProps<{ data: SharedEventData }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="px-4 pt-1 pb-3" data-event-plan-totals>
    <dl class="divide-y divide-border border-b border-border text-sm">
      <div class="flex min-h-11 items-center justify-between gap-3">
        <dt class="text-muted-foreground">{{ t('eventScreen.plan') }}</dt>
        <dd class="font-medium"><Money :amount="props.data.view.value?.totals.planned ?? 0" :currency="props.data.currency.value" :decimals="0" /></dd>
      </div>
      <div class="flex min-h-11 items-center justify-between gap-3">
        <dt class="text-muted-foreground">{{ t('eventScreen.fact') }}</dt>
        <dd class="font-medium"><Money :amount="props.data.spent.value" :currency="props.data.currency.value" :decimals="0" /></dd>
      </div>
      <div class="flex min-h-11 items-center justify-between gap-3">
        <dt class="shrink-0 text-muted-foreground">{{ t('eventScreen.offPlan') }}</dt>
        <dd class="min-w-0 truncate font-medium">
          <template v-if="props.data.offPlan.value.titles.length">
            {{ props.data.offPlan.value.titles.join(', ') }}
            <Money :amount="props.data.offPlan.value.amount" :currency="props.data.currency.value" :decimals="0" />
          </template>
          <template v-else>—</template>
        </dd>
      </div>
    </dl>
  </Card>
</template>
