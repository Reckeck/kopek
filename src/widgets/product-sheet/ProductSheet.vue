<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { Archive, ArchiveRestore, Pencil, ShoppingBasket, Trash2 } from 'lucide-vue-next'

import { useProductDelete, useProductDetail, useProductUpdate } from '@/entities/product'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { pluralForm } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { ConfirmButton } from '@/shared/ui/confirm-button'
import { EmptyState } from '@/shared/ui/empty-state'
import { EntityBack } from '@/shared/ui/entity-link'
import { Scroller } from '@/shared/ui/scroller'
import { SectionState } from '@/shared/ui/section-state'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import { useHistoryView } from './model/use-history-view'
import ProductEditDialog from './ui/ProductEditDialog.vue'
import ProductMergePicker from './ui/ProductMergePicker.vue'
import ProductPlaces from './ui/ProductPlaces.vue'
import ProductPriceHistory from './ui/ProductPriceHistory.vue'

/**
 * A product of the directory (purchase-items W2.5), opened at `?open=product:<id>` from the budget's «Товары», an
 * operation's lines and the search: its unit and category, how often it was bought, its prices per currency and where
 * it was bought; «Изменить» (name, unit, category), «Объединить с…», «В архив» / «Вернуть из архива» and «Удалить»
 * (W3.10: the purchases stay; the toast takes it back).
 */
const props = defineProps<{ productId: string | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()
const phone = useIsPhone()
const detail = useProductDetail(() => props.productId)
const shown = useHeldWhileClosed(open, () => detail.data.value ?? null)
const product = computed(() => shown.value?.product ?? null)
const categories = useCategories(open)
const update = useProductUpdate()
const remove = useProductDelete()
const editOpen = ref(false)
const scroller = useTemplateRef<InstanceType<typeof Scroller>>('scroller')
const { view, keepPlace } = useHistoryView(
  () => props.productId,
  computed(() => scroller.value?.el ?? null),
)

const description = computed(() => {
  const value = product.value
  if (!value) return ''
  const category = value.category_id ? categoryKeyLabel(value.category_id, categories.data.value, t) : null
  return [t('entity.kind.product'), value.unit, category, value.archived ? t('entity.archived') : null]
    .filter(Boolean)
    .join(' · ')
})
const bought = computed(() =>
  shown.value ? t(`product.bought.${pluralForm(shown.value.purchase_count, locale.value)}`, { count: shown.value.purchase_count }) : '',
)
function toggleArchive() {
  const before = product.value
  if (before) update.mutate({ before, change: { archived: !before.archived } })
}
function removeProduct() {
  if (product.value) remove.mutate(product.value, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      overlay="product-card"
      :side="phone ? 'bottom' : 'right'"
      class="w-full sm:max-w-md"
      :class="phone && 'max-h-[85dvh]'"
      data-tour="product-card"
      :data-product-card="product?.id"
    >
      <Scroller ref="scroller" class="flex min-h-0 flex-1 flex-col gap-4">
        <SheetHeader class="pr-12">
          <SheetTitle class="flex min-w-0 items-center gap-2">
            <ShoppingBasket class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span class="truncate">{{ product?.name ?? t('entity.loading') }}</span>
          </SheetTitle>
          <SheetDescription>{{ description }}</SheetDescription>
        </SheetHeader>

        <div class="grid gap-5 px-4 pb-6 text-sm">
          <EntityBack />
          <SectionState :loading="detail.isPending.value && !shown" :error="detail.error.value" skeleton="list" :rows="4" compact @retry="detail.refetch()">
            <template v-if="shown && product">
              <p class="text-muted-foreground" data-product-bought>{{ bought }}</p>
              <ButtonRow class="grid-flow-row grid-cols-2" data-tour="product-actions">
                <Button type="button" variant="outline" size="sm" data-product-edit @click="editOpen = true">
                  <Pencil class="size-4" aria-hidden="true" />{{ t('product.edit.action') }}
                </Button>
                <ProductMergePicker :product="product" />
                <Button type="button" variant="outline" size="sm" :disabled="update.isPending.value" data-product-archive @click="toggleArchive">
                  <component :is="product.archived ? ArchiveRestore : Archive" class="size-4" aria-hidden="true" />
                  {{ t(product.archived ? 'product.unarchive' : 'product.archive') }}
                </Button>
                <ConfirmButton
                  size="sm"
                  show-label
                  :label="t('actions.delete')"
                  :confirm-label="t('product.delete.title', { name: product.name })"
                  :description="t('product.delete.hint')"
                  :disabled="remove.isPending.value"
                  data-product-delete
                  @confirm="removeProduct"
                >
                  <Trash2 class="size-4" aria-hidden="true" />
                </ConfirmButton>
              </ButtonRow>
              <EmptyState
                v-if="!shown.history.length"
                :icon="ShoppingBasket"
                :title="t('product.empty.title')"
                :description="t('product.empty.description')"
                compact
              />
              <template v-else>
                <ProductPriceHistory
                  v-model:currency="view.currency"
                  v-model:lacking="view.lacking"
                  v-model:limit="view.rows"
                  :history="shown.history"
                  :unit="product.unit"
                  @leave="keepPlace"
                />
                <ProductPlaces :places="shown.places" />
              </template>
            </template>
          </SectionState>
        </div>
      </Scroller>
    </SheetContent>
  </Sheet>
  <ProductEditDialog v-model:open="editOpen" :product="product" />
</template>
