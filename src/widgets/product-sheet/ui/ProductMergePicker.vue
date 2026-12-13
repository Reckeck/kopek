<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Merge } from 'lucide-vue-next'

import { nameKey, useProductMerge, useProducts } from '@/entities/product'
import { openEntity } from '@/shared/lib/entity-link'
import { Button } from '@/shared/ui/button'
import { PickerRow, PickerSheet } from '@/shared/ui/picker-sheet'

/**
 * «Объединить с…» on a product page (purchase-items W2.5): the other live products to pick the one this one becomes;
 * every line moves there, this product is gone and its page gives way to the one it was merged into.
 */
const props = defineProps<{ product: Product }>()
const { t } = useI18n()
const open = ref(false)
const search = ref('')
const products = useProducts(open)
const merge = useProductMerge()
const rows = computed(() => {
  const wanted = nameKey(search.value)
  return (products.data.value ?? []).filter(
    (entry) => entry.id !== props.product.id && !entry.archived && nameKey(entry.name).includes(wanted),
  )
})

function pick(into: Product) {
  open.value = false
  merge.mutate(
    { from: props.product.id, into: into.id },
    { onSuccess: () => openEntity({ kind: 'product', id: into.id }, 'replace') },
  )
}
</script>

<template>
  <PickerSheet
    v-model:open="open"
    v-model:search="search"
    overlay="product-merge"
    :title="t('product.merge.title', { name: props.product.name })"
    :search-label="t('product.merge.search')"
  >
    <template #trigger>
      <Button type="button" variant="outline" size="sm" :disabled="merge.isPending.value" data-product-merge>
        <Merge class="size-4" aria-hidden="true" />{{ t('product.merge.action') }}
      </Button>
    </template>
    <p v-if="!rows.length" class="py-6 text-center text-sm text-muted-foreground">{{ t('product.merge.none') }}</p>
    <PickerRow v-for="row in rows" :key="row.id" :title="row.name" :subtitle="row.unit" data-product-merge-row @click="pick(row)" />
    <p class="px-2 py-2 text-xs text-muted-foreground">{{ t('product.merge.hint') }}</p>
  </PickerSheet>
</template>
