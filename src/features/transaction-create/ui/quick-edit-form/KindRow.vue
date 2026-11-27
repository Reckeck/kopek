<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronRight } from 'lucide-vue-next'

import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'

import { EDIT_ROW } from './edit-row'

/** «Вид» of the edit form (board 466664): expense, income or transfer, picked from a short list. */
type EditKind = 'payment' | 'topup' | 'transfer'
const KINDS: EditKind[] = ['payment', 'topup', 'transfer']
const model = defineModel<EditKind>({ required: true })
const { t } = useI18n()
const open = ref(false)

function pick(kind: EditKind) {
  model.value = kind
  open.value = false
}
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="t('quickAdd.kindRow')" overlay="quick-kind" show-title>
    <template #trigger>
      <Button type="button" variant="ghost" :class="EDIT_ROW" data-quick-kind-row>
        <span class="shrink-0 text-body text-muted-foreground">{{ t('quickAdd.kindRow') }}</span>
        <span class="ml-auto min-w-0 truncate text-right text-body font-medium">{{ t(`quickAdd.kind.${model}`) }}</span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
    <Button
      v-for="kind in KINDS"
      :key="kind"
      type="button"
      variant="ghost"
      class="h-12 w-full justify-between rounded-sm px-2 text-sm font-medium"
      :class="kind === model && 'bg-foreground/4'"
      :aria-pressed="kind === model"
      @click="pick(kind)"
    >
      {{ t(`quickAdd.kind.${kind}`) }}
      <Check v-if="kind === model" class="size-4" aria-hidden="true" />
    </Button>
  </AdaptivePanel>
</template>
