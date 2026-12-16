<script setup lang="ts">
import { Copy } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { copyText } from '@/shared/lib/clipboard'
import { Button } from '@/shared/ui/button'

import { PAIR_COMMAND } from '../../lib/pair-command'

/** A command for where the agent lives, with a copy button: by default the first step of pairing. */
const props = withDefaults(defineProps<{ command?: string }>(), { command: PAIR_COMMAND })
const { t } = useI18n()
</script>

<template>
  <div class="flex min-w-0 items-center gap-2 rounded-md bg-muted py-1 pr-1 pl-3" data-agent-pair-command>
    <code class="min-w-0 flex-1 truncate font-mono text-sm">{{ props.command }}</code>
    <Button variant="ghost" size="icon-sm" :aria-label="t('agents.pair.copy')" @click="copyText(props.command, 'agents.pair.copied')">
      <Copy />
    </Button>
  </div>
</template>
