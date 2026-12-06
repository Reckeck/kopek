<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import BudgetSettings from './BudgetSettings.vue'
import FixedCosts from './FixedCosts.vue'
import { call } from '@/shared/api/ipc'
import { useAreas } from '@/shared/lib/areas'
import { FormDialog } from '@/shared/ui/form-dialog'

import { settingsPartShown } from '../lib/settings-parts'
import { usePlanDraft } from '../model/use-plan-draft'
import PlanPreview from './plan/PlanPreview.vue'
import PlanCarryOver from './PlanCarryOver.vue'
import PlanRegularLines from './PlanRegularLines.vue'
import PlanSetAside from './PlanSetAside.vue'

/**
 * «План месяца» as a draft (budget rework W4, D5): a wide dialog with margins on a desktop, a full-height sheet on a
 * phone. On the left what the user sets — the income, the mandatory payments, the share put aside, what the month's
 * remainder does; on the right (a pinned summary on a phone) what it gives — the balance of the everyday accounts by
 * day with its lowest point, and the income's split was → will be. Nothing is stored until «Применить»; «Отмена» and
 * «×» drop the draft.
 */
const props = defineProps<{ month: string }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const areas = useAreas()
const plan = usePlanDraft(open)
const utilities = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items'), enabled: open })
const hasBills = computed(() => (utilities.data.value ?? []).some((item) => item.active))
const showCarry = computed(() =>
  settingsPartShown('carry', { advanced: areas.on.value.advanced, hasBills: false, hasFund: false, hasEnvelopes: false }),
)
/** Phone: the summary stays pinned while it is two lines; opened to the chart it scrolls with the form. */
const expanded = ref(false)
const SECTION = 'pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase'
</script>

<template>
  <FormDialog
    v-model:open="open"
    size="wide"
    overlay="budget-plan"
    form-id="month-plan-form"
    with-cancel
    :title="t('budgetSheets.plan.title')"
    :description="t('budgetSheets.plan.lead')"
    :submit-label="t('budgetSheets.plan.apply')"
    :pending="plan.apply.isPending.value"
    @submit="plan.submit($event)"
  >
    <div class="grid min-w-0 gap-5 md:grid-cols-2 md:gap-8" data-budget-plan :data-month="props.month" :data-dirty="plan.dirty.value || undefined">
      <div
        class="order-first min-w-0 max-md:bg-card md:sticky md:top-0 md:order-last md:self-start"
        :class="!expanded && 'max-md:sticky max-md:-top-3 max-md:z-10 max-md:-mt-3 max-md:pt-3 max-md:pb-2'"
      >
        <PlanPreview
          v-model:store-id="plan.storeId.value"
          v-model:expanded="expanded"
          :preview="plan.preview.data.value"
          :loading="plan.preview.isPending.value"
          :error="plan.preview.error.value"
          @retry="plan.preview.refetch()"
        />
      </div>
      <div class="grid min-w-0 content-start gap-5">
        <section>
          <h3 :class="SECTION">{{ t('budgetSheets.plan.income') }}</h3>
          <PlanRegularLines flow="income" :empty-text="t('budgetSheets.plan.incomeNone')" />
        </section>
        <section>
          <h3 :class="SECTION">{{ t('budgetSheets.plan.fixedTitle') }}</h3>
          <PlanRegularLines flow="expense" :empty-text="t('budgetSheets.plan.fixedNone')" />
          <FixedCosts v-if="hasBills" class="mt-2" />
        </section>
        <section>
          <h3 :class="SECTION">{{ t('budgetSheets.plan.setAside') }}</h3>
          <PlanSetAside
            v-model:percent="plan.fields.percent"
            v-model:rule="plan.fields.rule"
            :error="plan.form.error('percent')"
            :rule-error="plan.form.error('rule')"
          />
        </section>
        <section v-if="showCarry" data-plan-carry>
          <h3 :class="SECTION">{{ t('budgetSheets.plan.leftover') }}</h3>
          <PlanCarryOver v-model="plan.fields.carry" />
        </section>
        <section>
          <h3 :class="SECTION">{{ t('budgetSheets.plan.moreTitle') }}</h3>
          <BudgetSettings
            v-model:manual-income="plan.fields.manualIncome"
            v-model:manual-expenses="plan.fields.manualExpenses"
            v-model:mode="plan.fields.mode"
            v-model:timezone="plan.fields.timezone"
            :income-error="plan.form.error('manualIncome')"
            :expenses-error="plan.form.error('manualExpenses')"
          />
        </section>
      </div>
    </div>
  </FormDialog>
</template>
