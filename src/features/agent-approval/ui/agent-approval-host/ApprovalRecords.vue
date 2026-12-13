<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Badge, type BadgeVariant } from '@/shared/ui/badge'
import { Scroller } from '@/shared/ui/scroller'

/** The records an agent's change would touch: what happens to each (added, changed, removed), its name, «и ещё N». */
const props = defineProps<{ records: AgentApprovalRecord[]; more: number }>()
const { t, te } = useI18n()
const TONE: Record<string, BadgeVariant> = { added: 'success', changed: 'neutral', removed: 'destructive' }
const collection = (name: string) => (te(`agentCollection.${name}`) ? t(`agentCollection.${name}`) : name)
const kind = (name: string) => (te(`agents.approval.kind.${name}`) ? t(`agents.approval.kind.${name}`) : name)
</script>

<template>
  <div class="grid gap-1" data-agent-approval-records>
    <Scroller class="grid max-h-[min(16rem,35dvh)] divide-y divide-border rounded-md border border-border px-3 [scrollbar-gutter:stable]">
      <div
        v-for="record in props.records"
        :key="`${record.collection}:${record.id}:${record.kind}`"
        class="flex min-w-0 items-center gap-3 py-2 text-sm"
        data-agent-approval-record
      >
        <Badge :variant="TONE[record.kind] ?? 'neutral'" class="w-20 shrink-0 justify-center">{{ kind(record.kind) }}</Badge>
        <span class="min-w-0 flex-1 truncate" :class="!record.title && 'text-muted-foreground'">{{ record.title || t('agents.approval.untitled') }}</span>
        <span class="shrink-0 text-xs text-muted-foreground">{{ collection(record.collection) }}</span>
      </div>
    </Scroller>
    <p v-if="props.more > 0" class="px-1 text-xs text-muted-foreground" data-agent-approval-more>{{ t('agents.approval.more', { count: props.more }) }}</p>
  </div>
</template>
