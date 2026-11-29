<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { ArrowLeftRight, Plus } from 'lucide-vue-next'

import { chainChoices, chainTitle, shortDay } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { currencySymbol, pluralForm } from '@/shared/lib/format'
import { txMeta } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { ListRow } from '@/shared/ui/list-row'
import { PickerSearch } from '@/shared/ui/picker-search'

/**
 * «Добавить в цепочку…» (Q79): the existing chains, newest first, each with its steps («Перевод → Обмен · 3 операции ·
 * 12 ноября»), found by name, sum or date; «Новая цепочка с …» first, which goes on to pick the other operations.
 * Operations already in a chain read «Перенести в другую цепочку» and their own chain is left out.
 */
const props = defineProps<{ txs: Transaction[]; pending: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [flowId: string]; fresh: [] }>()

const { t, locale } = useI18n()
const search = ref('')
watch(open, (isOpen) => {
  if (isOpen) search.value = ''
})

const flows = useQuery({
  queryKey: ['transactions', 'flows', 'all'],
  queryFn: () => call<FlowSummary[]>('list_flows', {}),
  enabled: open,
  placeholderData: keepPreviousData,
})
/** All the picked operations in one chain: that one is where they already are. */
const current = computed(() => {
  const ids = new Set(props.txs.map((tx) => txMeta(tx).flow_id ?? null))
  return ids.size === 1 ? [...ids][0] : null
})
const moving = computed(() => props.txs.some((tx) => txMeta(tx).flow_id))
const words = computed(() => ({
  title: (view: Parameters<typeof chainTitle>[0]) => chainTitle(view, t, currencySymbol),
  kindNoun: (kind: TxKind) => t(`tx.kindNoun.${kind}`),
  count: (count: number) => t(`chainAttach.ops.${pluralForm(count, locale.value)}`, { count }),
  day: (stamp: string) => shortDay(stamp, { today: t('ui.today'), yesterday: t('ui.yesterday') }),
}))
const choices = computed(() =>
  chainChoices(flows.data.value ?? [], words.value, { search: search.value, except: current.value }),
)
const title = computed(() => t(moving.value ? 'chainAttach.moveTitle' : 'chainAttach.pickTitle'))
const ROW = 'h-auto justify-start rounded-md px-2 text-left font-normal'
</script>

<template>
  <Dialog v-model:open="open" overlay="chain-pick" size="sheet" plain :title="title" :description="t('chainAttach.pickHint')">
    <div class="grid gap-2" data-chain-pick>
      <PickerSearch v-model="search" :label="t('chainAttach.search')" />
      <Button variant="ghost" size="block" :class="ROW" :disabled="props.pending" data-chain-pick-new @click="emit('fresh')">
        <ListRow :icon="Plus" :title="t('chainAttach.newWith')" :subtitle="t('chainAttach.newWithHint')" class="w-full" />
      </Button>
      <p v-if="flows.isPending.value" class="py-3 text-sm text-muted-foreground">{{ t('ui.loading') }}</p>
      <p v-else-if="!choices.length" class="py-3 text-sm text-muted-foreground" data-chain-pick-empty>
        {{ t(search.trim() ? 'chainAttach.nothingFound' : 'chainAttach.none') }}
      </p>
      <Button
        v-for="choice in choices"
        :key="choice.flowId"
        variant="ghost"
        size="block"
        :class="ROW"
        :disabled="props.pending"
        :data-chain-pick-row="choice.flowId"
        @click="emit('pick', choice.flowId)"
      >
        <ListRow :icon="ArrowLeftRight" :title="choice.title" :subtitle="choice.line" class="w-full" />
      </Button>
    </div>
  </Dialog>
</template>
