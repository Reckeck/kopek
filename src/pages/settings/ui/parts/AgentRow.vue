<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bot, KeyRound, Pencil, ScrollText, UserX } from 'lucide-vue-next'

import { rightsCount } from '@/entities/agent'
import { formatAsOf, formatDate } from '@/shared/lib/format'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * One paired agent in Settings › Security › «Агенты»: its name, when it was paired and last seen, what it may do.
 * The row opens its rights; «⋯» has the journal, rename and revoke (on a phone the same list in a sheet).
 */
const props = defineProps<{ agent: AgentView }>()
const emit = defineEmits<{ rights: []; journal: []; rename: []; revoke: [] }>()
const { t } = useI18n()

const seen = computed(() =>
  props.agent.last_seen ? t('agents.row.seen', { when: formatAsOf(props.agent.last_seen) }) : t('agents.row.neverSeen'),
)
const summary = computed(() => {
  const count = rightsCount(props.agent.rights)
  if (count.read + count.write === 0) return t('agents.row.noRights')
  const parts = []
  if (count.write > 0) parts.push(t('agents.row.write', { count: count.write }))
  if (count.read > 0) parts.push(t('agents.row.read', { count: count.read }))
  return parts.join(' · ')
})
const actions = computed(() => [
  { id: 'rights', label: t('agents.action.rights'), icon: KeyRound, run: () => emit('rights') },
  { id: 'journal', label: t('agents.action.journal'), icon: ScrollText, run: () => emit('journal') },
  { id: 'rename', label: t('agents.action.rename'), icon: Pencil, run: () => emit('rename') },
  { id: 'revoke', label: t('agents.action.revoke'), icon: UserX, destructive: true, run: () => emit('revoke') },
])
</script>

<template>
  <div class="flex items-center gap-1" :data-agent-row="props.agent.id">
    <Button variant="ghost" size="block" class="h-auto min-h-16 min-w-0 flex-1 gap-3 rounded-none px-0 py-2 text-left whitespace-normal" data-agent-open @click="emit('rights')">
      <IconBadge :icon="Bot" size="md" />
      <span class="grid min-w-0 flex-1">
        <span class="truncate text-base font-medium" data-agent-name>{{ props.agent.name }}</span>
        <span class="text-sm text-muted-foreground">
          {{ t('agents.row.paired', { date: formatDate(props.agent.created_at) }) }} · {{ seen }}
        </span>
        <span class="text-sm" :class="summary === t('agents.row.noRights') ? 'text-warning' : 'text-foreground'" data-agent-summary>
          {{ summary }}<template v-if="props.agent.ask_every_change"> · {{ t('agents.row.asks') }}</template>
        </span>
      </span>
    </Button>
    <ActionMenu :actions="actions" :label="t('agents.row.menu', { name: props.agent.name })" :sheet="{ title: props.agent.name }" />
  </div>
</template>
