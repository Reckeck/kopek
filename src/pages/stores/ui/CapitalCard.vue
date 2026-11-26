<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

/** «Капитал» over the groups (mockup «10 Accounts», Box): the label and the figure. */
const props = defineProps<{ amount: number | string | null; currency?: string }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="grid gap-0.5 rounded-xl p-5" data-accounts-capital>
    <p class="text-sm text-muted-foreground">{{ t('home.figures.capital') }}</p>
    <p class="figure">
      <Money v-if="props.amount !== null" :amount="props.amount" :currency="props.currency" :decimals="0" />
      <template v-else>—</template>
    </p>
  </Card>
</template>
