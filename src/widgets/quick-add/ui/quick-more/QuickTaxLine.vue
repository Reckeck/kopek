<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'

import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { PURCHASE_TAX_KINDS, type PurchaseTaxDraft } from '../../lib/quick-taxes'

/**
 * One tax line of the receipt: its kind and name, the percent and the amount (typing one fills the other, the line
 * remembers which one was typed), and whether the price already holds it or it comes on top.
 * `shown` is the line with its untyped side filled in; the edits go to `draft`.
 */
const props = defineProps<{ index: number; shown: PurchaseTaxDraft; invalid?: boolean }>()
const draft = defineModel<PurchaseTaxDraft>({ required: true })
const emit = defineEmits<{ remove: [] }>()
const { t } = useI18n()
const BASES: TaxBasis[] = ['included', 'on_top']
const kinds = computed(() => PURCHASE_TAX_KINDS.map((kind) => ({ value: kind, label: t(`purchaseTax.kind.${kind}`) })))

function pickKind(kind: string) {
  draft.value = { ...draft.value, kind: kind as PurchaseTaxKind }
}

function typePercent(percent: string | number) {
  draft.value = { ...draft.value, percent: String(percent), byPercent: true }
}

function typeAmount(amount: string | number) {
  draft.value = { ...draft.value, amount: String(amount), byPercent: false }
}

function pickBasis(basis: unknown) {
  if (basis === 'included' || basis === 'on_top') draft.value = { ...draft.value, basis }
}
</script>

<template>
  <div class="grid gap-2 rounded-lg border border-border p-2" :data-quick-tax-line="props.index">
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
      <OptionPicker :model-value="draft.kind" :options="kinds" :title="t('purchaseTax.kindLabel')" @update:model-value="pickKind" />
      <Input
        v-model="draft.label"
        maxlength="60"
        autocomplete="off"
        :placeholder="t('purchaseTax.name')"
        :aria-label="t('purchaseTax.name')"
      />
      <Button type="button" variant="ghost" size="icon" :aria-label="t('purchaseTax.remove')" @click="emit('remove')">
        <X class="size-4" aria-hidden="true" />
      </Button>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <AmountInput
        :model-value="props.shown.percent"
        :aria-label="t('purchaseTax.percent')"
        :aria-invalid="props.invalid || undefined"
        :placeholder="t('purchaseTax.percent')"
        :calculator="false"
        @update:model-value="typePercent"
      >
        <template #suffix>%</template>
      </AmountInput>
      <AmountInput
        :model-value="props.shown.amount"
        :aria-label="t('purchaseTax.amount')"
        :aria-invalid="props.invalid || undefined"
        :placeholder="t('purchaseTax.amount')"
        :calculator="false"
        @update:model-value="typeAmount"
      />
    </div>
    <ToggleGroup
      type="single"
      variant="outline"
      class="grid w-full grid-cols-2"
      :model-value="draft.basis"
      :aria-label="t('purchaseTax.basisLabel')"
      @update:model-value="pickBasis"
    >
      <ToggleGroupItem v-for="basis in BASES" :key="basis" :value="basis" class="min-h-10 min-w-0 px-2 text-sm">
        {{ t(`purchaseTax.basis.${basis}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
  </div>
</template>
