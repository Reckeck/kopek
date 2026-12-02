<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { ChartPie, ChevronLeft, ChevronRight, LifeBuoy, Mail, Receipt, Redo2, Settings, Target } from 'lucide-vue-next'

import { BudgetSettings } from '@/widgets/budget-settings'
import { FixedCosts } from '@/widgets/fixed-costs'
import { GoalList } from '@/widgets/goal-list'
import { call } from '@/shared/api/ipc'
import { useEmergencyStatus } from '@/shared/api/queries'
import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { IconBadge } from '@/shared/ui/icon-badge'

import { type SettingsPart, settingsPartShown } from '../../lib/settings-parts'
import PlanCarryOver from '../plan/PlanCarryOver.vue'
import PlanEmergencyFund from '../plan/PlanEmergencyFund.vue'
import PlanEnvelopes from '../plan/PlanEnvelopes.vue'
import SettingsLimits from './SettingsLimits.vue'

/**
 * «Настроить бюджет» (owner, 27.11, Q36): what the plan does beyond the one Budget page, opened from its head — every
 * limit with the fill from history, envelopes, the emergency fund, the carry-over, fixed bills (when some are on), every
 * goal and the plan's settings. The sheet first lists them; a row opens that part in the same sheet, «‹ Все настройки»
 * goes back to the list (one layer, so the system Back closes the sheet).
 */
type Part = SettingsPart

const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()

const PARTS: Record<Part, { title: string; icon: Component; body: Component }> = {
  limits: { title: 'budgetOne.settings.limits', icon: ChartPie, body: SettingsLimits },
  envelopes: { title: 'money.plan.envelopes', icon: Mail, body: PlanEnvelopes },
  fund: { title: 'emergency.switch', icon: LifeBuoy, body: PlanEmergencyFund },
  carry: { title: 'money.plan.carryTitle', icon: Redo2, body: PlanCarryOver },
  bills: { title: 'utilities.dashboardTitle', icon: Receipt, body: FixedCosts },
  goals: { title: 'budgetScreen.allGoals', icon: Target, body: GoalList },
  settings: { title: 'money.plan.settings', icon: Settings, body: BudgetSettings },
}
const part = ref<Part | null>(null)
watch(open, (isOpen) => {
  if (isOpen) part.value = null
})

/** Fixed bills have a part only when some are on: the list is empty otherwise. */
const utilities = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items') })
/** Envelopes the vault already has (D2), all wallets at once. */
const envelopes = useQuery({ queryKey: ['envelopes', 'all'], queryFn: () => call<EnvelopeView[]>('list_envelopes', {}) })
const hasBills = computed(() => (utilities.data.value ?? []).some((item) => item.active))
const areas = useAreas()
const emergency = useEmergencyStatus()
/** The emergency fund the vault already has (D2) keeps its part at the simple level. */
const hasFund = computed(() => (emergency.data.value?.fund.scope.store_ids.length ?? 0) > 0)
const parts = computed(() =>
  (Object.keys(PARTS) as Part[]).filter((key) =>
    settingsPartShown(key, {
      advanced: areas.on.value.advanced,
      hasBills: hasBills.value,
      hasFund: hasFund.value,
      hasEnvelopes: (envelopes.data.value?.length ?? 0) > 0,
    }),
  ),
)
const title = computed(() => t(part.value ? PARTS[part.value].title : 'budgetOne.settings.title'))
</script>

<template>
  <Dialog v-model:open="open" :title="title" size="form" overlay="budget-settings">
    <ul v-if="!part" class="-mx-2 grid" data-budget-settings-list>
      <li v-for="key in parts" :key="key">
        <Button variant="ghost" size="block" class="w-full gap-3 px-2 py-2" :data-budget-settings-part="key" @click="part = key">
          <IconBadge :icon="PARTS[key].icon" size="md" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-base font-medium">{{ t(PARTS[key].title) }}</span>
            <span class="text-sm text-muted-foreground">{{ t(`budgetOne.settings.hint.${key}`) }}</span>
          </span>
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </li>
    </ul>
    <div v-else class="grid gap-3">
      <Button variant="ghost" size="sm" class="-ml-2 justify-self-start text-sm" data-budget-settings-back @click="part = null">
        <ChevronLeft class="size-4" />{{ t('budgetOne.settings.back') }}
      </Button>
      <component :is="PARTS[part].body" />
    </div>
  </Dialog>
</template>
