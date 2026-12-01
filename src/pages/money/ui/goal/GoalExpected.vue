<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { ExpectedAroundCard, useExpectedAround } from '@/widgets/expected-around'
import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'
import { ProgressBar } from '@/shared/ui/progress-bar'

/**
 * What a goal's accounts are waiting for (board «Goal — expects transit», v34-q8): a band of its own «после
 * поступления» — the percent stays on what is already saved — and the items under «Ожидается · ещё не собрано».
 */
const props = defineProps<{ storeIds: readonly string[]; saved: number; target: number; currency: string }>()
const { t } = useI18n()
const { around } = useExpectedAround(() => props.storeIds)
const incoming = computed(() =>
  around.value
    .filter(({ view, side }) => side === 'in' && view.asset.symbol.toUpperCase() === props.currency.toUpperCase())
    .reduce((sum, { view }) => sum + Number(view.amount), 0),
)
const after = computed(() => (props.target > 0 ? ((props.saved + incoming.value) / props.target) * 100 : 0))
</script>

<template>
  <template v-if="around.length">
    <Card v-if="incoming > 0" class="min-w-0" data-goal-after-arrival>
      <div class="grid gap-2">
        <i18n-t keypath="expected.goal.after" tag="p" class="text-sm text-muted-foreground">
          <template #sum><Money :amount="props.saved + incoming" :currency="props.currency" :decimals="0" /></template>
        </i18n-t>
        <ProgressBar :value="after" :label="t('expected.goal.title')" />
      </div>
    </Card>
    <ExpectedAroundCard :store-ids="props.storeIds" :title="t('expected.goal.title')" />
  </template>
</template>
