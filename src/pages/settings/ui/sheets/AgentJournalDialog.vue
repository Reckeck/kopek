<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Dialog } from '@/shared/ui/dialog'
import { AgentJournal } from '@/widgets/agent-journal'

/** The journal of one agent, or of all of them (`agent` null), in a dialog over «Агенты». */
const props = defineProps<{ agent: AgentView | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="props.agent ? t('agents.journal.titleOne', { name: props.agent.name }) : t('agents.journal.titleAll')"
    :description="t('agents.journal.description')"
    size="xl"
    plain
    overlay="agent-journal"
  >
    <AgentJournal v-if="open" :agent-id="props.agent?.id ?? null" />
  </Dialog>
</template>
