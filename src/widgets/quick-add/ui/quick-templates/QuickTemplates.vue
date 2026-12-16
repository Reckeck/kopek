<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Settings2 } from 'lucide-vue-next'

import { periodLabel } from '@/entities/operation-period'
import { templatesOfKind, useOperationTemplates } from '@/entities/operation-template'
import { TemplatesDialog } from '@/features/operation-template-edit'
import { followTemplatePeriod, type QuickFormState } from '@/features/transaction-create'
import { localDay } from '@/shared/lib/datetime'
import { Button } from '@/shared/ui/button'

import { useTemplatePeriods } from '../../model/use-template-periods'

/**
 * The templates of the kind as chips (board «Income — from template — Phone»: «Аванс · за 1–15 ноя»), «Шаблоны» last
 * (BQ11: managing them lives here). A tap fills the form — category, account, amount, note and the rule's period — and
 * marks it as made from the template, so the save goes through `create_transaction_from_template` (B14).
 */
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const templates = useOperationTemplates()
const shown = computed(() => templatesOfKind(templates.data.value, form.value.kind))
const moneyDate = computed(() => (form.value.timestamp ? form.value.timestamp.slice(0, 10) : localDay()))
const periods = useTemplatePeriods(shown, moneyDate)
const managing = ref(false)
// A new money date gives the picked template's rule a new period (the chip follows unless the user chose one).
watch(periods, (byId) => {
  const id = form.value.template?.id
  const moved = id ? followTemplatePeriod(form.value, byId.get(id)) : null
  if (moved) form.value = moved
})

const chipLabel = (template: OperationTemplate) => {
  const period = periods.value.get(template.id)
  return period ? `${template.name} · ${periodLabel(period, t, moneyDate.value)}` : template.name
}
const CHIP = 'gap-1.5 rounded-full px-3 text-sm font-normal'

function pick(template: OperationTemplate) {
  const period = periods.value.get(template.id) ?? null
  form.value = {
    ...form.value,
    categories: [...template.categories],
    storeId: template.store_id ?? form.value.storeId,
    amount: template.amount ?? form.value.amount,
    amountFromItems: !template.amount && form.value.amountFromItems,
    note: template.comment || form.value.note,
    contactId: template.contact_id ?? '',
    assetCode: '',
    // A rule of its own wins over the category's; without one the category's rule fills the chip as usual.
    period,
    periodOwn: Boolean(template.period_rule),
    spread: null,
    template: { id: template.id, categories: [...template.categories], period, contactId: template.contact_id ?? '' },
  }
}
</script>

<template>
  <div class="flex flex-wrap gap-2" data-quick-templates data-tour="quick-templates">
    <Button
      v-for="template in shown"
      :key="template.id"
      type="button"
      :variant="form.template?.id === template.id ? 'default' : 'outline'"
      :class="[CHIP, form.template?.id === template.id ? '' : 'bg-card text-foreground']"
      :aria-pressed="form.template?.id === template.id"
      :data-template-chip="template.name"
      @click="pick(template)"
    >
      {{ chipLabel(template) }}
    </Button>
    <Button type="button" variant="outline" :class="[CHIP, 'border-dashed bg-card text-muted-foreground']" data-templates-manage @click="managing = true">
      <Settings2 class="size-4" aria-hidden="true" />{{ t(shown.length ? 'templates.manage' : 'templates.title') }}
    </Button>
    <TemplatesDialog
      v-model:open="managing"
      :kind="form.kind === 'topup' ? 'income' : 'expense'"
      :start="{ storeId: form.storeId, categories: form.categories }"
    />
  </div>
</template>
