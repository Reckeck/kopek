<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info, Star } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { StoreLeafSelect } from './store-leaf-select'
import { formatMoney } from '@/shared/lib/format'
import type { FormValidation } from '@/shared/lib/form'
import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { SwitchRow } from '@/shared/ui/switch-row'

import { GOAL_SAVE_PCT } from '../goal-edit.constants'
import { goalNeedPerMonth } from '../lib/goal-need'
import type { GoalField, GoalRemainder } from '../goal-edit.types'

/**
 * By when and where the savings lie (one wallet) as lines of the form, what the goal holds already and what that
 * needs a month (board 529064); whether this month's remainder goes in at once and a share of each income after it.
 * The rare terms wait under `More`.
 */
const props = defineProps<{
  form: FormValidation<GoalField>
  nodes: StoreTreeNode[]
  /** Offered for a new goal only. */
  remainder: GoalRemainder | null
  creating: boolean
  target: string
  currency: string
  /** What the goal has from the start — a calculation's starting sum. */
  already?: string | null
  /** An edited goal's money in its wallet (amount in the goal's currency): a new wallet does not move it. */
  saved?: string | null
}>()
const storeIds = defineModel<string[]>('storeIds', { required: true })
const deadline = defineModel<string>('deadline', { required: true })
/** A goal has exactly one wallet: the list holds one id. */
const storeId = computed({
  get: () => storeIds.value[0] ?? '',
  set: (id: string) => (storeIds.value = id ? [id] : []),
})
const fund = defineModel<boolean>('fund', { required: true })
const autosave = defineModel<boolean>('autosave', { required: true })
const startsAt = defineModel<string>('startsAt', { required: true })
const commitment = defineModel<string>('commitment', { required: true })
const expectedReturn = defineModel<string>('expectedReturn', { required: true })
const priority = defineModel<number>('priority', { required: true })
const active = defineModel<boolean>('active', { required: true })

const { t } = useI18n()
// money: plain — the switch's label is a string prop of SwitchRow
const money = (value: string | number) => formatMoney(value, { decimals: 0, currency: props.currency })

const offer = computed(() =>
  props.creating && props.remainder && props.remainder.currency.toLowerCase() === props.currency.toLowerCase() ? props.remainder : null,
)
/** What the goal holds already: an edited goal's money, a calculation's start or the remainder that goes in. */
const held = computed(() => {
  if (props.saved) return Number(props.saved)
  if (offer.value && fund.value) return Number(offer.value.amount)
  return Number(props.already ?? 0)
})
/** «К дате — июль 2027» (board 529064): the deadline is picked by its month, kept as that month's first day. */
const deadlineMonth = computed({
  get: () => deadline.value.slice(0, 7),
  set: (month: string | null) => (deadline.value = month ? `${month.slice(0, 7)}-01` : ''),
})
const need = computed(() => goalNeedPerMonth(Number(props.target), held.value, deadline.value))
const ROW = 'border-b border-border'
const advanced = computed(() => Boolean(props.form.error('startsAt') || props.form.error('commitment') || props.form.error('expectedReturn')))
</script>

<template>
  <div class="grid gap-4">
    <!-- Board 529064: «К дате ›», «Где копим ›», «Уже есть» as lines of the form, the errors under them. -->
    <div class="grid" data-tour="goal-stores">
      <DateTimePicker
        id="goal-deadline"
        v-model="deadlineMonth"
        mode="month"
        :class="ROW"
        :row-label="t('goal.deadline')"
        :placeholder="t('goal.noDeadline')"
        :invalid="Boolean(props.form.error('deadline'))"
      />
      <p v-if="props.form.error('deadline')" class="pt-1 text-xs text-destructive">{{ props.form.error('deadline') }}</p>
      <StoreLeafSelect
        id="goal-stores"
        v-model="storeId"
        :class="held > 0 && ROW"
        :nodes="props.nodes"
        :placeholder="t('goal.wherePick')"
        :row-label="t('goal.where')"
        required
        :invalid="Boolean(props.form.error('stores'))"
      />
      <p v-if="props.form.error('stores')" class="pt-1 text-xs text-destructive">{{ props.form.error('stores') }}</p>
      <div v-if="held > 0" class="flex items-center justify-between gap-3 py-3 text-body" data-goal-held>
        <span class="text-muted-foreground">{{ t('goal.already') }}</span>
        <Money class="font-medium" :amount="held" :currency="props.currency" :decimals="0" />
      </div>
    </div>
    <p v-if="need !== null && need > 0" class="flex items-center gap-2.5 rounded-lg bg-muted px-3 py-3 text-sm" data-goal-need>
      <Info class="size-4.5 shrink-0" aria-hidden="true" />
      <i18n-t keypath="goal.needHint" tag="span">
        <template #amount><Money :amount="need" :currency="props.currency" :decimals="0" /></template>
      </i18n-t>
    </p>

    <template v-if="props.creating">
      <SwitchRow v-if="offer" id="goal-fund" plain v-model="fund" :label="t('goal.fundNow', { month: t(`period.of.${offer.month.slice(5, 7)}`), amount: money(offer.amount) })" />
      <SwitchRow id="goal-autosave" plain v-model="autosave" :label="t('goal.autosave')" :hint="t('goal.autosaveHint', { pct: GOAL_SAVE_PCT })" />
    </template>

    <AdvancedFields :default-open="advanced">
      <div class="grid items-start gap-3 sm:grid-cols-2">
        <FormField for="goal-start" :label="t('goal.startsAt')" required :error="props.form.error('startsAt')">
          <DateTimePicker id="goal-start" v-model="startsAt" />
        </FormField>
        <FormField for="goal-commitment" :label="t('goal.commitment')" :error="props.form.error('commitment')">
          <AmountInput id="goal-commitment" v-model="commitment" :placeholder="t('goal.optional')" />
        </FormField>
      </div>
      <FormField for="goal-return" :label="t('goal.expectedReturn')" :hint="t('goal.expectedReturnHint')" :error="props.form.error('expectedReturn')">
        <AmountInput id="goal-return" v-model="expectedReturn" :decimals="2" class="w-32" :placeholder="t('goal.optional')" />
      </FormField>
      <fieldset class="flex items-center gap-1">
        <legend class="float-left mr-2 text-sm font-medium">{{ t('goal.priority') }}</legend>
        <Button
          v-for="level in 5"
          :key="level"
          variant="ghost"
          size="icon-sm"
          :aria-pressed="priority === level"
          :aria-label="String(level)"
          @click="priority = level"
        >
          <Star class="size-5" :class="level <= priority ? 'fill-warning text-warning' : 'text-muted-foreground'" />
        </Button>
      </fieldset>
      <SwitchRow id="goal-active" v-model="active" :label="t('goal.active')" />
    </AdvancedFields>
  </div>
</template>
