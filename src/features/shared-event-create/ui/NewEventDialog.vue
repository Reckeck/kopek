<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

import { CurrencyPicker, currencyName as nameOfCurrency } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { currencySymbol } from '@/shared/lib/format'
import { activeLocale } from '@/shared/lib/locale'
import { Button } from '@/shared/ui/button'
import { DateRangePicker } from '@/shared/ui/date-range-picker'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { OptionPicker } from '@/shared/ui/option-picker'

import { useCreateEvent } from '../model/use-create-event'
import { ROUNDING_STEPS, useNewEvent } from '../model/use-new-event'
import EventPeopleChips from './EventPeopleChips.vue'

/**
 * «Новое событие» (phone 850259 — a sheet over «Люди», desktop 1011619 — a dialog): the title, «Даты ›», the people,
 * «Валюта ›», «Округлять доли ›», «Кто ведёт ›», «Категория расходов ›» and «Создать», which opens the new event.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const router = useRouter()
const draft = useNewEvent(open)
const categories = useCategories(open)

const steps = computed(() =>
  ROUNDING_STEPS.map((step) => ({
    value: step,
    label: step === '0.01' ? t('eventScreen.new.stepCents') : t('eventScreen.new.step', { step, symbol: currencySymbol(draft.currency.value) }),
  })),
)
const categoryChoices = computed(() => categoryOptions(categories.data.value, t, ['daily', 'fixed']).map(({ value, label }) => ({ value, label })))
const currencyName = computed(() => {
  const code = draft.currency.value
  if (!code) return ''
  const name = nameOfCurrency(code, activeLocale.value)
  return `${currencySymbol(code)} ${name ? name.charAt(0).toLocaleUpperCase() + name.slice(1) : code.toUpperCase()}`
})
const create = useCreateEvent((view) => {
  open.value = false
  void router.push({ name: 'money-together-event', params: { id: view.event.id } })
})
const submit = (event: Event) => draft.form.submit(() => create.mutate(draft.toDraft()), event)
const ROW = 'h-auto w-full justify-between gap-3 rounded-none px-0 py-3 font-normal hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent'
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="event-new" :title="t('eventScreen.new.title')">
    <form id="event-new-form" class="grid gap-1" data-event-new @submit.prevent="submit">
      <FormField for="event-new-title" :label="t('eventScreen.new.name')" required :error="draft.form.error('title')">
        <Input id="event-new-title" v-model="draft.title.value" class="h-12 text-base" autocomplete="off" :placeholder="t('eventScreen.new.namePlaceholder')" />
      </FormField>
      <DateRangePicker v-model="draft.dates.value" range :row-label="t('eventScreen.new.dates')" :placeholder="t('eventScreen.new.noDates')" class="border-b border-border" />
      <div class="grid gap-2 py-3">
        <Label>{{ t('eventScreen.new.people') }}</Label>
        <EventPeopleChips :draft="draft" />
      </div>
      <CurrencyPicker v-model="draft.currency.value" label="" :kinds="['fiat']" :error="draft.form.error('currency')">
        <template #trigger>
          <Button type="button" variant="ghost" :class="[ROW, 'border-b border-border']" data-event-currency>
            <span class="shrink-0 text-body text-muted-foreground">{{ t('eventScreen.new.currency') }}</span>
            <span class="ml-auto min-w-0 truncate text-right text-body font-medium">{{ currencyName }}</span>
            <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
          </Button>
        </template>
      </CurrencyPicker>
      <OptionPicker
        v-model="draft.step.value"
        variant="row"
        :label="t('eventScreen.new.rounding')"
        :title="t('eventScreen.new.rounding')"
        :options="steps"
        class="border-b border-border"
      />
      <OptionPicker
        v-model="draft.organizer.value"
        variant="row"
        :label="t('eventScreen.new.organizer')"
        :title="t('eventScreen.new.organizer')"
        :options="draft.organizers.value"
        class="border-b border-border"
      />
      <OptionPicker
        v-model="draft.category.value"
        variant="row"
        :label="t('eventScreen.new.category')"
        :title="t('eventScreen.new.category')"
        :placeholder="t('eventScreen.new.noCategory')"
        :options="categoryChoices"
      />
      <Button type="submit" class="mt-2 h-11 w-full text-base" :loading="create.isPending.value" data-event-create>{{ t('eventScreen.new.create') }}</Button>
    </form>
  </Dialog>
</template>
