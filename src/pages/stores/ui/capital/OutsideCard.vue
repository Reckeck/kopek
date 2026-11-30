<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { ExpectedRow } from '@/widgets/expected-around'
import type { ExpectedLine } from '@/entities/expected'
import { Card } from '@/shared/ui/card'

import CardHead from './CardHead.vue'

/**
 * «Не в капитале · ждём …» (board «Portfolio — in transit», v34-q2): money expected from outside — a refund, a sale, a
 * returned debt. It joins the capital only when it arrives.
 */
const props = defineProps<{ lines: readonly ExpectedLine[]; total: number; currency: string }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-capital-outside>
    <CardHead>
      <template #title>
        <i18n-t keypath="expected.capital.outside" tag="span">
          <template #sum><Money :amount="props.total" :currency="props.currency" :decimals="0" /></template>
        </i18n-t>
      </template>
      <template #action>
        <RouterLink
          :to="{ name: 'planned' }"
          class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground
            hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          data-expected-all
        >
          {{ t('expected.all') }}<ChevronRight class="size-4" />
        </RouterLink>
      </template>
    </CardHead>
    <div class="divide-y divide-border border-t border-border">
      <div v-for="line in props.lines" :key="line.id" class="px-4"><ExpectedRow :line="line" /></div>
    </div>
  </Card>
</template>
