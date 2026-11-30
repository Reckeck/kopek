<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { ExpectedRow } from './expected-row'
import { Card } from '@/shared/ui/card'

import { useExpectedAround } from '../model/use-expected-around'

/**
 * «Запланировано и в пути · N» of an account and «Ожидается · ещё не собрано» of a goal (boards «Account — planned and
 * expected», «Goal — expects transit»): the open items reaching or leaving the accounts. Nothing open, no card.
 */
const props = defineProps<{ storeIds: readonly string[]; title?: string }>()
const { t } = useI18n()
const { lines } = useExpectedAround(() => props.storeIds)
const heading = computed(() => props.title ?? t('expected.account.title', { count: lines.value.length }))
</script>

<template>
  <Card v-if="lines.length" flush class="overflow-hidden" data-expected-around data-tour="expected-around">
    <div class="flex min-h-14 items-center justify-between gap-3 px-4 pt-2">
      <h3 class="min-w-0 truncate text-base font-medium">{{ heading }}</h3>
      <RouterLink
        :to="{ name: 'planned' }"
        class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground
          hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-expected-all
      >
        {{ t('expected.all') }}<ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <div class="divide-y divide-border border-t border-border">
      <div v-for="line in lines" :key="line.id" class="px-4"><ExpectedRow :line="line" /></div>
    </div>
  </Card>
</template>
