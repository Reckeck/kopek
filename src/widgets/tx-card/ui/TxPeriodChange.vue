<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { periodMonths } from '@/entities/operation-period'
import { PeriodChip } from '@/features/period-pick'
import { SpreadField } from '@/features/period-spread'
import { EDIT_ROW, identOf } from '@/features/transaction-create'
import { formatMonthKey } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { useSettingsStore } from '@/shared/store'
import { txMeta, txPrincipalLegs } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { SectionState } from '@/shared/ui/section-state'

import { spreadFor } from '../lib/tx-period'
import { usePeriodChange } from '../model/use-period-change'

/**
 * «Изменить период» (board «Change period»): the picker of «За что», the spread when the period covers several months,
 * and what each month of the budget counts before and after (`preview_period_change`, months at zero left out);
 * «Сохранить» writes it, «Отменить» in the toast puts the stored period back. A new period drops a manual spread (P8).
 */
const props = defineProps<{ tx: Transaction }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const settings = useSettingsStore()

const meta = computed(() => txMeta(props.tx))
const moneyDate = computed(() => localDate(new Date(meta.value.timestamp)))
const leg = computed(() => txPrincipalLegs(props.tx)[0])
const draft = ref<{ period: OpPeriod | null; spread: Spread | null }>({ period: null, spread: null })
watch(open, (isOpen) => {
  if (isOpen) draft.value = { period: meta.value.period ?? null, spread: meta.value.spread ?? null }
})
const period = computed({
  get: () => draft.value.period,
  set: (value: OpPeriod | null) => (draft.value = { period: value, spread: spreadFor(props.tx, value) }),
})
const spread = computed({ get: () => draft.value.spread, set: (value: Spread | null) => (draft.value = { ...draft.value, spread: value }) })
const several = computed(() => Boolean(draft.value.period && periodMonths(draft.value.period).length > 1))

const { effect, save } = usePeriodChange(toRef(props, 'tx'), draft, open)
const budgetCurrency = computed(() => settings.vault?.budget_currency || settings.baseCurrency)
const monthName = (month: string) => formatMonthKey(month, { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '')

function submit() {
  save.mutate({ tx: props.tx, period: draft.value.period, spread: several.value ? draft.value.spread : null }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('txPeriod.change')" :description="t('txPeriod.hint')" size="sheet" plain overlay="tx-period">
    <div class="grid gap-4" data-tx-period-change>
      <div class="grid divide-y divide-border">
        <PeriodChip v-model:period="period" :money-date="moneyDate" row :row-class="EDIT_ROW" />
        <SpreadField
          v-if="several && draft.period && leg"
          v-model:spread="spread"
          :amount="leg.amount.replace('-', '')"
          :currency="leg.asset.symbol"
          :asset="identOf(leg.asset)"
          :period="draft.period"
          :money-date="moneyDate"
          row
          :row-class="EDIT_ROW"
        />
      </div>
      <div v-if="draft.period" class="grid gap-1" data-tx-period-effect>
        <h3 class="text-xs font-medium text-muted-foreground">{{ t('txPeriod.effect') }}</h3>
        <SectionState :loading="effect.isPending.value" :error="effect.error.value" :rows="3" compact @retry="effect.refetch()">
          <ul class="grid text-sm">
            <li
              v-for="row in effect.data.value?.months ?? []"
              :key="row.month"
              class="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3 border-b border-border py-1.5 last:border-b-0"
              data-tx-period-effect-month
            >
              <span class="truncate text-muted-foreground">{{ monthName(row.month) }}</span>
              <Money class="tabular-nums text-muted-foreground" :amount="row.before" :currency="budgetCurrency" :decimals="0" />
              <span class="text-xs leading-none text-muted-foreground" aria-hidden="true">→</span>
              <Money class="tabular-nums font-medium" :amount="row.after" :currency="budgetCurrency" :decimals="0" />
            </li>
          </ul>
        </SectionState>
      </div>
    </div>
    <template #footer>
      <Button size="lg" class="flex-1" :disabled="save.isPending.value" :loading="save.isPending.value" data-tx-period-save @click="submit">
        {{ t('actions.save') }}
      </Button>
      <Button size="lg" variant="outline" class="px-5" @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
