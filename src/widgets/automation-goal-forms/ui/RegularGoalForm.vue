<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { mandatoryApplies, TEMPLATE_KINDS } from '@/features/automation-edit'
import { CategorySelect } from '@/entities/category'
import { MoneyInput } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { formatDayMonth } from '@/shared/lib/format'
import { FormField } from '@/shared/ui/form-field'
import { OptionPicker, type PickerOption } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { useRegularGoal } from '../model/use-regular-goal'
import GoalContactRow from './GoalContactRow.vue'
import GoalRunInfo from './GoalRunInfo.vue'
import GoalShell from './GoalShell.vue'
import RegularDistribution from './RegularDistribution.vue'
import RegularTemplatesLink from './RegularTemplatesLink.vue'
import RegularTransferToRow from './RegularTransferToRow.vue'
import RegularWhenField from './RegularWhenField.vue'

/**
 * «Регулярный платёж или доход» (Q116, merged from the repeat wizard): Расход / Доход / Перевод (to an account or a person, Q120), the sum, the account(s),
 * the category chips with «Ещё», who pays an income, when, the weekend rule, how it is booked, whether the sum differs and
 * the month an income is for. Saves a repeat (`save_automation`), never a scheme.
 */
const props = defineProps<{ automationId: string | null; account?: string | null }>()
const emit = defineEmits<{ saved: [id: string]; close: [] }>()
const { t } = useI18n()
const goal = useRegularGoal({ automationId: () => props.automationId, account: () => props.account }, (id) => emit('saved', id))
const fields = goal.fields
const view = goal.view
const kind = computed(() => fields.value.draft.kind)
const category = computed({ get: () => fields.value.draft.category, set: (value: string) => (fields.value.draft.category = value) })
const nextDates = computed(() => (view.dates.data.value ?? []).slice(0, 3).map((date) => formatDayMonth(date)).join(', '))
const summary = computed(() =>
  [t(`regularPayment.modes.${fields.value.mode}`), nextDates.value && t('regularPayment.next', { dates: nextDates.value })].filter(Boolean).join(' · '),
)
const modes = computed<PickerOption[]>(() =>
  (['self', 'asks', 'remind'] as const).map((value) => ({
    value,
    label: t(`regularPayment.modes.${value}`),
    hint: value === 'asks' ? t('regularPayment.asksHint') : undefined,
  })),
)
function pickKind(value: unknown) {
  const found = TEMPLATE_KINDS.find((entry) => entry === value)
  if (found && found !== kind.value) fields.value.draft = { ...fields.value.draft, kind: found, category: '', toContactId: '' }
}
const removeIt = () => goal.removeIt(() => emit('close'))
defineExpose({ remove: removeIt })
</script>

<template>
  <GoalShell
    v-model:name="goal.name.value"
    form-id="goal-regular"
    :summary="summary"
    :placeholder="goal.autoName.value"
    :saving="goal.save.isPending.value"
    :checkable="false"
    data-goal="regular"
    @save="goal.submit"
  >
    <ToggleGroup
      type="single"
      variant="segmented"
      :spacing="1"
      class="w-full"
      :model-value="kind"
      data-goal-kind
      data-tour="goal-regular-kind"
      @update:model-value="pickKind"
    >
      <ToggleGroupItem v-for="entry in TEMPLATE_KINDS" :key="entry" :value="entry" class="flex-1" :data-kind="entry">
        {{ t(`automationGoals.regular.kind.${entry}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <FormField for="goal-regular-amount" :error="view.form.error('amount')">
      <MoneyInput
        id="goal-regular-amount"
        v-model:amount="fields.draft.amount"
        :currency="goal.currency.value"
        fixed
        size="box"
        :calculator="false"
        :aria-label="t('regularPayment.amount')"
        :invalid="Boolean(view.form.error('amount'))"
      />
    </FormField>
    <FormField v-if="kind !== 'transfer'" :label="t('regularPayment.what')" :error="view.form.error('category')" data-tour="goal-regular-category">
      <CategorySelect v-model="category" creatable :options="goal.categoryChoices.value" :invalid="Boolean(view.form.error('category'))" />
    </FormField>
    <!-- One row style for every line (owner, 29.11): the name on the left, the value and `›` on the right. -->
    <div class="grid grid-cols-[minmax(0,1fr)] divide-y divide-border border-y border-border" data-goal-rows>
      <FormField :error="view.form.error('store')">
        <StoreNodeSelect
          v-model="fields.storeId"
          variant="row"
          :row-label="t(kind === 'topup' ? 'regularPayment.toStore' : 'regularPayment.fromStore')"
          :nodes="view.nodes.value"
          :placeholder="t('regularPayment.pick')"
          data-goal-store
        />
      </FormField>
      <RegularTransferToRow
        v-if="kind === 'transfer'"
        v-model:store="fields.draft.to"
        v-model:contact="fields.draft.toContactId"
        :nodes="view.nodes.value"
        :error="view.form.error('to')"
      />
      <GoalContactRow
        v-if="kind === 'topup'"
        id="goal-regular-contact"
        v-model="fields.draft.contactId"
        :label="t('salaryEmployer.from')"
        :placeholder="t('quickAdd.noContact')"
      />
      <RegularWhenField v-model="fields.when" :error="view.form.error('when')" />
      <OptionPicker
        v-model="fields.workdayShift"
        variant="row"
        :label="t('regularPayment.shiftLabel')"
        :title="t('regularPayment.shiftLabel')"
        :options="view.shiftOptions.value"
      />
      <OptionPicker
        v-if="kind === 'topup'"
        v-model="fields.period"
        variant="row"
        :label="t('regularPayment.periodLabel')"
        :title="t('regularPayment.periodLabel')"
        :placeholder="t('regularPayment.period.none')"
        :options="view.periodOptions.value"
      />
      <OptionPicker
        v-model="fields.mode"
        variant="row"
        :label="t('regularPayment.mode')"
        :title="t('regularPayment.mode')"
        :options="modes"
        data-goal-mode
        data-tour="goal-regular-mode"
      />
      <SwitchRow
        id="goal-regular-varies"
        v-model="fields.varies"
        plain
        class="h-11"
        label-class="text-body font-normal text-muted-foreground"
        :label="t('regularPayment.varies')"
        :info="t('regularPayment.variesHint')"
        :disabled="fields.mode === 'remind'"
      />
      <SwitchRow
        v-if="mandatoryApplies(fields.draft)"
        id="goal-regular-mandatory"
        v-model="fields.mandatory"
        plain
        class="h-11"
        label-class="text-body font-normal text-muted-foreground"
        :label="t('regularPayment.mandatory')"
        :info="t('regularPayment.mandatoryHint')"
        data-goal-mandatory
        data-tour="goal-regular-mandatory"
      />
    </div>
    <RegularDistribution
      v-if="kind === 'topup'"
      :automation="goal.automation.value"
      :draft="goal.draft.value"
      :name="goal.name.value"
      :currency="goal.currency.value"
      :link="goal.linkTemplate"
    />
    <RegularTemplatesLink v-if="kind === 'topup'" />
    <template v-if="goal.automation.value" #after>
      <GoalRunInfo :automation-id="goal.automation.value.id" />
    </template>
  </GoalShell>
</template>
