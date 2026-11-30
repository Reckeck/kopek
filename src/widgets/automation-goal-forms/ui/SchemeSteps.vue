<script setup lang="ts">
import { type Component, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  GitBranch,
  GitFork,
  MessageSquare,
  Play,
  Repeat,
  Timer,
  Wallet,
  Zap,
} from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { useCategories, useContacts, useStoreTree } from '@/shared/api/queries'
import { useStoreCurrencies } from '@/shared/lib/use-store-currencies'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatPct } from '@/shared/lib/format'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'
import { Card } from '@/shared/ui/card'
import { EntityLink } from '@/shared/ui/entity-link'
import { ListRow } from '@/shared/ui/list-row'

import { type Names, parseSchemeGraph, schemeSteps } from '../lib/scheme-steps'

/**
 * «Что будет происходить» of a scheme no goal form can hold (Q130): «Когда», «Если», «Тогда» rows, read-only, each
 * account, contact and category it names a link to it. `graph`: the scheme's graph as the workflow keeps it.
 */
const props = defineProps<{ automationId: string; graph: string }>()
const { t } = useI18n()

const card = useQuery({
  // no placeholder: another scheme's steps must not show under this one
  queryKey: computed(() => WORKFLOW_KEYS.card(props.automationId)),
  queryFn: () => call<AutomationCard>('get_automation_card', { id: props.automationId }),
})
const shown = computed(() => (card.data.value?.id === props.automationId ? card.data.value : null))

const tree = useStoreTree()
const stores = computed(() => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])))
const storeCurrency = useStoreCurrencies()
const categories = useCategories()
const contacts = useContacts()
const names: Names = {
  store: (id) => stores.value.get(id) ?? '',
  category: (key) => categoryKeyLabel(key, categories.data.value, t),
  contact: (id) => contacts.data.value?.find((entry) => entry.id === id)?.name ?? '',
  storeCurrency,
}

const ICONS: Record<string, Component> = {
  topup: ArrowDownLeft,
  payment: ArrowUpRight,
  schedule: CalendarDays,
  manual: Play,
  'trigger.balance': Wallet,
  if: GitBranch,
  throttle: Timer,
  ask: Bell,
  transfer: ArrowLeftRight,
  convert: Repeat,
  distribute: GitFork,
  notify: MessageSquare,
  reminder: Bell,
}
const steps = computed(() => (shown.value ? schemeSteps(shown.value, parseSchemeGraph(props.graph), names, t) : []))
const whole = (amount: string) => (Number.isInteger(Number(amount)) ? 0 : 2)
</script>

<template>
  <Card v-if="steps.length" flush class="overflow-hidden" data-scheme-steps data-tour="goal-scheme-steps">
    <h3 class="px-4 pt-4 pb-2 text-base font-medium">{{ t('automationCard.step.title') }}</h3>
    <ul class="divide-y divide-border">
      <li v-for="(step, index) in steps" :key="index" class="px-4 py-1" :data-scheme-step="step.kind">
        <ListRow :title="step.title" :icon="ICONS[step.icon] ?? Zap" size="large">
          <template #subtitle>
            <template v-for="(part, at) in step.parts" :key="at">
              <EntityLink v-if="'link' in part" :target="part.link" :label="part.text" plain :menu="false" />
              <template v-else>{{ part.text }}</template>
            </template>
          </template>
          <template v-if="step.share || step.amount" #value>
            <span v-if="step.share" data-scheme-step-share>{{ formatPct(step.share, { decimals: whole(step.share) ? 1 : 0 }) }}</span>
            <!-- no asset and no account currency: the base currency, as the list row says it -->
            <Money v-else-if="step.amount" :amount="step.amount" :currency="step.currency ?? ''" :decimals="whole(step.amount)" />
          </template>
        </ListRow>
      </li>
    </ul>
  </Card>
</template>
