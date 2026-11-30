<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, ChevronRight, Lock } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Switch } from '@/shared/ui/switch'

import { ALWAYS_LOCKED, moveBlock, patchBlock } from '../lib/template-blocks'

/**
 * The blocks of a template top to bottom (T146 phone «Шаблон: блоки», T147 left pane): a block moves up or down, is
 * shown or hidden (a locked one stays shown), and a tap opens it.
 */
const props = defineProps<{ selected?: BlockKind | null }>()
const blocks = defineModel<TemplateBlock[]>({ required: true })
const emit = defineEmits<{ open: [kind: BlockKind] }>()
const { t } = useI18n()
const locked = (kind: BlockKind) => ALWAYS_LOCKED.includes(kind)
</script>

<template>
  <Card flush class="overflow-hidden" data-template-blocks data-tour="template-blocks">
    <ul class="divide-y divide-border">
      <li
        v-for="(block, index) in blocks"
        :key="block.kind"
        :class="cn('flex min-h-14 items-center gap-1 pr-2', props.selected === block.kind && 'bg-accent')"
        :data-template-block="block.kind"
      >
        <Button
          variant="ghost"
          size="block"
          class="min-h-14 min-w-0 flex-1 justify-start gap-2 rounded-none px-4"
          :data-template-block-open="block.kind"
          @click="emit('open', block.kind)"
        >
          <Lock v-if="locked(block.kind)" class="size-3.5 shrink-0 text-muted-foreground" :aria-label="t('docTemplates.locked')" />
          <span :class="cn('truncate font-medium', block.hidden && 'text-muted-foreground line-through')">
            {{ t(`docTemplates.block.${block.kind}`) }}
          </span>
          <ChevronRight class="ml-auto size-4 shrink-0 text-muted-foreground" />
        </Button>
        <Button variant="ghost" size="icon" :disabled="index === 0" :aria-label="t('docTemplates.up')" @click="blocks = moveBlock(blocks, index, -1)">
          <ArrowUp class="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          :disabled="index === blocks.length - 1"
          :aria-label="t('docTemplates.down')"
          @click="blocks = moveBlock(blocks, index, 1)"
        >
          <ArrowDown class="size-4" />
        </Button>
        <Switch
          :model-value="!block.hidden"
          :disabled="locked(block.kind)"
          :aria-label="t('docTemplates.shown')"
          :data-template-block-shown="block.kind"
          @update:model-value="(shown: boolean) => (blocks = patchBlock(blocks, block.kind, { hidden: !shown }))"
        />
      </li>
    </ul>
  </Card>
</template>
