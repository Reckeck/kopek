<script setup lang="ts">
import { computed, inject, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'

import { Money, MoneyInput } from '@/entities/currency'
import { type ProductPick, ProductNameInput } from '@/entities/product'
import { formatPct } from '@/shared/lib/format'
import type { PadKey } from '@/shared/lib/keypad-text'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Scroller } from '@/shared/ui/scroller'

import { isForeignPayment } from '../../lib/foreign-charge'
import { MAX_ITEM_TITLE, conversionLoss, itemsRest, itemsSum } from '../../lib/purchase-items'
import { lineOfPick, lineOfTyping } from '../../lib/purchase-items-fill'
import type { QuickFormState } from '../../lib/quick-form'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'
import QuickItemsTypical from './QuickItemsTypical.vue'

/**
 * «Что купили» of an expense (purchase-items W1.3–W1.5): a price per line and an optional name, one currency for all
 * (the first line's segment). Enter adds a line, the phone's keypad types into the active price. Under the lines the
 * total and one line of the same height (rule 17): the loss on the conversion, a gain, the estimate of the charge or
 * that the day has no rate. More than two lines scroll on a phone, so the keypad and the save stay in view. The name
 * comes first and picks from the product directory (W2.2): a pick fills the price and, for a product bought by a count,
 * the quantity; Tab goes on to the price. Typical purchases sit under the lines (W2.3).
 */
const props = withDefaults(defineProps<{ error?: string; keypad?: boolean }>(), { error: undefined, keypad: true })
const emit = defineEmits<{ activate: [] }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
const foreign = inject(QUICK_FOREIGN)
const items = foreign?.items

const fields = ref<({ press: (key: PadKey) => void } | null)[]>([])
const active = ref(0)
const code = computed({
  get: () => items?.code.value ?? '',
  set: (next: string) => {
    if (items) items.code.value = next
  },
})
const sum = computed(() => itemsSum(form.value.items))
const rest = computed(() => itemsRest(form.value))
const priced = computed(() => isForeignPayment(form.value))

/** The one line under the total: what the conversion cost, or why it is not known yet. */
const note = computed(() => {
  if (!priced.value || !foreign || !sum.value) return null
  const rate = foreign.rate.value
  if (!rate) return { key: 'quickItems.noRate' }
  if (!form.value.chargedOwn) {
    const proposal = foreign.proposal.value
    return proposal ? { key: 'quickItems.estimate', amount: proposal, currency: foreign.chargeCode.value } : null
  }
  const loss = conversionLoss(form.value.amount, form.value.charged, rate)
  if (!loss) return null
  return {
    key: loss.gain ? 'quickItems.gain' : 'quickItems.loss',
    amount: loss.amount.replace(/^-/, ''),
    currency: code.value,
    percent: formatPct(loss.percent.replace(/^-/, ''), { decimals: 1 }),
  }
})

async function focus(index: number) {
  active.value = index
  await nextTick()
  document.getElementById(`quick-item-${index}`)?.focus()
}
/** Enter adds a line and goes on in the same column: from a price to the next price, from a name to the next name. */
async function addLine(from: 'price' | 'name' = 'price') {
  items?.add()
  if (from === 'price') return focus(form.value.items.length - 1)
  active.value = form.value.items.length - 1
  await nextTick()
  document.getElementById(`quick-item-name-${active.value}`)?.focus()
}
function picked(index: number, pick: ProductPick) {
  const line = form.value.items[index]
  if (line) form.value.items[index] = lineOfPick(line, pick)
}
function typed(index: number) {
  const line = form.value.items[index]
  if (line?.productId) form.value.items[index] = lineOfTyping(line, line.title)
}
const category = computed(() => form.value.categories[0] || undefined)
function remove(index: number) {
  items?.remove(index)
  active.value = Math.max(0, Math.min(active.value, form.value.items.length - 1))
}
defineExpose({ press: (key: PadKey) => fields.value[active.value]?.press(key), focus })
</script>

<template>
  <section class="grid" :class="phone ? 'gap-1' : 'gap-2'" data-quick-items @focusin="emit('activate')" @pointerdown="emit('activate')">
    <Scroller :class="phone && form.items.length > 2 ? 'max-h-22' : undefined" class="[scrollbar-gutter:stable]">
      <div class="grid gap-2">
        <div
          v-for="(item, index) in form.items"
          :key="index"
          class="flex min-w-0 items-center gap-2"
          data-quick-item
        >
          <div class="min-w-0 flex-1" data-tour="quick-items-name" @focusin="active = index">
            <ProductNameInput
              :id="`quick-item-name-${index}`"
              v-model:title="item.title"
              :currency="code"
              :category-id="category"
              :maxlength="MAX_ITEM_TITLE"
              :placeholder="t('quickItems.name')"
              :aria-label="t('quickItems.name')"
              data-quick-item-title
              @pick="picked(index, $event)"
              @typed="typed(index)"
              @enter="addLine('name')"
            />
          </div>
          <Input
            v-if="item.quantity !== undefined"
            v-model="item.quantity"
            class="w-12 shrink-0 text-right tabular-nums md:w-16"
            inputmode="decimal"
            autocomplete="off"
            :placeholder="t('quickItems.quantity')"
            :aria-label="t('quickItems.quantity')"
            data-quick-item-quantity
          />
          <MoneyInput
            :id="`quick-item-${index}`"
            :ref="(el) => (fields[index] = el as never)"
            v-model:amount="item.price"
            v-model:currency="code"
            class="w-36 shrink-0 md:w-40"
            :keypad="props.keypad"
            :calculator="false"
            :fixed="index > 0 || items?.fixed.value"
            :preferred="foreign?.amountPreferred.value"
            :kinds="['fiat', 'crypto']"
            :placeholder="t('quickItems.price')"
            :invalid="Boolean(props.error) && !(Number(item.price) > 0)"
            :aria-label="t('quickItems.price')"
            data-quick-item-price
            @focusin="active = index"
            @pointerdown="active = index"
            @keydown.enter.exact.prevent.stop="addLine()"
          />
          <Button type="button" variant="ghost" size="icon" class="shrink-0" :aria-label="t('quickItems.remove')" data-quick-item-remove @click="remove(index)">
            <X class="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </Scroller>
    <QuickItemsTypical v-model:form="form" v-model:code="code" />
    <div class="flex min-h-10 items-center justify-between gap-3">
      <Button type="button" variant="ghost" size="sm" class="gap-1.5 px-2" data-quick-item-add @click="addLine()">
        <Plus class="size-4" aria-hidden="true" />{{ t('quickItems.add') }}
      </Button>
      <p class="min-w-0 truncate text-right text-sm tabular-nums" data-quick-items-total>
        <i18n-t v-if="sum" keypath="quickItems.total" tag="span"><template #amount><Money :amount="sum" :currency="code" /></template></i18n-t>
        <span v-if="rest" class="text-muted-foreground">
          · <i18n-t keypath="quickItems.rest" tag="span"><template #amount><Money :amount="rest" :currency="code" /></template></i18n-t>
        </span>
      </p>
    </div>
    <p
      class="min-h-4 truncate text-xs leading-4"
      :class="props.error ? 'text-destructive' : 'text-muted-foreground'"
      :role="props.error ? 'alert' : undefined"
      data-quick-items-note
    >
      <template v-if="props.error">{{ props.error }}</template>
      <i18n-t v-else-if="note?.amount" :keypath="note.key" tag="span">
        <template #amount><Money :amount="note.amount" :currency="note.currency ?? ''" /></template>
        <template #percent>{{ note.percent }}</template>
      </i18n-t>
      <template v-else-if="note">{{ t(note.key) }}</template>
    </p>
  </section>
</template>
