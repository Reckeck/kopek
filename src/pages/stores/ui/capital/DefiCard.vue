<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { PositionResultRow } from '@/widgets/position-result'
import { Card } from '@/shared/ui/card'

import CardHead from './CardHead.vue'
import CardLink from './CardLink.vue'

/** «DeFi: вложено → сейчас · Все ›» of the desktop «Капитал» (board 441799): the three biggest open positions. */
const props = defineProps<{ positions: CryptoPositionView[] }>()
const { t } = useI18n()

const shown = computed(() =>
  props.positions
    .filter((position) => position.status === 'open')
    .sort((left, right) => Number(right.value_usd ?? 0) - Number(left.value_usd ?? 0))
    .slice(0, 3),
)
</script>

<template>
  <Card v-if="shown.length" flush class="overflow-hidden" data-capital-defi>
    <CardHead :title="t('capitalScreen.defi.title')">
      <template #action><CardLink :to="{ name: 'crypto-positions' }">{{ t('capitalScreen.defi.all') }}</CardLink></template>
    </CardHead>
    <div class="divide-y divide-border">
      <PositionResultRow v-for="position in shown" :key="position.id" :position="position" class="px-4" />
    </div>
  </Card>
</template>
