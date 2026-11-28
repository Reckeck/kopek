<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  GitFork,
  MessageSquare,
  Play,
  Repeat,
  Zap,
} from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import { cardSteps } from '../lib/card-steps'
import { cardWhen } from '../lib/card-view'

/** «Что будет происходить» (boards 478859, 1032993): «Когда», «Спросить», «Сделать» with the sum. */
/** `contact`: who pays the repeat or whom it pays (Q76), said after its «Сделать». */
const props = defineProps<{ card: AutomationCard; names: { store: (id: string) => string; category: (key: string) => string }; contact?: string }>()
const { t } = useI18n()

const ICONS: Record<string, Component> = {
  topup: ArrowDownLeft,
  payment: ArrowUpRight,
  schedule: CalendarDays,
  manual: Play,
  ask: Bell,
  transfer: ArrowLeftRight,
  convert: Repeat,
  distribute: GitFork,
  notify: MessageSquare,
  reminder: Bell,
}
const steps = computed(() => cardSteps(props.card, props.names, t, cardWhen(props.card, t), props.contact))
</script>

<template>
  <Card flush class="overflow-hidden" data-automation-steps>
    <h3 class="px-4 pt-4 pb-2 text-base font-medium">{{ t('automationCard.step.title') }}</h3>
    <ul class="divide-y divide-border">
      <li v-for="(step, index) in steps" :key="index" class="flex items-center gap-3 px-4 py-3" :data-automation-step="step.kind">
        <IconBadge :icon="ICONS[step.icon] ?? Zap" size="md" />
        <span class="min-w-0 flex-1">
          <span class="block text-base font-medium">{{ step.title }}</span>
          <span class="block text-sm text-muted-foreground">{{ step.line }}</span>
        </span>
        <Money
          v-if="step.amount && step.currency"
          class="shrink-0 text-base font-medium"
          :amount="step.amount"
          :currency="step.currency"
          :decimals="Number.isInteger(Number(step.amount)) ? 0 : 2"
        />
      </li>
    </ul>
  </Card>
</template>
