<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { Money } from '@/entities/currency'
import { EmergencyFundDialog } from '@/features/emergency-fund-edit'
import { GoalDialog, GoalTopUpDialog } from '@/features/goal-edit'
import { call } from '@/shared/api/ipc'
import { useEmergencyStatus } from '@/shared/api/queries'
import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { SectionState } from '@/shared/ui/section-state'

import { potGoalId } from '../../lib/savings-view'
import { settingsPartShown } from '../../lib/settings-parts'
import PotEnvelopes from './PotEnvelopes.vue'
import PotRow from './PotRow.vue'

/**
 * «Копилки» (budget rework 5.4, W5b): everything the money is set aside for as one list — the emergency fund first,
 * then the goals and the pots without a target (envelopes) — each by the currency it is kept in, with what the plan's
 * rule gives it this month. A pot with a target is made and edited as a goal («+ валюта» in its form), one without a
 * target as an envelope on an account; the fund keeps its own form.
 */
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const areas = useAreas()
const savings = useQuery({
  queryKey: ['savings'],
  queryFn: () => call<SavingsList>('list_savings'),
  enabled: open,
  placeholderData: keepPreviousData,
})
const goals = useQuery({ queryKey: ['goals'], queryFn: () => call<Goal[]>('list_goals'), enabled: open })
const emergency = useEmergencyStatus()
const list = computed(() => savings.data.value ?? null)
const pots = computed(() => list.value?.pots ?? [])
const hasFund = computed(() => pots.value.some((pot) => pot.kind === 'fund'))
const context = computed(() => ({
  advanced: areas.on.value.advanced,
  hasBills: false,
  hasFund: hasFund.value,
  hasEnvelopes: pots.value.some((pot) => pot.kind === 'envelope'),
}))
const showPlain = computed(() => settingsPartShown('envelopes', context.value))
const showFundSetup = computed(() => Boolean(list.value) && !hasFund.value && settingsPartShown('fund', context.value) && Boolean(emergency.data.value))

/** The pot an action dialog is about; kept after closing so the dialog does not lose its goal mid-animation. */
const picked = ref<SavingsPot | null>(null)
const goalOf = (pot: SavingsPot | null) => {
  const id = pot ? potGoalId(pot) : null
  return id ? (goals.data.value?.find((goal) => goal.id === id) ?? null) : null
}
const pickedGoal = computed(() => goalOf(picked.value))
/** The currencies the top-up offers: the fund's own holdings are not a goal's part. */
const pickedParts = computed(() => (picked.value?.balances ?? []).filter((part) => picked.value?.kind !== 'fund' || part.target !== null))
const topUpOpen = ref(false)
const goalOpen = ref(false)
const fundOpen = ref(false)
const plainOpen = ref(false)
const plainStore = ref('')

function topUp(pot: SavingsPot) {
  picked.value = pot
  topUpOpen.value = true
}
function edit(pot: SavingsPot) {
  picked.value = pot
  if (pot.kind === 'fund') fundOpen.value = true
  else if (pot.kind === 'goal') openGoal(pickedGoal.value)
  else openPlain(pot.balances[0]?.places[0]?.store_id ?? '')
}
/** The pot's form: a goal to change, or a new pot with a target. */
const editing = ref<Goal | null>(null)
function openGoal(goal: Goal | null) {
  editing.value = goal
  goalOpen.value = true
}
function openPlain(storeId: string) {
  plainStore.value = storeId
  plainOpen.value = true
}
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="budget-goals" :title="t('pots.title')" :description="t('pots.lead')">
    <div data-budget-goals data-tour="pots-list">
      <SectionState
        :loading="savings.isPending.value"
        :error="savings.error.value"
        :empty="!pots.length"
        :empty-title="t('pots.none')"
        skeleton="list"
        compact
        @retry="savings.refetch()"
      >
        <div v-if="list" class="grid gap-1 border-b border-border pb-3 text-sm tabular-nums" data-pots-total>
          <p class="flex items-baseline justify-between gap-3">
            <span class="text-muted-foreground">{{ t('pots.total') }}</span>
            <Money class="text-base font-semibold" :amount="list.total" :currency="list.currency" :decimals="0" />
          </p>
          <p v-if="list.by_currency.length > 1" class="flex flex-wrap justify-end gap-x-3 text-xs text-muted-foreground" data-pots-currencies>
            <Money v-for="sum in list.by_currency" :key="sum.currency" :amount="sum.amount" :currency="sum.currency" :decimals="0" />
          </p>
          <p class="flex items-baseline justify-between gap-3 text-xs text-muted-foreground" data-pots-month>
            <i18n-t keypath="pots.monthAside" tag="span">
              <template #amount><Money :amount="list.put_aside" :currency="list.currency" :decimals="0" /></template>
            </i18n-t>
            <i18n-t v-if="Number(list.unassigned) > 0" keypath="pots.unassigned" tag="span">
              <template #amount><Money :amount="list.unassigned" :currency="list.currency" :decimals="0" /></template>
            </i18n-t>
          </p>
        </div>
        <div class="divide-y divide-border">
          <PotRow v-for="pot in pots" :key="pot.key" :pot="pot" :currency="list?.currency ?? ''" @top-up="topUp(pot)" @edit="edit(pot)" />
        </div>
      </SectionState>
      <Button v-if="showFundSetup" variant="ghost" class="mt-2 w-full justify-start px-0" data-pot-fund-setup @click="fundOpen = true">
        {{ t('pots.fundSetup') }}
      </Button>
    </div>
    <template #footer>
      <Button v-if="showPlain" variant="outline" data-pot-plain @click="openPlain('')">{{ t('pots.plain') }}</Button>
      <Button data-goal-sheet-new data-pot-new @click="openGoal(null)">{{ t('pots.new') }}</Button>
    </template>
    <GoalDialog v-model:open="goalOpen" :goal="editing" />
    <GoalTopUpDialog
      v-if="pickedGoal && picked"
      v-model:open="topUpOpen"
      :goal="pickedGoal"
      :store-id="pickedGoal.scope.store_ids[0] ?? ''"
      :parts="pickedParts"
    />
    <EmergencyFundDialog v-if="emergency.data.value" v-model:open="fundOpen" :fund="emergency.data.value.fund" :status="emergency.data.value" />
    <Dialog v-model:open="plainOpen" plain size="sheet" overlay="plan-envelopes" :title="t('pots.plainTitle')" :description="t('pots.plainLead')">
      <PotEnvelopes :key="plainStore" :store-id="plainStore" />
    </Dialog>
  </Dialog>
</template>
