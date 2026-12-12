<script setup lang="ts">
import { Copy } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { copyText } from '@/shared/lib/clipboard'
import { Button } from '@/shared/ui/button'

import { PAIR_COMMAND } from '../../lib/pair-command'

/** The command to run where the agent lives, with a copy button: the first step of pairing. */
const { t } = useI18n()
</script>

<template>
  <div class="flex min-w-0 items-center gap-2 rounded-md bg-muted py-1 pr-1 pl-3" data-agent-pair-command>
    <code class="min-w-0 flex-1 truncate font-mono text-sm">{{ PAIR_COMMAND }}</code>
    <Button variant="ghost" size="icon-sm" :aria-label="t('agents.pair.copy')" @click="copyText(PAIR_COMMAND, 'agents.pair.copied')">
      <Copy />
    </Button>
  </div>
</template>
