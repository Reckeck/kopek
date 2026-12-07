<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Gift } from 'lucide-vue-next'

import { Card } from '@/shared/ui/card'
import { interactiveVariants } from '@/shared/ui/interactive'

/**
 * «Бонусы и мили» under «Из чего состоит» (accounts-rework W6): bonus programmes are not capital and sit in no class,
 * so a programme added from this page would be nowhere on it. The line counts them and leads to where they live —
 * «Операции → Бонусы».
 */
const props = defineProps<{ count: number }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-capital-bonuses>
    <RouterLink
      :to="{ name: 'money-operations', query: { view: 'bonuses' } }"
      :class="['flex min-h-13 items-center justify-between gap-3 px-4 text-sm', interactiveVariants({ kind: 'row' })]"
    >
      <span class="flex min-w-0 items-center gap-2">
        <Gift class="size-4 shrink-0 text-muted-foreground" />
        <span class="truncate font-medium">{{ t('capitalScreen.bonuses') }}</span>
        <span class="truncate text-muted-foreground">{{ t('capitalScreen.bonusesHint') }}</span>
      </span>
      <span class="flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums">
        {{ props.count }}
        <ChevronRight class="size-4.5" />
      </span>
    </RouterLink>
  </Card>
</template>
