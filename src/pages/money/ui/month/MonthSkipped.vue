<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { drillTo } from '@/shared/lib/drill'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

/** Operations without a rate are not counted in the month's figures — said so, with a link to them. */
const props = defineProps<{ flow: MonthFlow }>()
const { t } = useI18n()
</script>

<template>
  <p v-if="props.flow.skipped_no_rate" class="text-xs text-muted-foreground" data-flow-skipped>
    {{ t('monthFlow.skipped', { count: props.flow.skipped_no_rate }, props.flow.skipped_no_rate) }}
    <RouterLink :to="drillTo({ from: props.flow.month, unpriced: true })" :class="TEXT_LINK_UNDERLINE">{{ t('monthFlow.skippedLink') }}</RouterLink>
  </p>
</template>
