<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Percent, X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'

import { itemsSum } from '../../lib/purchase-items'
import { receiptDiscount } from '../../lib/purchase-items-discount'
import type { QuickFormState } from '../../lib/quick-form'
import QuickDiscountInput from './QuickDiscountInput.vue'

/**
 * «Скидка на чек» under the lines (item-discount): rare, so a quiet button opens it; once typed it stays, «×» clears it.
 * It comes off the sum of the lines, split over them by what each paid.
 */
const props = defineProps<{ code: string }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const open = ref(Boolean(form.value.itemsDiscount))
const amount = computed({
  get: () => form.value.itemsDiscount ?? '',
  set: (next: string) => (form.value.itemsDiscount = next),
})
const pct = computed({
  get: () => form.value.itemsDiscountPct ?? false,
  set: (next: boolean) => (form.value.itemsDiscountPct = next),
})
const off = computed(() => receiptDiscount(form.value, itemsSum(form.value.items)))
const invalid = computed(() => off.value === null || (off.value !== '' && Number(off.value) > Number(itemsSum(form.value.items))))

async function show() {
  open.value = true
  await nextTick()
  document.querySelector<HTMLInputElement>('#quick-items-discount')?.focus()
}
function clear() {
  form.value.itemsDiscount = ''
  form.value.itemsDiscountPct = false
  open.value = false
}
</script>

<template>
  <FormField v-if="open" for="quick-items-discount" :label="t('quickItems.discount.receipt')" data-quick-items-discount>
    <div class="flex min-w-0 items-center gap-1">
      <QuickDiscountInput
        id="quick-items-discount"
        v-model:amount="amount"
        v-model:pct="pct"
        class="min-w-0 flex-1"
        :code="props.code"
        :label="t('quickItems.discount.receipt')"
        :invalid="invalid"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="-mr-3 shrink-0 text-muted-foreground"
        :aria-label="t('quickItems.discount.remove')"
        data-quick-items-discount-remove
        @click="clear"
      >
        <X class="size-4" aria-hidden="true" />
      </Button>
    </div>
  </FormField>
  <Button
    v-else
    type="button"
    variant="ghost"
    size="sm"
    class="-mt-1 justify-self-start text-muted-foreground"
    data-quick-items-discount-open
    @click="show"
  >
    <Percent class="size-4" aria-hidden="true" />{{ t('quickItems.discount.receiptAdd') }}
  </Button>
</template>
