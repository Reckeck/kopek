<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, ShoppingBasket } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { pluralForm } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { interactiveVariants, PICKER_ROW } from '@/shared/ui/interactive'

import { filledItems, itemsTotal } from '../../lib/purchase-items'
import { itemNames } from '../../lib/purchase-items-fill'
import type { QuickFormState } from '../../lib/quick-form'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'

/**
 * «Что купили» of an expense with lines, as one row (purchase-items W4.1): the names, how many and their sum; a tap opens
 * the window. `plate` is the card under the account's one, `row` a line of the edit form.
 */
const props = withDefaults(defineProps<{ variant?: 'plate' | 'row' }>(), { variant: 'plate' })
const form = defineModel<QuickFormState>('form', { required: true })
const emit = defineEmits<{ open: [start: 'list'] }>()
const { t, locale } = useI18n()
const items = inject(QUICK_FOREIGN)?.items
const code = computed(() => items?.code.value ?? '')
const lines = computed(() => filledItems(form.value.items))
const names = computed(() => itemNames(lines.value))
const count = computed(() =>
  t(`quickItems.count.${pluralForm(lines.value.length, locale.value)}`, { count: lines.value.length }),
)
const sum = computed(() => itemsTotal(form.value))
const PLATE = [interactiveVariants({ kind: 'card' }), 'h-12 w-full md:h-13 justify-start gap-3 rounded-xl bg-muted px-3.5 text-left font-normal']
</script>

<template>
  <Button
    type="button"
    variant="row"
    :class="props.variant === 'row' ? PICKER_ROW : PLATE"
    data-quick-items-row
    data-tour="quick-items"
    @click="emit('open', 'list')"
  >
    <template v-if="props.variant === 'row'">
      <span class="shrink-0 text-body text-muted-foreground">{{ t('quickItems.title') }}</span>
      <span class="ml-auto min-w-0 truncate text-right text-body font-medium">{{ names || count }}</span>
    </template>
    <template v-else>
      <ShoppingBasket class="size-5 shrink-0" aria-hidden="true" />
      <span class="grid min-w-0 flex-1">
        <span class="truncate text-sm font-medium">{{ names || t('quickItems.title') }}</span>
        <span class="truncate text-xs text-muted-foreground" data-quick-items-count>{{ count }}</span>
      </span>
    </template>
    <span v-if="sum" class="shrink-0 text-right tabular-nums" :class="props.variant === 'row' ? 'text-body text-muted-foreground' : 'text-sm font-medium'" data-quick-items-sum>
      <Money :amount="sum" :currency="code" />
    </span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </Button>
</template>
