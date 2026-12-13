<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { refDebounced } from '@vueuse/core'
import { ComboboxInput, ComboboxRoot } from 'reka-ui'
import { History, Plus } from 'lucide-vue-next'

import { Money } from '@/entities/currency/@x/product'
import { cn } from '@/shared/lib/utils'
import { ComboboxAnchor, ComboboxItem, ComboboxList, ComboboxViewport } from '@/shared/ui/combobox'
import { FIELD_SIZE, FIELD_SURFACE } from '@/shared/ui/control-size'

import { type ProductPick, offersCreate, pickOf, timesText } from '../../lib/suggestions'
import { useProductMake } from '../../model/use-product-mutations'
import { useProductSuggestions } from '../../model/use-product-queries'
import type { ProductNameInputProps } from './product-name-input.types'

/** Rows shown at most: one more letter narrows the rest. */
const LIMIT = 8

/**
 * The name of a purchase line (purchase-items W2.2): a text field over the product directory. Typing filters it (and old
 * free titles not in it yet); a row shows the last price in the line's currency and how often it was bought; «Создать
 * «…»» closes the list when no row is the typed name. Arrows move, Enter picks, Esc closes, Tab leaves the text as it
 * is: a plain title without a product. Picking emits `pick` with what the line takes; an old title is adopted first
 * (its other lines join the product), «Создать» creates the product first.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<ProductNameInputProps>(), {
  id: undefined,
  categoryId: undefined,
  placeholder: '',
  ariaLabel: undefined,
  maxlength: 200,
})
const title = defineModel<string>('title', { required: true })
const emit = defineEmits<{ pick: [pick: ProductPick]; typed: []; enter: [] }>()
const { t } = useI18n()
const open = ref(false)

const typedQuery = ref(title.value)
const query = refDebounced(typedQuery, 120)
/** A line filled from outside («Как в прошлый раз», a chip) searches from its new name. */
watch(title, (next) => {
  if (next !== typedQuery.value) typedQuery.value = next
})
const input = computed<SuggestProductsInput>(() => ({
  query: query.value.trim(),
  price_currency: props.currency.toLowerCase(),
  ...(props.categoryId ? { category_id: props.categoryId } : {}),
  limit: LIMIT,
}))
const suggestions = useProductSuggestions(input, open)
/** The rows answer what is typed now: until then the list keeps quiet, so Enter never picks a stale row. */
const settled = computed(() => query.value === typedQuery.value && !suggestions.isFetching.value)
const rows = computed(() => suggestions.data.value ?? [])
const create = computed(() => settled.value && offersCreate(typedQuery.value, rows.value))
/** Fresh rows put the highlight on the first one: Enter picks the best match, not the row the pointer last rested on. */
const root = useTemplateRef<{ highlightFirstItem?: () => void }>('root')
watch([rows, create], async () => {
  await nextTick()
  root.value?.highlightFirstItem?.()
})
const make = useProductMake()

function onInput(value: string) {
  typedQuery.value = value
  title.value = value
  open.value = true
  emit('typed')
}

async function onPick(key: unknown) {
  if (typeof key !== 'string') return
  open.value = false
  if (key === 'create') {
    const product = await make.mutateAsync({ name: typedQuery.value.trim(), adopt: false, categoryId: props.categoryId })
    return finish(pickOf(product))
  }
  const row = rows.value[Number(key.slice(2))]
  if (!row) return
  if (row.product_id) return finish(pickOf({ id: row.product_id, name: row.name }, row))
  const product = await make.mutateAsync({ name: row.name, adopt: true, categoryId: props.categoryId })
  finish(pickOf(product, row))
}
function finish(pick: ProductPick) {
  typedQuery.value = pick.name
  title.value = pick.name
  emit('pick', pick)
}

/** Enter with the list closed is the line's own (a new line); with it open it picks the row. */
let openAtKey = false
const rememberOpen = () => (openAtKey = open.value)
function onEnter(event: KeyboardEvent) {
  // The form around never sees it: Enter here picks or adds a line, it never saves.
  event.stopPropagation()
  event.preventDefault()
  if (openAtKey && (rows.value.length || create.value)) return
  emit('enter')
}
// check-ui-ignore interactive-states: the name field draws its own field focus ring: a field, not something that opens
</script>

<template>
  <ComboboxRoot
    ref="root"
    v-model:open="open"
    :model-value="undefined"
    :ignore-filter="true"
    :reset-search-term-on-blur="false"
    :reset-search-term-on-select="false"
    @update:model-value="onPick"
  >
    <ComboboxAnchor class="relative w-full min-w-0">
      <ComboboxInput
        :id="props.id"
        :model-value="title"
        :display-value="() => title"
        autocomplete="off"
        :maxlength="props.maxlength"
        :aria-label="props.ariaLabel"
        :placeholder="props.placeholder"
        :class="cn(FIELD_SURFACE, FIELD_SIZE.default, 'w-full placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-foreground/55')"
        data-product-name
        v-bind="$attrs"
        @update:model-value="onInput"
        @click="open = true"
        @keydown.down="open = true"
        @keydown.capture.enter="rememberOpen"
        @keydown.enter.exact="onEnter"
      />
    </ComboboxAnchor>
    <ComboboxList
      v-if="rows.length || create"
      class="z-[60] w-(--reka-combobox-trigger-width) min-w-[min(18rem,calc(100vw-1rem))]"
      align="start"
      data-product-suggestions
      @open-auto-focus.prevent
    >
      <ComboboxViewport class="max-h-[min(18rem,var(--reka-combobox-content-available-height))] p-1">
        <ComboboxItem
          v-for="(row, index) in rows"
          :key="row.product_id ?? `title:${row.name}`"
          :value="`r:${index}`"
          class="min-h-12 md:min-h-10"
          data-product-suggestion
        >
          <History v-if="row.is_title_only" class="size-4 text-muted-foreground" aria-hidden="true" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate">{{ row.name }}</span>
            <span class="truncate text-xs text-muted-foreground">
              <template v-if="row.is_title_only">{{ t('product.oldTitle') }} · </template>{{ timesText(row.purchase_count) }}
            </span>
          </span>
          <span v-if="row.last_price" class="shrink-0 text-right tabular-nums">
            <Money :amount="row.last_price" :currency="props.currency" />
          </span>
        </ComboboxItem>
        <ComboboxItem v-if="create" value="create" class="min-h-12 md:min-h-10" data-product-create>
          <Plus class="size-4" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate">{{ t('product.create', { name: typedQuery.trim() }) }}</span>
        </ComboboxItem>
      </ComboboxViewport>
    </ComboboxList>
  </ComboboxRoot>
</template>
