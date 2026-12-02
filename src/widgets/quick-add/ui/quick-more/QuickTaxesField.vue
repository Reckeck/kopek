<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'

import { type QuickMore, taxBaseOf } from '../../lib/quick-more'
import { type PurchaseTaxDraft, emptyTaxDraft, settleDrafts } from '../../lib/quick-taxes'
import QuickTaxLine from './QuickTaxLine.vue'

/**
 * «Налоги по чеку» of a payment (receipt-tax-cashback M3): VAT, sales tax or a service charge of the receipt, a line
 * each, as a percent or an amount, inside the price or on top. The lines are measured against the receipt amount when
 * there is one, else the paid amount; the message of a wrong line stands under the field (rule 13).
 */
const props = defineProps<{ paid: string; symbol: string; error?: string }>()
const more = defineModel<QuickMore>({ required: true })
const { t } = useI18n()
const base = computed(() => taxBaseOf(more.value, props.paid, props.symbol))
const shown = computed(() => settleDrafts(base.value.total, more.value.taxes, base.value.places))

function change(index: number, draft: PurchaseTaxDraft) {
  more.value = { ...more.value, taxes: more.value.taxes.map((line, at) => (at === index ? draft : line)) }
}

function remove(index: number) {
  more.value = { ...more.value, taxes: more.value.taxes.filter((_line, at) => at !== index) }
}

function add() {
  more.value = { ...more.value, taxes: [...more.value.taxes, emptyTaxDraft()] }
}
</script>

<template>
  <div data-tour="purchase-tax" data-quick-taxes>
    <FormField for="quick-taxes" :label="t('purchaseTax.label')" :info="t('purchaseTax.hint')" :error="props.error">
      <div class="grid gap-2">
        <QuickTaxLine
          v-for="(line, index) in more.taxes"
          :key="index"
          :model-value="line"
          :shown="shown[index]"
          :index="index"
          :invalid="Boolean(props.error) || undefined"
          @update:model-value="change(index, $event)"
          @remove="remove(index)"
        />
        <Button id="quick-taxes" type="button" variant="outline" class="justify-start gap-2" @click="add">
          <Plus class="size-4" aria-hidden="true" />
          {{ t('purchaseTax.add') }}
        </Button>
      </div>
    </FormField>
  </div>
</template>
