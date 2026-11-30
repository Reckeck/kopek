<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Trash2 } from 'lucide-vue-next'

import { runTxEdit, txEditPlan, txRepeatRequest } from '@/features/transaction-create'
import { useTxDelete } from '@/features/transaction-delete'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { txMeta } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

/**
 * «Изменить · Повторить · Удалить» (boards 438825, 438138). Edit and repeat close the card and open the
 * quick form filled with the operation; a correction opens the reconcile dialog («Изменить сверку»); one the form cannot say whole
 * (a trade, DeFi, an imported record, an income in parts) is not edited, and the line under the buttons says why.
 * Delete asks nothing: the toast offers «Отменить» (board 373011).
 */
const props = defineProps<{ tx: Transaction }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const edit = computed(() => txEditPlan(props.tx))
const repeat = computed(() => txRepeatRequest(props.tx))
const remove = useTxDelete(() => emit('close'))
/** A transfer of an income's distribution (B8): deleted only through «Изменить раскладку» of its income. */
const linked = computed(() => Boolean(txMeta(props.tx).income_ref))

/** The form takes the card's place (Q125): the card closes first, never staying on top of «Новая операция». */
function startEdit() {
  emit('close')
  runTxEdit(edit.value)
}
function startRepeat() {
  if (!repeat.value) return
  emit('close')
  openQuickAdd(repeat.value)
}

const BUTTON = 'h-11 rounded-xl px-3 text-base'
/** The board's outline button sits on the card: the card's fill, the strong rule. */
const OUTLINE = 'border-border-strong bg-card'
</script>

<template>
  <div class="grid gap-2">
    <ButtonRow data-tx-card-actions>
      <Button :class="BUTTON" :disabled="edit.type === 'blocked'" data-tx-card-edit @click="startEdit">
        {{ t(edit.type === 'reconcile' ? 'tx.menu.editReconcile' : 'actions.edit') }}
      </Button>
      <Button variant="outline" :class="[BUTTON, OUTLINE]" :disabled="!repeat" data-tx-card-repeat @click="startRepeat">
        {{ t('txCard.repeat') }}
      </Button>
      <Button variant="destructive" :class="BUTTON" :loading="remove.isPending.value" :disabled="linked" data-tx-card-delete @click="remove.mutate(props.tx)">
        <Trash2 />{{ t('actions.delete') }}
      </Button>
    </ButtonRow>
    <p v-if="linked" class="text-xs text-muted-foreground" data-tx-card-linked>{{ t('distribution.error.linkedToIncome') }}</p>
    <p v-if="edit.type === 'blocked'" class="text-xs text-muted-foreground" data-tx-card-no-edit>{{ t(edit.reason) }}</p>
  </div>
</template>
