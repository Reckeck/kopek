<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bot, ShieldCheck } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Spinner } from '@/shared/ui/spinner'

import { groupCode } from '../../lib/pair-command'
import { useAgentPairing } from '../../model/use-agent-pairing'
import { PairCommand } from '../pair-command'

/**
 * «Подключить агента» (spec vault-cli E4): opens the two-minute window, then shows the name and the six digits the
 * agent sent, with the process that sent it (its executable and pid, as the system names them). «Подтвердить» only
 * when the owner sees the same digits in the agent's terminal; «Отклонить запрос» drops just this request and keeps
 * the window open. The new agent starts with no rights, so `paired` hands it to the rights editor.
 */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ paired: [agent: AgentView] }>()
const { t } = useI18n()
const pairing = useAgentPairing(open, (agent) => emit('paired', agent))
const code = computed(() => groupCode(pairing.request.value?.code ?? ''))
const process = computed(() => {
  const request = pairing.request.value
  if (!request) return ''
  return request.pid === null
    ? t('agents.pair.processUnknownPid', { exe: request.exe })
    : t('agents.pair.process', { exe: request.exe, pid: request.pid })
})
</script>

<template>
  <Dialog v-model:open="open" :title="t('agents.pair.title')" size="sheet" plain overlay="agent-pair">
    <div class="grid gap-4" data-agent-pair>
      <ol class="grid list-decimal gap-3 pl-5 text-sm">
        <li>
          <div class="grid gap-2">
            <span>{{ t('agents.pair.step1') }}</span>
            <PairCommand />
          </div>
        </li>
        <li>{{ t('agents.pair.step2') }}</li>
      </ol>
      <div class="grid min-h-40 place-items-center rounded-md border border-border p-4 text-center" aria-live="polite">
        <div v-if="pairing.request.value" class="grid justify-items-center gap-2" data-agent-pair-request>
          <span class="flex items-center gap-2 text-sm font-medium"><Bot class="size-4" aria-hidden="true" />{{ pairing.request.value.name }}</span>
          <span class="text-xs text-muted-foreground tabular-nums" data-agent-pair-process>{{ process }}</span>
          <span class="text-4xl font-semibold tracking-[0.2em] tabular-nums" data-agent-pair-code>{{ code }}</span>
          <span class="flex items-start gap-2 text-left text-xs text-muted-foreground">
            <ShieldCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ t('agents.pair.compare') }}
          </span>
          <Button
            variant="ghost"
            size="sm"
            :disabled="pairing.reject.isPending.value"
            data-agent-pair-reject
            @click="pairing.request.value && pairing.reject.mutate(pairing.request.value.code)"
          >
            {{ t('agents.pair.reject') }}
          </Button>
        </div>
        <div v-else-if="pairing.expired.value" class="grid justify-items-center gap-2" data-agent-pair-expired>
          <span class="text-sm">{{ t('agents.pair.expired') }}</span>
          <Button variant="outline" @click="pairing.start.mutate()">{{ t('agents.pair.again') }}</Button>
        </div>
        <div v-else class="grid justify-items-center gap-2 text-sm text-muted-foreground" data-agent-pair-waiting>
          <Spinner aria-hidden="true" />
          <span>{{ t('agents.pair.waiting') }}</span>
        </div>
      </div>
      <p class="text-center text-xs text-muted-foreground tabular-nums" data-agent-pair-left>
        {{ pairing.expired.value ? ' ' : t('agents.pair.left', { time: pairing.countdown.value }) }}
      </p>
    </div>
    <template #footer>
      <Button
        :disabled="!pairing.request.value || pairing.confirm.isPending.value"
        :loading="pairing.confirm.isPending.value"
        data-agent-pair-confirm
        @click="pairing.request.value && pairing.confirm.mutate(pairing.request.value.code)"
      >
        {{ t('agents.pair.confirm') }}
      </Button>
      <Button variant="outline" data-agent-pair-cancel @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
