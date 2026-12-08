<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { StoreNodeSelect } from '@/entities/store'
import { TransactionRow } from '@/entities/transaction'
import { useStoreTree } from '@/shared/api/queries'
import { pluralForm } from '@/shared/lib/format'
import { required, useFormValidation } from '@/shared/lib/form'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { txId } from '@/shared/lib/transactions'
import { Checkbox } from '@/shared/ui/checkbox'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { PickerSearch } from '@/shared/ui/picker-search'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useTxPick } from '../model/use-tx-pick'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «+ Добавить операцию» of a chain card, and the second step of «Новая цепочка с …» (Q79): the journal with a search,
 * one wallet and — for a chain — only its days (± a week); tick one or several, «Добавить» puts them into the chain.
 */
const props = defineProps<{ flow: FlowSummary | null; base: Transaction[]; pending: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [txs: Transaction[]] }>()

const { t, locale } = useI18n()
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))
const pick = useTxPick(
  toRef(open),
  () => props.flow,
  () => props.base,
)
const { search, storeId, near } = pick
const form = useFormValidation(() => ({ ops: required([...pick.picked.value], 'pickOperations') }), { resetOn: open })

const count = computed(() => pick.picked.value.size)
const submit = computed(() =>
  count.value ? t(`chainAttach.addCount.${pluralForm(count.value, locale.value)}`, { count: count.value }) : t('chainAttach.addSubmit'),
)
/** The rows with their id and tick, built once per list (not a call per row in the template). */
const rows = computed(() => pick.rows.value.map((tx) => ({ tx, id: txId(tx), ticked: pick.picked.value.has(txId(tx)) })))
const title = computed(() => t(props.flow ? 'chainAttach.opsTitle' : 'chainAttach.newTitle'))
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="chain-add-ops"
    :title="title"
    :description="t(props.flow ? 'chainAttach.opsHint' : 'chainAttach.newHint')"
    size="sheet"
    form-id="chain-add-ops-form"
    :submit-label="submit"
    :pending="props.pending"
    @submit="form.submit(() => emit('pick', pick.pickedTxs.value), $event)"
  >
    <div class="grid gap-3" data-chain-ops>
      <PickerSearch v-model="search" :label="t('chainAttach.opsSearch')" />
      <div class="flex flex-wrap items-center gap-2">
        <StoreNodeSelect v-model="storeId" variant="chip" size="sm" :nodes="nodes" :empty-label="t('chainAttach.allAccounts')" />
      </div>
      <SwitchRow v-if="props.flow" id="chain-ops-near" v-model="near" :label="t('chainAttach.near')" :hint="t('chainAttach.nearHint')" />
      <FormField :label="t('chainAttach.opsLabel')" required :error="form.error('ops')">
        <Scroller class="grid max-h-[45dvh] overscroll-contain [scrollbar-gutter:stable]" data-chain-ops-list>
          <p v-if="pick.query.isPending.value" class="py-3 text-sm text-muted-foreground">{{ t('ui.loading') }}</p>
          <p v-else-if="!rows.length" class="py-3 text-sm text-muted-foreground" data-chain-ops-empty>{{ t('chainAttach.opsEmpty') }}</p>
          <div v-for="row in rows" :key="row.id" class="flex items-center gap-3 border-b border-border last:border-b-0" :data-chain-ops-row="row.id">
            <Checkbox :model-value="row.ticked" :aria-label="t('chainAttach.tick')" class="touch-hit" @update:model-value="pick.toggle(row.id)" />
            <TransactionRow class="min-w-0 flex-1" :tx="row.tx" density="compact" openable day-last @open="pick.toggle(row.id)" />
          </div>
        </Scroller>
      </FormField>
    </div>
  </FormDialog>
</template>
