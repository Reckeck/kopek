<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { History, ShoppingBasket } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { lastListSource } from '../../lib/purchase-items-fill'
import type { QuickFormState } from '../../lib/quick-form'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'
import { useQuickLastList } from '../../model/use-quick-typical'

/**
 * «Что купили» among the chips of an expense without lines (purchase-items W1.3): opens the window at the choice of a
 * product. Beside it «Как в прошлый раз» (W3.9) fills the lines with the last list of the place or the category and
 * opens the window on them. Its place is kept while there is none, so it appears without moving anything (rule 17).
 */
const form = defineModel<QuickFormState>('form', { required: true })
const emit = defineEmits<{ open: [start: 'choose' | 'list'] }>()
const { t } = useI18n()
const items = inject(QUICK_FOREIGN)?.items
const code = computed({
  get: () => items?.code.value ?? '',
  set: (next: string) => {
    if (items) items.code.value = next
  },
})
const last = useQuickLastList(form, code)
const source = computed(() =>
  last.lastList.value ? lastListSource(last.lastList.value, t('quickItems.lastListCategory')) : undefined,
)
const CHIP = 'gap-1.5 rounded-full bg-card px-3 text-sm font-normal text-foreground [&_svg]:size-4'

function repeat() {
  last.repeatLast()
  emit('open', 'list')
}
</script>

<template>
  <div
    v-if="form.kind === 'payment' && items && !form.items.length"
    class="flex flex-wrap gap-2"
    data-tour="quick-items"
  >
    <Button type="button" variant="outline" :class="CHIP" data-quick-items-chip @click="emit('open', 'choose')">
      <ShoppingBasket aria-hidden="true" />{{ t('quickItems.chip') }}
    </Button>
    <Button
      type="button"
      variant="outline"
      :class="[CHIP, !last.lastList.value && 'invisible']"
      :title="source"
      :disabled="!last.lastList.value || last.blocked.value"
      :data-quick-items-chip-last="last.lastList.value ? '' : undefined"
      @click="repeat"
    >
      <History aria-hidden="true" />{{ t('quickItems.lastList') }}
    </Button>
  </div>
</template>
