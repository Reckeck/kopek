<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { AmountInput } from '@/shared/ui/amount-input'
import { FormField } from '@/shared/ui/form-field'
import { OptionPicker } from '@/shared/ui/option-picker'

import type { QuickMore } from '../../lib/quick-more'
import { WITHHELD_KINDS, settleWithheld } from '../../lib/quick-withheld'

/**
 * «Налог удержан» of an income (receipt-tax-cashback M4): the tax the payer withheld before the money arrived. The
 * form's amount is what arrived; type the tax or the gross («начислено») and the other follows, with the rate under
 * them in a line that keeps its height (rule 17). The message of a wrong value stands under the field (rule 13).
 */
const props = defineProps<{ net: string; symbol: string; error?: string }>()
const more = defineModel<QuickMore>({ required: true })
const { t } = useI18n()
const settled = computed(() => settleWithheld(props.net, more.value.withheld))
const byGross = computed(() => more.value.withheld.byGross)
const shownTax = computed(() => (byGross.value ? settled.value.amount : more.value.withheld.amount))
const shownGross = computed(() => (byGross.value ? more.value.withheld.gross : settled.value.gross))
const kinds = computed(() => WITHHELD_KINDS.map((kind) => ({ value: kind, label: t(`withheld.kind.${kind}`) })))

function patch(change: Partial<QuickMore['withheld']>) {
  more.value = { ...more.value, withheld: { ...more.value.withheld, ...change } }
}
</script>

<template>
  <div data-tour="withheld-tax" data-quick-withheld>
    <FormField for="quick-withheld" :label="t('withheld.label')" :info="t('withheld.hint')" :error="props.error">
      <div class="grid gap-2">
        <OptionPicker
          :model-value="more.withheld.kind"
          :options="kinds"
          :title="t('withheld.kindLabel')"
          @update:model-value="patch({ kind: $event as WithheldKind })"
        />
        <div class="grid grid-cols-2 gap-2">
          <div class="grid gap-1">
            <span class="text-xs text-muted-foreground">{{ t('withheld.tax') }}</span>
            <AmountInput
              id="quick-withheld"
              :model-value="shownTax"
              :aria-label="t('withheld.tax')"
              :aria-invalid="Boolean(props.error) || undefined"
              :calculator="false"
              @update:model-value="patch({ amount: String($event), byGross: false })"
            >
              <template #suffix>{{ props.symbol }}</template>
            </AmountInput>
          </div>
          <div class="grid gap-1">
            <span class="text-xs text-muted-foreground">{{ t('withheld.gross') }}</span>
            <AmountInput
              :model-value="shownGross"
              :aria-label="t('withheld.gross')"
              :aria-invalid="Boolean(props.error) || undefined"
              :calculator="false"
              @update:model-value="patch({ gross: String($event), byGross: true })"
            >
              <template #suffix>{{ props.symbol }}</template>
            </AmountInput>
          </div>
        </div>
        <p class="min-h-4 text-xs text-muted-foreground" data-quick-withheld-rate>
          <template v-if="settled.rate">{{ t('withheld.rate', { rate: settled.rate }) }}</template>
        </p>
      </div>
    </FormField>
  </div>
</template>
