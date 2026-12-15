<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { History, Plus } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Scroller } from '@/shared/ui/scroller'

import { lastListSource } from '../../lib/purchase-items-fill'
import type { QuickFormState } from '../../lib/quick-form'
import { useQuickLastList, useQuickTypical } from '../../model/use-quick-typical'

/**
 * Typical purchases under the lines of «Что купили» (purchase-items W2.3): «Как в прошлый раз» with where the list comes
 * from, then up to six one-tap chips of the category's most bought products. One row that scrolls sideways; nothing
 * when there is neither. A list already in the lines is not repeated: its button stays in place, switched off (rule 17).
 */
const form = defineModel<QuickFormState>('form', { required: true })
const code = defineModel<string>('code', { required: true })
const { t } = useI18n()
const last = useQuickLastList(form, code)
const typical = useQuickTypical(form, code)
const source = computed(() =>
  last.lastList.value ? lastListSource(last.lastList.value, t('quickItems.lastListCategory')) : '',
)
/** On the chip the category goes without saying, so the products beside it are in sight. */
const shortSource = computed(() => (last.lastList.value ? lastListSource(last.lastList.value) : ''))
const CHIP = 'shrink-0 gap-1.5 rounded-full bg-card px-3 text-sm font-normal text-foreground [&_svg]:size-3.5'
</script>

<template>
  <Scroller
    v-if="last.lastList.value || typical.chips.value.length"
    orientation="horizontal"
    class="-mx-1 px-1"
    data-quick-items-typical
    data-tour="quick-items-typical"
  >
    <div class="flex w-max items-center gap-2 py-0.5">
      <Button
        v-if="last.lastList.value"
        type="button"
        variant="outline"
        size="sm"
        :class="CHIP"
        :title="source"
        :disabled="last.blocked.value"
        data-quick-items-last
        @click="last.repeatLast"
      >
        <History aria-hidden="true" />{{ t('quickItems.lastList') }}
        <span class="text-muted-foreground">{{ shortSource }}</span>
      </Button>
      <Button
        v-for="row in typical.chips.value"
        :key="row.product_id ?? row.name"
        type="button"
        variant="outline"
        size="sm"
        :class="CHIP"
        data-quick-items-top
        @click="typical.addTop(row)"
      >
        <Plus aria-hidden="true" />{{ row.name }}
      </Button>
    </div>
  </Scroller>
</template>
