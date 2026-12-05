<script setup lang="ts">
import { toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { AmountInput } from '@/shared/ui/amount-input'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Switch } from '@/shared/ui/switch'

import { useRentMove } from '../model/use-rent-move'

/**
 * «Переезд в другой номер»: the same company, another room. The old room ends the day before, the new one starts on the
 * move date; what was paid ahead for the old room's unused days (by the company's formula, shown and editable) comes off
 * the new room's first payment, and the deposit moves with a difference only. «Ввести вручную» types the credit itself.
 */
const props = defineProps<{ item: UtilityItem | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const state = useRentMove(toRef(props, 'item'), open)
const { terms, moveDate, newName, amount, dueDay, deposit, contractTo, manual, credit, formula, preview, form, save } = state
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="rent-move"
    :title="t('rentMove.title', { name: props.item?.name ?? '' })"
    :description="t('rentMove.description')"
    form-id="rent-move-form"
    :submit-label="t('rentMove.save')"
    :pending="save.isPending.value"
    data-rent-move-dialog
    @submit="form.submit(save.mutate, $event)"
  >
    <FormField for="rent-move-date" :label="t('rentMove.date')" required :error="form.error('moveDate')">
      <DateTimePicker id="rent-move-date" v-model="moveDate" mode="date" required :invalid="Boolean(form.error('moveDate'))" />
    </FormField>
    <FormField for="rent-move-name" :label="t('rentMove.name')" required :error="form.error('newName')">
      <Input id="rent-move-name" v-model="newName" autocomplete="off" :placeholder="t('rentMove.namePlaceholder')" data-rent-move-name />
    </FormField>
    <FormField for="rent-move-amount" :label="t('rentMove.amount')" required :error="form.error('amount')">
      <AmountInput id="rent-move-amount" v-model="amount" :calculator="false">
        <template #suffix>{{ (props.item?.currency ?? '').toUpperCase() }}</template>
      </AmountInput>
    </FormField>
    <FormField for="rent-move-due" :label="t('rentMove.dueDay')" required>
      <DayOfMonthPicker id="rent-move-due" v-model="dueDay" :title="t('rentMove.dueDay')" />
    </FormField>
    <FormField for="rent-move-deposit" :label="t('rentMove.deposit')" :error="form.error('deposit')" :hint="t('rentMove.depositHint')">
      <AmountInput id="rent-move-deposit" v-model="deposit" :calculator="false">
        <template #suffix>{{ (props.item?.currency ?? '').toUpperCase() }}</template>
      </AmountInput>
    </FormField>
    <FormField for="rent-move-to" :label="t('rentMove.contractTo')" :error="form.error('contractTo')">
      <DateTimePicker id="rent-move-to" v-model="contractTo" mode="date" :placeholder="t('rentContract.notSet')" :invalid="Boolean(form.error('contractTo'))" />
    </FormField>

    <section class="grid gap-3 rounded-lg border border-border p-3" data-rent-move-credit>
      <div class="flex items-center justify-between gap-3">
        <span class="text-body">{{ t('rentMove.credit') }}</span>
        <b class="tabular-nums" data-rent-move-credit-value>
          <Money :amount="preview?.credit ?? '0'" :currency="props.item?.currency ?? ''" :decimals="2" />
        </b>
      </div>
      <p v-if="preview" class="text-sm text-muted-foreground" data-rent-move-credit-note>
        <template v-if="Number(preview.paid) > 0">
          {{ t('rentMove.creditNote', { left: preview.days_left, total: preview.days_in_month }) }}
        </template>
        <template v-else>{{ t('rentMove.nothingPaid') }}</template>
      </p>
      <Label for="rent-move-manual" class="flex min-h-11 cursor-pointer items-center justify-between gap-3">
        <span class="text-body font-normal">{{ t('rentMove.manual') }}</span>
        <Switch id="rent-move-manual" v-model="manual" data-rent-move-manual />
      </Label>
      <FormField v-if="manual" for="rent-move-credit" :label="t('rentMove.creditTyped')" :error="form.error('credit')">
        <AmountInput id="rent-move-credit" v-model="credit" :calculator="false" />
      </FormField>
      <FormField for="rent-move-formula" :label="t('rentMove.formula')" :error="form.error('formula')" :hint="t('rentMove.formulaHint')">
        <Input
          id="rent-move-formula"
          v-model="formula"
          autocomplete="off"
          spellcheck="false"
          :placeholder="preview?.formula ?? 'amount / days_in_month * days_left'"
          data-rent-move-formula
        />
      </FormField>
      <div v-if="preview" class="flex items-center justify-between gap-3 text-sm" data-rent-move-first>
        <span class="text-muted-foreground">{{ t('rentMove.firstPayment') }}</span>
        <b class="tabular-nums"><Money :amount="preview.first_payment" :currency="props.item?.currency ?? ''" :decimals="2" /></b>
      </div>
      <p v-if="terms && !terms.contact_id" class="text-sm text-muted-foreground">{{ t('rentMove.noCompany') }}</p>
    </section>
  </FormDialog>
</template>
