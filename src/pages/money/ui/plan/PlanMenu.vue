<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { ChartPie, LifeBuoy, Mail, Plus, Receipt, Redo2, Settings, Target } from 'lucide-vue-next'

import { BudgetSettings } from '@/widgets/budget-settings'
import { FixedCosts } from '@/widgets/fixed-costs'
import { GoalList } from '@/widgets/goal-list'
import { call } from '@/shared/api/ipc'
import { useIsPhone } from '@/shared/lib/phone'
import { ActionMenu } from '@/shared/ui/action-menu'
import type { UiAction } from '@/shared/ui/context-menu'
import { Dialog } from '@/shared/ui/dialog'

import LimitsDialog from '../LimitsDialog.vue'
import PlanCarryOver from './PlanCarryOver.vue'
import PlanEmergencyFund from './PlanEmergencyFund.vue'
import PlanEnvelopes from './PlanEnvelopes.vue'

/**
 * The plan's «⋯» next to the switch: what the plan boards (439865, 439483) do not draw stays one press away, each in
 * a dialog of its own — the emergency fund, the carry-over, envelopes, utility bills, every goal, the plan's settings,
 * and a new limit. On a phone, where the board has no limits, it also opens them; a link asking for a new limit
 * (`?new=limit`) opens them first, and their list takes the request.
 */
type Extra = 'fund' | 'carry' | 'envelopes' | 'bills' | 'goals' | 'settings'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const isPhone = useIsPhone()

const EXTRAS: Record<Extra, { title: string; icon: Component; body: Component }> = {
  fund: { title: 'emergency.switch', icon: LifeBuoy, body: PlanEmergencyFund },
  carry: { title: 'money.plan.carryTitle', icon: Redo2, body: PlanCarryOver },
  envelopes: { title: 'money.plan.envelopes', icon: Mail, body: PlanEnvelopes },
  bills: { title: 'utilities.dashboardTitle', icon: Receipt, body: FixedCosts },
  goals: { title: 'budgetScreen.allGoals', icon: Target, body: GoalList },
  settings: { title: 'money.plan.settings', icon: Settings, body: BudgetSettings },
}
const open = ref(false)
const shown = ref<Extra>('fund')
const limitsOpen = ref(false)

/** Utility bills have a dialog only when some are on: the list is empty otherwise. */
const utilities = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items') })
const hasBills = computed(() => (utilities.data.value ?? []).some((item) => item.active))

function show(extra: Extra) {
  shown.value = extra
  open.value = true
}

/** The limits a `?new=limit` link opened close with its form: the link is one layer, not two. */
const openedByLink = ref(false)
watch(
  () => route.query.new,
  (request) => {
    if (isPhone.value && request === 'limit' && !limitsOpen.value) limitsOpen.value = openedByLink.value = true
  },
  { immediate: true },
)
watch(limitsOpen, (isOpen) => {
  if (!isOpen) openedByLink.value = false
})

const actions = computed<UiAction[]>(() => [
  { id: 'limits', label: t('budgetScreen.monthLimits'), icon: ChartPie, hidden: !isPhone.value, run: () => (limitsOpen.value = true) },
  { id: 'new-limit', label: t('budget.new'), icon: Plus, run: () => void router.replace({ query: { ...route.query, new: 'limit' } }) },
  ...(Object.keys(EXTRAS) as Extra[]).map((extra, index) => ({
    id: extra,
    label: t(EXTRAS[extra].title),
    icon: EXTRAS[extra].icon,
    separated: index === 0,
    hidden: extra === 'bills' && !hasBills.value,
    run: () => show(extra),
  })),
])
</script>

<template>
  <ActionMenu :actions="actions" :label="t('budgetScreen.planMore')" />
  <Dialog v-model:open="open" :title="t(EXTRAS[shown].title)" size="form" overlay="budget-extra">
    <component :is="EXTRAS[shown].body" />
  </Dialog>
  <LimitsDialog v-if="isPhone" v-model:open="limitsOpen" :form-only="openedByLink" />
</template>
