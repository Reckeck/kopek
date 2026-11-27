<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Trash2 } from 'lucide-vue-next'

import { useTxDelete } from '@/features/transaction-delete'
import { useIsPhone } from '@/shared/lib/phone'
import { txId } from '@/shared/lib/transactions'
import { txDetailsTx } from '@/shared/lib/tx-details'
import { Button } from '@/shared/ui/button'

/**
 * The buttons under «Изменить операцию» (boards 466664, 467189): «Сохранить» submits the form,
 * «Удалить» removes the operation at once with «Отменить» in the toast (board 466943) and closes its
 * card too, and a desktop has «Отмена».
 */
const props = defineProps<{ tx: Transaction; form: string; saving: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const phone = useIsPhone()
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
      :variant="phone ? 'secondary' : 'outline'"
      class="h-11 px-5 text-base text-destructive hover:text-destructive"
      :class="phone ? 'flex-1 bg-destructive-soft hover:bg-destructive-soft' : 'border-border-strong bg-card'"
      :loading="remove.isPending.value"
      data-quick-edit-delete
      @click="remove.mutate(props.tx)"
    >
      <Trash2 class="size-5" />{{ t('actions.delete') }}
    </Button>
    <Button v-if="!phone" type="button" variant="outline" class="h-11 px-5 text-base" @click="emit('close')">{{ t('actions.cancel') }}</Button>
  </div>
</template>
