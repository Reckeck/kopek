<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Textarea } from '@/shared/ui/textarea'

import { storeUpdateInput, useStoreUpdate } from '../model/use-store-edit'

/** The edit sheet of «Название» (a required line) or «Цвет и заметка» (the note) of board 1025421. */
const props = defineProps<{ store: Store; field: 'name' | 'note' }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const update = useStoreUpdate()
const text = ref('')
watch(open, (now) => {
  if (now) text.value = props.store[props.field]
})
const form = useFormValidation(() => ({ text: props.field === 'name' ? required(text.value) : null }), { resetOn: open })
const title = computed(() => t(props.field === 'name' ? 'accountSettings.name' : 'accountSettings.colorNote'))
const label = computed(() => t(props.field === 'name' ? 'accountSettings.name' : 'accountSettings.note'))

function save() {
  const value = props.field === 'name' ? text.value.trim() : text.value
  update.mutate(storeUpdateInput(props.store, { [props.field]: value }), { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="account-field"
    form-id="account-field"
    size="sm"
    :title="title"
    :pending="update.isPending.value"
    @submit="form.submit(save, $event)"
  >
    <FormField for="account-field-input" :label="label" :required="props.field === 'name'" :error="form.error('text')">
      <Input v-if="props.field === 'name'" id="account-field-input" v-model="text" autocomplete="off" />
      <Textarea v-else id="account-field-input" v-model="text" rows="4" />
    </FormField>
  </FormDialog>
</template>
