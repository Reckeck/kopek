<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bot } from 'lucide-vue-next'

import { areaLabel, commandLabel } from '@/entities/agent'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { acceptsAnswer } from '../../lib/queue'
import { useApprovalQueue } from '../../model/use-approval-queue'
import ApprovalRecords from './ApprovalRecords.vue'

/**
 * «Разрешить» (spec vault-cli E7), mounted once in the shell so it shows over any page while the vault is open: which
 * agent, what it wants in plain words, why it asks, the records and the time left. Closing it refuses: a change
 * nobody allowed does not happen. Requests from other agents wait their turn. When the next request takes the place of
 * the one just answered, the panel takes the focus and input is ignored for a moment (`acceptsAnswer`), so a double
 * click or a held Enter never answers a request the owner has not read.
 */
const { t, te } = useI18n()
const approvals = useApprovalQueue()
const request = computed(() => approvals.current.value?.request ?? null)
const open = computed({
  get: () => request.value !== null,
  set: (value: boolean) => {
    if (!value) answer(false)
  },
})
const counts = computed(() => {
  const shown = request.value
  if (!shown) return ''
  return (['added', 'changed', 'removed'] as const)
    .filter((kind) => shown[kind] > 0)
    .map((kind) => t(`agents.approval.count.${kind}`, { count: shown[kind] }))
    .join(' · ')
})
/** Other agents' requests waiting behind this one. */
const queued = computed(() => approvals.waiting.value - 1)
const reason = computed(() => {
  const why = request.value?.reason ?? ''
  return te(`agents.approval.reason.${why}`) ? t(`agents.approval.reason.${why}`) : why
})
const time = computed(() => `${Math.floor(approvals.left.value / 60)}:${String(approvals.left.value % 60).padStart(2, '0')}`)

const panel = ref<HTMLElement | null>(null)
const shownAt = ref(0)
watch(
  () => request.value?.id,
  async (id) => {
    if (!id) return
    shownAt.value = Date.now()
    await nextTick()
    panel.value?.focus()
  },
  { immediate: true },
)

function answer(allow: boolean) {
  const shown = request.value
  if (shown && acceptsAnswer(shownAt.value, Date.now())) approvals.answer.mutate({ id: shown.id, allow })
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('agents.approval.title')" size="sheet" plain overlay="agent-approval">
    <div
      v-if="request"
      ref="panel"
      tabindex="-1"
      class="grid gap-4 focus:outline-none"
      data-agent-approval
      :data-agent-approval-id="request.id"
    >
      <div class="flex items-start gap-3">
        <Bot class="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div class="grid min-w-0 gap-1">
          <p class="text-sm"><span class="font-medium">{{ request.agent_name }}</span> {{ t('agents.approval.wants') }}</p>
          <p class="text-base font-medium" data-agent-approval-command>{{ commandLabel(request.command, t, te) }}</p>
          <p class="text-xs text-muted-foreground">{{ areaLabel(request.area, t, te) }}<template v-if="counts"> · {{ counts }}</template></p>
        </div>
      </div>
      <p class="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning" data-agent-approval-reason>
        {{ reason }}
      </p>
      <ApprovalRecords v-if="request.records.length > 0" :records="request.records" :more="request.more" />
      <p class="text-xs text-muted-foreground tabular-nums" data-agent-approval-left>
        {{ t('agents.approval.left', { time }) }}<template v-if="queued > 0"> · {{ t('agents.approval.queued', { count: queued }) }}</template>
      </p>
    </div>
    <template #footer>
      <Button :disabled="approvals.answer.isPending.value" data-agent-approval-allow @click="answer(true)">{{ t('agents.approval.allow') }}</Button>
      <Button variant="outline" :disabled="approvals.answer.isPending.value" data-agent-approval-refuse @click="answer(false)">
        {{ t('agents.approval.refuse') }}
      </Button>
    </template>
  </Dialog>
</template>
