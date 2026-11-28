<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Trash2 } from 'lucide-vue-next'

import { useTxDelete } from '@/features/transaction-delete'
import { txId } from '@/shared/lib/transactions'
import { txDetailsTx } from '@/shared/lib/tx-details'
import { Button } from '@/shared/ui/button'

/**
 * The buttons under «Изменить операцию» (boards 466664, 467189): «Сохранить» submits the form,
 * «Удалить» removes the operation at once with «Отменить» in the toast (board 466943) and closes its
 * card too. No «Отмена»: the dialog's «×» closes it (Q56).
 */
const props = defineProps<{ tx: Transaction; form: string; saving: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const remove = useTxDelete(() => {
  if (txDetailsTx.value && txId(txDetailsTx.value) === txId(props.tx)) txDetailsTx.value = null
  emit('close')
})
</script>

<template>
  <div class="flex w-full items-center gap-2">
    <Button :form="props.form" type="submit" class="h-11 flex-1 text-base" :loading="props.saving" data-quick-add-submit>
      {{ t('actions.save') }}
    </Button>
    <Button
      type="button"
      variant="destructive"
      class="h-11 flex-1 px-5 text-base"
      :loading="remove.isPending.value"
      data-quick-edit-delete
      @click="remove.mutate(props.tx)"
    >
      <Trash2 class="size-5" />{{ t('actions.delete') }}
    </Button>
  </div>
</template>
