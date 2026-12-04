<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'
import { SectionState } from '@/shared/ui/section-state'

import { regularFlow, regularItems } from '../lib/plan-view'

/**
 * The regular payments of a flow as lines of the plan (mockup «Доход» / «Обязательные»): `income` the money coming in on
 * its own, `expense` the payments that go out; the day of the month and whether it asks first beside each name.
 */
const props = defineProps<{ flow: 'income' | 'expense'; emptyText: string }>()
const { t } = useI18n()
const mine = useQuery({ queryKey: [...WORKFLOW_KEYS.mine], queryFn: () => call<MineItem[]>('list_my_automations') })
const rows = computed(() => regularItems(mine.data.value ?? []).filter((item) => regularFlow(item) === props.flow))
const day = (item: MineItem) => (item.next_at ? new Date(item.next_at).getDate() : null)
</script>

<template>
  <SectionState :loading="mine.isPending.value" :error="mine.error.value" :empty="!rows.length" :empty-title="props.emptyText" :rows="2" compact @retry="mine.refetch()">
    <ul class="divide-y divide-border">
      <li v-for="item in rows" :key="item.id" class="flex items-center justify-between gap-3 py-2.5" data-plan-line>
        <span class="min-w-0">
          <span class="block truncate text-base">{{ item.name }}</span>
          <span class="block text-xs text-muted-foreground">
            <template v-if="day(item)">{{ t('budgetSheets.plan.day', { day: day(item) }) }} · </template>
            {{ item.asks ? t('budgetSheets.plan.asksFirst') : t('budgetSheets.plan.autopay') }}
          </span>
        </span>
        <Money class="shrink-0 text-base font-medium" :amount="item.amount ?? '0'" :currency="item.asset?.symbol ?? item.currency ?? undefined" :decimals="0" :flow="props.flow" />
      </li>
    </ul>
  </SectionState>
</template>
