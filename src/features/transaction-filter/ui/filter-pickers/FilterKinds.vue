<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from 'lucide-vue-next'

import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'

import { FILTER_KINDS } from '../../transaction-filter.constants'
import { FilterRow } from '../filter-row'

/** «Вид» of the filter: the kinds, several at once, in a sheet; none chosen reads «Все». */
const kinds = defineModel<TxKind[]>({ required: true })
const { t } = useI18n()
const open = ref(false)

const value = computed(() => {
  if (kinds.value.length === 0) return t('filter.all')
  const text = FILTER_KINDS.filter((kind) => kinds.value.includes(kind))
    .map((kind) => t(`filter.kindName.${kind}`))
    .join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
})

function toggle(kind: TxKind) {
  kinds.value = kinds.value.includes(kind) ? kinds.value.filter((item) => item !== kind) : [...kinds.value, kind]
}
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="t('filter.kind')" overlay="tx-filter-kinds" width="sm:w-72" align="end" show-title>
    <template #trigger><FilterRow :label="t('filter.kind')" :value="value" data-filter-kinds /></template>
    <Button
      v-for="kind in FILTER_KINDS"
      :key="kind"
      type="button"
      variant="ghost"
      class="h-auto w-full justify-between px-2 py-2.5 text-left text-base font-normal"
      :aria-pressed="kinds.includes(kind)"
      @click="toggle(kind)"
    >
      <span class="first-letter:uppercase">{{ t(`filter.kindName.${kind}`) }}</span>
      <Check v-if="kinds.includes(kind)" class="size-4 shrink-0" />
    </Button>
    <template #footer>
      <Button type="button" size="sm" @click="open = false">{{ t('period.done') }}</Button>
      <Button type="button" variant="outline" size="sm" :disabled="kinds.length === 0" @click="kinds = []">{{ t('period.reset') }}</Button>
    </template>
  </AdaptivePanel>
</template>
