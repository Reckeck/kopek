<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Button } from '@/shared/ui/button'

/** «Операции за период ›»: the Operations list over the picked span, narrowed to what the chart is about. */
const props = defineProps<{ to: RouteLocationRaw }>()
const { t } = useI18n()
</script>

<template>
  <Button as-child variant="ghost" size="sm" class="-ml-2 justify-self-start gap-0.5 text-sm text-muted-foreground">
    <RouterLink :to="props.to" data-chart-span-link>{{ t('chartSpan.operations') }}<ChevronRight /></RouterLink>
  </Button>
</template>
