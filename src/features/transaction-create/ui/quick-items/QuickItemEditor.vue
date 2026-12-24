<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Percent } from 'lucide-vue-next'

import { Money, MoneyInput } from '@/entities/currency'
import { needsQuantity, useProducts } from '@/entities/product'
import { decimalMark } from '@/shared/lib/decimal-mark'
import type { PadKey } from '@/shared/lib/keypad-text'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { KeypadAmount } from '@/shared/ui/keypad-amount'

import type { QuickItem } from '../../lib/purchase-items'
import { lineDiscount } from '../../lib/purchase-items-discount'
import { unitPrice } from '../../lib/purchase-items-fill'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'
import QuickDiscountInput from './QuickDiscountInput.vue'

/**
 * One line of «Что купили» (purchase-items W4.4): the product (a tap changes it), how much with its unit and what was
 * paid for all of it, filled from last time. Every key goes straight into the line, so leaving loses nothing. A phone
 * types with the form's keypad. The currency is the one of all lines; changing it here changes them all.
 */
const props = defineProps<{ error?: string }>()
const item = defineModel<QuickItem>('item', { required: true })
const emit = defineEmits<{ rename: []; done: [] }>()
const { t } = useI18n()
const foreign = inject(QUICK_FOREIGN)
const items = foreign?.items
const code = computed({
  get: () => items?.code.value ?? '',
  set: (next: string) => {
    if (items) items.code.value = next
  },
})
const products = useProducts()
const unit = computed(() => products.data.value?.find((product) => product.id === item.value.productId)?.unit ?? '')
const quantity = computed({
  get: () => item.value.quantity ?? '',
  set: (next: string) => (item.value.quantity = next),
})
const each = computed(() => unitPrice(item.value))
const lacking = computed(() => needsQuantity(unit.value) && !(Number(quantity.value) > 0))

const discount = computed({
  get: () => item.value.discount ?? '',
  set: (next: string) => (item.value.discount = next),
})
const discountPct = computed({
  get: () => item.value.discountPct ?? false,
  set: (next: boolean) => (item.value.discountPct = next),
})
/** «Скидка» is rare: the field shows once asked for, or when the line has one. */
const discountOpen = ref(Boolean(item.value.discount))
const discountOff = computed(() => lineDiscount(item.value))

type Target = 'quantity' | 'price' | 'discount'
const typing = ref<Target>('price')
const fields = ref<Record<Target, { press: (key: PadKey) => void } | null>>({ quantity: null, price: null, discount: null })
async function openDiscount() {
  discountOpen.value = true
  typing.value = 'discount'
  await nextTick()
  document.querySelector<HTMLInputElement>('#quick-item-discount')?.focus()
}
const press = (key: PadKey) => fields.value[typing.value]?.press(key)
/** A product sold by weight without its quantity starts there, any other line at the price. */
onMounted(async () => {
  typing.value = lacking.value ? 'quantity' : 'price'
  await nextTick()
  const field = document.querySelector<HTMLInputElement>(`#quick-item-${typing.value}`)
  field?.focus()
  field?.select()
})
</script>

<template>
  <fieldset class="m-0 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-0 p-0" data-quick-item-editor @keydown.enter.exact.prevent="emit('done')">
    <FormField for="quick-item-name" :label="t('quickItems.name')">
      <Button id="quick-item-name" type="button" variant="field" data-quick-item-name @click="emit('rename')" @keydown.enter.stop>
        <span class="truncate" :class="!item.title && 'text-muted-foreground'">{{ item.title || t('quickItems.pickName') }}</span>
        <ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" />
      </Button>
    </FormField>
    <div class="grid grid-cols-[2fr_3fr] gap-3">
      <FormField for="quick-item-quantity" :label="t('quickItems.quantity')">
        <KeypadAmount
          id="quick-item-quantity"
          :ref="(el) => (fields.quantity = el as never)"
          v-model="quantity"
          size="default"
          :aria-label="t('quickItems.quantity')"
          placeholder="1"
          data-quick-item-quantity
          @focusin="typing = 'quantity'"
        >
          <template v-if="unit" #suffix><span class="shrink-0 pr-3 text-sm text-muted-foreground">{{ unit }}</span></template>
        </KeypadAmount>
      </FormField>
      <FormField for="quick-item-price" :label="t('quickItems.paid')" required>
        <MoneyInput
          id="quick-item-price"
          :ref="(el) => (fields.price = el as never)"
          v-model:amount="item.price"
          v-model:currency="code"
          keypad
          :calculator="false"
          :fixed="items?.fixed.value"
          :preferred="foreign?.amountPreferred.value"
          :kinds="['fiat', 'crypto']"
          :invalid="Boolean(props.error) && !(Number(item.price) > 0)"
          :aria-label="t('quickItems.paid')"
          @focusin="typing = 'price'"
        />
      </FormField>
    </div>
    <FormField v-if="discountOpen" for="quick-item-discount" :label="t('quickItems.discount.line')">
      <QuickDiscountInput
        id="quick-item-discount"
        :ref="(el) => (fields.discount = el as never)"
        v-model:amount="discount"
        v-model:pct="discountPct"
        :code="code"
        keypad
        :label="t('quickItems.discount.line')"
        :invalid="Boolean(props.error) && Boolean(discount) && !discountOff"
        data-quick-item-discount
        @focusin="typing = 'discount'"
      />
    </FormField>
    <!-- One line of a fixed height, so the keypad stays put while the unit price comes and goes (rule 17). -->
    <p class="min-h-4 truncate text-xs leading-4 text-muted-foreground tabular-nums" data-quick-item-each>
      <template v-if="lacking">{{ t('quickItems.quantityHint') }}</template>
      <i18n-t v-else-if="each" :keypath="unit ? 'quickItems.eachUnit' : 'quickItems.each'" tag="span">
        <template #amount><Money :amount="each" :currency="code" /></template>
        <template #unit>{{ unit }}</template>
      </i18n-t>
    </p>
    <Button
      v-if="!discountOpen"
      type="button"
      variant="ghost"
      size="sm"
      class="-mt-2 justify-self-start text-muted-foreground"
      data-quick-item-discount-open
      @click="openDiscount"
    >
      <Percent class="size-4" aria-hidden="true" />{{ t('quickItems.discount.add') }}
    </Button>
    <AmountKeypad
      :decimal-mark="decimalMark()"
      @digit="press({ kind: 'digit', value: $event })"
      @decimal="press({ kind: 'decimal' })"
      @backspace="press({ kind: 'backspace' })"
      @operator="press({ kind: 'operator', value: $event })"
    />
  </fieldset>
</template>
