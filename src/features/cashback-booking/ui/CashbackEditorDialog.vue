<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { AssetInput } from '@/entities/asset'
import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { formatDate } from '@/shared/lib/format'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useFormValidation } from '@/shared/lib/form'
import { AmountInput } from '@/shared/ui/amount-input'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { SwitchRow } from '@/shared/ui/switch-row'

import { type CashbackLine, type LineField, lineErrors } from '../lib/cashback-line'

/**
 * The cashback of one purchase (receipt-tax-cashback D12): the sum, the asset and the account it arrives on, and whether
 * it already arrived or is awaited (the window shown under the switch). A blank or zero sum means no cashback. The caller
 * decides what «Готово» does with the line: Quick add keeps it for the save, the operation card books it.
 */
const props = defineProps<{ pending?: boolean; submitLabel?: string; capped?: string; noRate?: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const line = defineModel<CashbackLine>('line', { required: true })
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()

const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store)))
const checks = useFormValidation<LineField>(() => lineErrors(line.value), { resetOn: open })
const window = computed(() =>
  line.value.earliest && line.value.latest
    ? t('cashbackLine.window', { from: formatDate(line.value.earliest), to: formatDate(line.value.latest) })
    : t('cashbackLine.windowRule'),
)
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="cashback-line"
    form-id="cashback-line"
    size="sm"
    :title="t('cashbackLine.title')"
    :pending="props.pending"
    :submit-label="props.submitLabel ?? t('actions.done')"
    @submit="checks.submit(() => emit('done'), $event)"
  >
    <div class="grid gap-4" data-cashback-editor>
      <FormField for="cashback-amount" :label="t('cashbackLine.amount')" :error="checks.error('amount')" :hint="props.capped">
        <AmountInput id="cashback-amount" v-model="line.amount" :calculator="false" :aria-invalid="Boolean(checks.error('amount')) || undefined" />
      </FormField>
      <p v-if="props.noRate" class="-mt-2 text-xs text-muted-foreground" data-cashback-no-rate>{{ t('cashbackLine.noRate') }}</p>
      <AssetInput v-model="line.asset" :label="t('cashbackLine.asset')" :error="checks.error('asset') ?? undefined" />
      <FormField for="cashback-store" :label="t('cashbackLine.store')" :error="checks.error('store')">
        <StoreNodeSelect id="cashback-store" v-model="line.storeId" :nodes="nodes" />
      </FormField>
      <div class="grid gap-1">
        <SwitchRow
          id="cashback-arrived"
          v-model="line.arrived"
          plain
          label-class="text-base font-medium"
          :label="t('cashbackLine.arrived')"
        />
        <p class="min-h-4 text-xs text-muted-foreground" data-cashback-window>{{ line.arrived ? '' : window }}</p>
      </div>
    </div>
  </FormDialog>
</template>
