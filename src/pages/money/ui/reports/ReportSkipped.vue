<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { drillTo } from '@/shared/lib/drill'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

/** «3 операции без курса не учтены» under a report, like on «Месяц»: they count as zero; the link lists them. */
const props = defineProps<{ count: number; from: string; to: string }>()
const { t } = useI18n()
</script>

<template>
  <p v-if="props.count > 0" class="text-xs text-muted-foreground" data-report-skipped>
    {{ t('monthFlow.skipped', { count: props.count }, props.count) }}
    <RouterLink :to="drillTo({ from: props.from, to: props.to, unpriced: true })" :class="TEXT_LINK_UNDERLINE">{{ t('monthFlow.skippedLink') }}</RouterLink>
  </p>
</template>
