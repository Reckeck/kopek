<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { txEditRequest, txRepeatRequest } from '@/features/transaction-create'
import { useTxDelete } from '@/features/transaction-delete'
import { useIsPhone } from '@/shared/lib/phone'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

/**
 * «Изменить · Повторить · Удалить» (boards 438825, 438138). Edit and repeat open the quick form
 * filled with the operation; one the form cannot say whole (a trade, DeFi, an imported record,
 * an income in parts) is not edited there, and the line under the buttons says why.
 * Delete asks nothing: the toast offers «Отменить» (board 373011).
 */
const props = defineProps<{ tx: Transaction }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const phone = useIsPhone()
const edit = computed(() => txEditRequest(props.tx))
const repeat = computed(() => txRepeatRequest(props.tx))
const remove = useTxDelete(() => emit('close'))

const BUTTON = 'h-11 rounded-xl px-3 text-base'
/** The board's outline button sits on the card: the card's fill, the strong rule. */
const OUTLINE = 'border-border-strong bg-card'
</script>

<template>
  <div class="grid gap-2">
    <ButtonRow data-tx-card-actions>
      <Button :class="BUTTON" :disabled="!edit" data-tx-card-edit @click="edit && openQuickAdd(edit)">{{ t('actions.edit') }}</Button>
      <Button variant="outline" :class="[BUTTON, OUTLINE]" :disabled="!repeat" data-tx-card-repeat @click="repeat && openQuickAdd(repeat)">
        {{ t('txCard.repeat') }}
      </Button>
      <Button
        :variant="phone ? 'secondary' : 'outline'"
        :class="[BUTTON, phone ? 'bg-destructive-soft text-destructive hover:bg-destructive-soft' : [OUTLINE, 'text-destructive hover:text-destructive']]"
        :loading="remove.isPending.value"
        data-tx-card-delete
        @click="remove.mutate(props.tx)"
      >
        {{ t('actions.delete') }}
      </Button>
    </ButtonRow>
    <p v-if="!edit" class="text-xs text-muted-foreground" data-tx-card-no-edit>{{ t('opCard.cannotEdit') }}</p>
  </div>
</template>
