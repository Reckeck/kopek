<script setup lang="ts">
import { inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { ShoppingBasket } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import type { QuickFormState } from '../../lib/quick-form'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'

/** «Что купили» among the chips of an expense (purchase-items W1.3): opens the price tags; the open tags take its place. */
const form = defineModel<QuickFormState>('form', { required: true })
const emit = defineEmits<{ opened: [] }>()
const { t } = useI18n()
const items = inject(QUICK_FOREIGN)?.items

function open() {
  items?.open()
  emit('opened')
}
</script>

<template>
  <Button
    v-if="form.kind === 'payment' && items && !form.items.length"
    type="button"
    variant="outline"
    class="gap-1.5 rounded-full bg-card px-3 text-sm font-normal text-foreground [&_svg]:size-4"
    data-quick-items-chip
    data-tour="quick-items"
    @click="open"
  >
    <ShoppingBasket aria-hidden="true" />{{ t('quickItems.chip') }}
  </Button>
</template>
