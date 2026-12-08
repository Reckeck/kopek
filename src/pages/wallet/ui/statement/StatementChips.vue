<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, Check, SlidersHorizontal } from 'lucide-vue-next'

import { formatMonthKey } from '@/shared/lib/format'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'

import { STATEMENT_KINDS, type StatementKind } from '../../lib/statement'

/**
 * The statement's chips (boards 442759, 1025876): the month — filled, it is what the statement shows — and
 * «Все операции», which keeps only what came in or went out. Each opens its list (a sheet on a phone).
 */
const props = defineProps<{ months: string[] }>()
const month = defineModel<string>('month', { required: true })
const kind = defineModel<StatementKind>('kind', { required: true })
const { t, locale } = useI18n()

const monthName = (key: string) => {
  const name = formatMonthKey(key, { month: 'long' }, locale.value)
  return name.charAt(0).toUpperCase() + name.slice(1)
}
const monthActions = computed<UiAction[]>(() =>
  [...props.months].reverse().map((key) => ({
    id: key,
    label: monthName(key),
    icon: key === month.value ? Check : undefined,
    run: () => (month.value = key),
  })),
)
const kindActions = computed<UiAction[]>(() =>
  STATEMENT_KINDS.map((value) => ({
    id: value,
    label: t(`accountScreen.statement.kinds.${value}`),
    icon: value === kind.value ? Check : undefined,
    run: () => (kind.value = value),
  })),
)
const CHIP = 'gap-1.5 rounded-full text-sm'
</script>

<template>
  <div class="flex flex-wrap gap-2" data-statement-chips>
    <ActionMenu :actions="monthActions" :label="t('accountScreen.statement.month')" :sheet="{ title: t('accountScreen.statement.month') }">
      <template #trigger="{ open }">
        <Button size="sm" :class="CHIP" data-statement-month @click="open">
          <CalendarDays class="size-5" />
          {{ monthName(month) }}
        </Button>
      </template>
    </ActionMenu>
    <ActionMenu :actions="kindActions" :label="t('accountScreen.statement.kind')" :sheet="{ title: t('accountScreen.statement.kind') }">
      <template #trigger="{ open }">
        <Button variant="outline" size="sm" :class="[CHIP, 'bg-card [&_svg]:text-muted-foreground']" data-statement-kind @click="open">
          <SlidersHorizontal class="size-5" />
          {{ t(`accountScreen.statement.kinds.${kind}`) }}
        </Button>
      </template>
    </ActionMenu>
  </div>
</template>
