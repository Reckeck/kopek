<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import type { FormDialogProps } from './form-dialog.types'

/**
 * A dialog whose body is one form: Enter saves, the save button stays enabled
 * (only a save in flight disables it, with a spinner), the «×» closes (`withCancel` adds «Отмена»).
 *
 * The caller checks the fields: `@submit="form.submit(save.mutate, $event)"`
 * with `useFormValidation`, so a failed save points at the field to fix.
 * Extra buttons after the save button go in `#footer-end` (the primary action stays first, Q56).
 */
const props = withDefaults(defineProps<FormDialogProps>(), {
  open: undefined,
  description: undefined,
  size: 'sheet',
  submitLabel: undefined,
  pending: false,
  withCancel: false,
  overlay: undefined,
})
const emit = defineEmits<{ 'update:open': [boolean]; submit: [Event] }>()

const { t } = useI18n()
</script>

<template>
  <Dialog
    :open="props.open"
    :title="props.title"
    :description="props.description"
    :size="props.size"
    :overlay="props.overlay"
    @update:open="(value) => emit('update:open', value)"
  >
    <form :id="props.formId" class="@container flex flex-col gap-4" @submit.prevent="emit('submit', $event)">
      <slot />
    </form>

    <template #footer>
      <!-- Boards 995163, 1000421: 44 px buttons sharing the width (Dialog's footer); the save first. -->
      <Button :form="props.formId" type="submit" :disabled="props.pending" :loading="props.pending" data-form-dialog-submit>
        {{ props.submitLabel ?? t('actions.save') }}
      </Button>
      <slot name="footer-end" />
      <Button v-if="props.withCancel" variant="outline" type="button" @click="emit('update:open', false)">
        {{ t('actions.cancel') }}
      </Button>
    </template>
  </Dialog>
</template>
