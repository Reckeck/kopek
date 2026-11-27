<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Textarea } from '@/shared/ui/textarea'

import { accountSwatches, normalizeColor } from '../../lib/account-colors'
import { QUIET_FIELD } from '../../lib/quiet-field'
import { storeUpdateInput, useStoreUpdate } from '../../model/use-store-edit'
import ColorSwatches from './ColorSwatches.vue'

/**
 * «Цвет и заметка» of board 1025421. The colour row is the board's «Цвет фона» row (525572): «нет» and the chart
 * tones; it tints the account's icon. The note shows under the account's name on its page; the hint says so.
 */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const update = useStoreUpdate()
const color = ref('')
const note = ref('')
watch(open, (now) => {
  if (!now) return
  color.value = normalizeColor(props.store.color)
  note.value = props.store.note
})
const swatches = computed(() => accountSwatches(props.store.color))

function save() {
  update.mutate(storeUpdateInput(props.store, { color: color.value, note: note.value.trim() }), {
    onSuccess: () => (open.value = false),
  })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="account-color-note"
    form-id="account-color-note"
    size="sm"
    :title="t('accountSettings.colorNote')"
    :pending="update.isPending.value"
    @submit="save"
  >
    <div class="grid gap-4">
      <div class="grid gap-2">
        <p class="text-sm font-medium">{{ t('accountSettings.color') }}</p>
        <ColorSwatches v-model="color" :swatches="swatches" :store="props.store" />
      </div>
      <FormField for="account-note-input" :label="t('accountSettings.note')" :hint="t('accountSettings.noteHint')">
        <Textarea
          id="account-note-input"
          v-model="note"
          rows="3"
          :placeholder="t('accountSettings.notePlaceholder')"
          :class="['resize-none', QUIET_FIELD]"
        />
      </FormField>
    </div>
  </FormDialog>
</template>
