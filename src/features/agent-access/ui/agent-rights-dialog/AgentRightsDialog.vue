<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { AGENT_AREAS } from '@/entities/agent'
import { FormDialog } from '@/shared/ui/form-dialog'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useAgentActions } from '../../model/use-agent-actions'
import AreaRightRow from './AreaRightRow.vue'

/**
 * «Права агента» (spec vault-cli E5): a level per area — none, read, read and write. Contacts and documents start
 * closed; the note says why. «Спрашивать о каждом изменении» is saved at once, the levels with «Сохранить».
 */
const props = defineProps<{ agent: AgentView | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const actions = useAgentActions()
const draft = ref<AgentRights | null>(null)
const ask = ref(false)

watch(
  () => [open.value, props.agent?.id] as const,
  ([isOpen]) => {
    if (!isOpen || !props.agent) return
    draft.value = { ...props.agent.rights }
    ask.value = props.agent.ask_every_change
  },
  { immediate: true },
)

function setAsk(value: boolean) {
  if (!props.agent) return
  ask.value = value
  actions.setAsk.mutate({ id: props.agent.id, ask_every_change: value }, { onError: () => (ask.value = !value) })
}

function save() {
  if (!props.agent || !draft.value) return
  actions.setRights.mutate({ id: props.agent.id, rights: { ...draft.value } }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    :title="t('agents.rights.title', { name: props.agent?.name ?? '' })"
    :description="t('agents.rights.description')"
    size="form"
    form-id="agent-rights-form"
    :pending="actions.setRights.isPending.value"
    overlay="agent-rights"
    @submit="save"
  >
    <div v-if="draft" class="grid gap-3" data-agent-rights>
      <SwitchRow
        id="agent-ask-every"
        :model-value="ask"
        :label="t('agents.ask.label')"
        :hint="t('agents.ask.hint')"
        data-agent-ask
        @update:model-value="setAsk"
      />
      <div class="grid divide-y divide-border">
        <AreaRightRow v-for="area in AGENT_AREAS" :key="area" v-model="draft[area]" :area="area" />
      </div>
    </div>
  </FormDialog>
</template>
