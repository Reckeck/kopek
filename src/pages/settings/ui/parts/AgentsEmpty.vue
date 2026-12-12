<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Bot } from 'lucide-vue-next'

import { PairCommand } from '@/features/agent-access'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'

/** No agent yet: what an agent is for and the first step — the command to run where it lives, then «Подключить». */
const props = defineProps<{ enabled: boolean }>()
const emit = defineEmits<{ pair: [] }>()
const { t } = useI18n()
</script>

<template>
  <EmptyState :icon="Bot" :title="t('agents.empty.title')" compact data-agents-empty>
    <template #description>
      <span class="grid gap-3">
        <span>{{ t('agents.empty.body') }}</span>
        <span>{{ t('agents.empty.step') }}</span>
        <PairCommand class="text-left" />
      </span>
    </template>
    <Button :disabled="!props.enabled" data-agents-empty-pair @click="emit('pair')">{{ t('agents.pair.open') }}</Button>
  </EmptyState>
</template>
