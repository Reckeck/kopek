<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { splitAgents, useAgents } from '@/entities/agent'
import { AgentPairDialog, AgentRenameDialog, AgentRightsDialog, MCP_COMMAND, PairCommand, useAgentActions } from '@/features/agent-access'
import { formatDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { SectionState } from '@/shared/ui/section-state'
import { SwitchRow } from '@/shared/ui/switch-row'

import AgentJournalDialog from './sheets/AgentJournalDialog.vue'
import AgentRow from './parts/AgentRow.vue'
import AgentsEmpty from './parts/AgentsEmpty.vue'
import SettingsCard from './parts/SettingsCard.vue'
import SettingsRow from './parts/SettingsRow.vue'

/**
 * Settings › Security › «Агенты» (spec vault-cli E4, E5, E11): the master switch, the paired agents with their rights,
 * «Подключить агента», the journal. A new agent has no rights, so pairing goes straight on to its rights.
 */
const { t } = useI18n()
const agents = useAgents()
const actions = useAgentActions()
const enabled = computed(() => agents.data.value?.enabled ?? false)
const split = computed(() => splitAgents(agents.data.value?.agents ?? []))

const pairOpen = ref(false)
const rightsOpen = ref(false)
const renameOpen = ref(false)
const revokeOpen = ref(false)
const journalOpen = ref(false)
const picked = ref<AgentView | null>(null)
/** The picked agent as the list has it now (a saved switch shows at once), the one pairing returned until then. */
const current = computed(() => agents.data.value?.agents.find((agent) => agent.id === picked.value?.id) ?? picked.value)
const journalAgent = ref<AgentView | null>(null)

const DIALOGS = { rights: rightsOpen, rename: renameOpen, revoke: revokeOpen }
function pick(agent: AgentView, dialog: keyof typeof DIALOGS) {
  picked.value = agent
  DIALOGS[dialog].value = true
}
function journal(agent: AgentView | null) {
  journalAgent.value = agent
  journalOpen.value = true
}
function paired(agent: AgentView) {
  pick(agent, 'rights')
}
function revoke() {
  const agent = picked.value
  if (agent) actions.revoke.mutate(agent.id, { onSuccess: () => (revokeOpen.value = false) })
}
</script>

<template>
  <div class="grid items-start gap-4" data-settings-agents>
    <SettingsCard data-tour="settings-agents-access">
      <SwitchRow
        id="agents-access"
        plain
        class="py-3"
        label-class="text-base"
        :label="t('agents.access.label')"
        :hint="t('agents.access.hint')"
        :model-value="enabled"
        :disabled="agents.isPending.value || actions.setAccess.isPending.value"
        data-agents-access
        @update:model-value="actions.setAccess.mutate"
      />
    </SettingsCard>

    <SectionState :loading="agents.isPending.value" :error="agents.error.value" :rows="2" @retry="agents.refetch()">
      <SettingsCard :title="t('agents.list.title')" data-tour="settings-agents-list">
        <template #action>
          <Button
            variant="ghost"
            size="sm"
            class="-mr-2 shrink-0 text-muted-foreground"
            :disabled="!enabled"
            data-agents-pair
            data-tour="settings-agents-pair"
            @click="pairOpen = true"
          >
            <Plus />{{ t('agents.pair.open') }}
          </Button>
        </template>
        <template #top>
          <p v-if="!enabled" class="px-4 pb-1 text-xs text-muted-foreground" data-agents-off>{{ t('agents.access.offHint') }}</p>
        </template>
        <AgentsEmpty v-if="split.active.length === 0" :enabled="enabled" @pair="pairOpen = true" />
        <AgentRow
          v-for="agent in split.active"
          :key="agent.id"
          :agent="agent"
          @rights="pick(agent, 'rights')"
          @rename="pick(agent, 'rename')"
          @revoke="pick(agent, 'revoke')"
          @journal="journal(agent)"
        />
      </SettingsCard>
    </SectionState>

    <SettingsCard v-if="split.active.length > 0" :title="t('agents.mcp.title')" data-agents-mcp>
      <div class="grid gap-2 pb-3">
        <p class="text-sm text-muted-foreground">{{ t('agents.mcp.body') }}</p>
        <PairCommand :command="MCP_COMMAND" />
      </div>
    </SettingsCard>

    <SettingsCard data-tour="settings-agents-journal">
      <SettingsRow :label="t('agents.journal.titleAll')" data-agents-journal @click="journal(null)" />
    </SettingsCard>

    <SettingsCard v-if="split.revoked.length > 0" :title="t('agents.revoked.title')" data-agents-revoked>
      <SettingsRow
        v-for="agent in split.revoked"
        :key="agent.id"
        :label="agent.name"
        :value="t('agents.revoked.at', { date: formatDate(agent.revoked_at) })"
        muted
        @click="journal(agent)"
      />
    </SettingsCard>

    <AgentPairDialog v-model:open="pairOpen" @paired="paired" />
    <AgentRightsDialog v-model:open="rightsOpen" :agent="current" />
    <AgentRenameDialog v-model:open="renameOpen" :agent="current" />
    <AgentJournalDialog v-model:open="journalOpen" :agent="journalAgent" />
    <ConfirmDialog
      v-model:open="revokeOpen"
      :title="t('agents.revoke.title', { name: current?.name ?? '' })"
      :description="t('agents.revoke.description')"
      :confirm-label="t('agents.revoke.confirm')"
      :pending="actions.revoke.isPending.value"
      overlay="agent-revoke"
      @confirm="revoke"
    />
  </div>
</template>
