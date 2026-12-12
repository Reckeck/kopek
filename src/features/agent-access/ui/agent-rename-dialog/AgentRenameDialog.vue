<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { useAgentActions } from '../../model/use-agent-actions'

/** «Переименовать агента»: the name the owner sees in the list, the journal and the «Разрешить» dialog (1–64 characters). */
const props = defineProps<{ agent: AgentView | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const actions = useAgentActions()
const name = ref('')
const form = useFormValidation(() => ({ name: required(name.value.trim()) }), { resetOn: open })

function save() {
  if (props.agent) actions.rename.mutate({ id: props.agent.id, name: name.value.trim() }, { onSuccess: () => (open.value = false) })
}

watch(open, (isOpen) => {
  if (isOpen) name.value = props.agent?.name ?? ''
})
</script>

<template>
  <FormDialog
    v-model:open="open"
    :title="t('agents.rename.title')"
    form-id="agent-rename-form"
    :pending="actions.rename.isPending.value"
    overlay="agent-rename"
    @submit="form.submit(save, $event)"
  >
    <FormField :label="t('agents.rename.name')" required for="agent-rename-name" :error="form.error('name')">
      <Input id="agent-rename-name" v-model="name" maxlength="64" autocomplete="off" data-agent-rename-name />
    </FormField>
  </FormDialog>
</template>
