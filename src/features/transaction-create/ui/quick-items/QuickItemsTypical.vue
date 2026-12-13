<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { History, Plus } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Scroller } from '@/shared/ui/scroller'

import { lastListSource } from '../../lib/purchase-items-fill'
import type { QuickFormState } from '../../lib/quick-form'
import { useQuickTypical } from '../../model/use-quick-typical'

/**
 * Typical purchases under the lines of «Что купили» (purchase-items W2.3): «Как в прошлый раз» with where the list comes
 * from, then up to six one-tap chips of the category's most bought products. One row that scrolls sideways; nothing
 * when there is neither.
 */
const form = defineModel<QuickFormState>('form', { required: true })
const code = defineModel<string>('code', { required: true })
const { t } = useI18n()
const typical = useQuickTypical(form, code)
const source = computed(() =>
  typical.lastList.value ? lastListSource(typical.lastList.value, t('quickItems.lastListCategory')) : '',
)
const CHIP = 'shrink-0 gap-1.5 rounded-full bg-card px-3 text-sm font-normal text-foreground [&_svg]:size-3.5'
</script>

<template>
  <Scroller
    v-if="typical.lastList.value || typical.chips.value.length"
    orientation="horizontal"
    class="-mx-1 px-1"
    data-quick-items-typical
    data-tour="quick-items-typical"
  >
    <div class="flex w-max items-center gap-2 py-0.5">
      <Button
        v-if="typical.lastList.value"
        type="button"
        variant="outline"
        size="sm"
        :class="CHIP"
        :title="source"
        data-quick-items-last
        @click="typical.repeatLast"
      >
        <History aria-hidden="true" />{{ t('quickItems.lastList') }}
        <span class="text-muted-foreground">{{ source }}</span>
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
