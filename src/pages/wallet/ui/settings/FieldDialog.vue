<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { QUIET_FIELD } from '../../lib/quiet-field'
import { storeUpdateInput, useStoreUpdate } from '../../model/use-store-edit'

/** The edit sheet of «Название» of board 1025421: one required line. */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const update = useStoreUpdate()
const text = ref('')
watch(open, (now) => {
  if (now) text.value = props.store.name
})
const form = useFormValidation(() => ({ text: required(text.value) }), { resetOn: open })

function save() {
  update.mutate(storeUpdateInput(props.store, { name: text.value.trim() }), { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="account-field"
    form-id="account-field"
    size="sm"
    :title="t('accountSettings.name')"
    :pending="update.isPending.value"
    @submit="form.submit(save, $event)"
  >
    <FormField for="account-field-input" :label="t('accountSettings.name')" required :error="form.error('text')">
      <Input id="account-field-input" v-model="text" autocomplete="off" :class="QUIET_FIELD" />
    </FormField>
  </FormDialog>
</template>
