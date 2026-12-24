<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { needsQuantity, useProducts } from '@/entities/product'
import { formatQuantity } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { PICKER_ROW } from '@/shared/ui/interactive'

import type { QuickItem } from '../../lib/purchase-items'
import { lineDiscount, linePaid } from '../../lib/purchase-items-discount'
import { unitPrice } from '../../lib/purchase-items-fill'
import type { QuickFormState } from '../../lib/quick-form'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'
import QuickItemsDiscount from './QuickItemsDiscount.vue'
import QuickItemsTotal from './QuickItemsTotal.vue'
import QuickItemsTypical from './QuickItemsTypical.vue'

/**
 * The bought lines in their window (purchase-items W4.2): the name, under it how much and what one costs, the sum on the
 * right; a tap edits the line, «×» removes it. «Добавить товар» and the typical purchases follow, then the total.
 */
const props = defineProps<{ error?: string }>()
const form = defineModel<QuickFormState>('form', { required: true })
const emit = defineEmits<{ add: []; edit: [index: number] }>()
const { t } = useI18n()
const items = inject(QUICK_FOREIGN)?.items
const code = computed({
  get: () => items?.code.value ?? '',
  set: (next: string) => {
    if (items) items.code.value = next
  },
})
const products = useProducts()
const units = computed(() => new Map(products.data.value?.map((product) => [product.id, product.unit])))
const unitOf = (item: QuickItem) => units.value.get(item.productId ?? '')
const howMuch = (item: QuickItem) => {
  const unit = unitOf(item)
  if (Number(item.quantity) > 0) return `${formatQuantity(item.quantity)}${unit ? ` ${unit}` : ''}`
  return needsQuantity(unit) ? t('quickItems.withoutQuantity') : ''
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-3" data-quick-items>
    <ul v-if="form.items.length" class="-mt-2 grid divide-y divide-border">
      <li v-for="(item, index) in form.items" :key="index" class="flex items-center gap-1" data-quick-item>
        <Button
          type="button"
          variant="row"
          class="min-w-0 flex-1"
          :class="[PICKER_ROW, 'min-h-14 py-2']"
          data-quick-item-edit
          @click="emit('edit', index)"
        >
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-sm font-medium" :class="!item.title && 'text-muted-foreground'" data-quick-item-title>
              {{ item.title || t('quickItems.unnamed') }}
            </span>
            <span v-if="howMuch(item)" class="truncate text-xs text-muted-foreground tabular-nums" data-quick-item-detail>
              {{ howMuch(item) }}<template v-if="unitPrice(item)"> × <Money :amount="unitPrice(item)" :currency="code" /></template>
            </span>
          </span>
          <span class="grid shrink-0 text-right text-sm font-medium tabular-nums" data-quick-item-sum>
            <Money v-if="Number(item.price) > 0" :amount="linePaid(item) ?? item.price" :currency="code" />
            <span v-else class="text-destructive">{{ t('quickItems.noPrice') }}</span>
            <s v-if="lineDiscount(item)" class="text-xs font-normal text-muted-foreground" data-quick-item-full-price>
              <Money :amount="item.price" :currency="code" />
            </s>
          </span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="-mr-3 shrink-0 text-muted-foreground"
          :aria-label="t('quickItems.removeNamed', { name: item.title || t('quickItems.unnamed') })"
          data-quick-item-remove
          @click="items?.remove(index)"
        >
          <X class="size-4" aria-hidden="true" />
        </Button>
      </li>
    </ul>
    <p v-else class="py-2 text-sm text-muted-foreground">{{ t('quickItems.empty') }}</p>
    <Button type="button" variant="outline" class="w-full" data-quick-item-add @click="emit('add')">
      <Plus class="size-4" aria-hidden="true" />{{ t('quickItems.add') }}
    </Button>
    <QuickItemsTypical v-model:form="form" v-model:code="code" />
    <QuickItemsDiscount v-if="form.items.length" v-model:form="form" :code="code" />
    <QuickItemsTotal v-if="form.items.length" v-model:form="form" :error="props.error" />
  </div>
</template>
