<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { fillSample, SAMPLE_VALUES } from '../lib/template-blocks'

/**
 * The sheet with «Образец клиента» (T146 preview, T147 centre pane): the shown blocks in order, the own words with
 * their fields filled from the sample; the chosen block is outlined. A4 proportions, scaled to the pane.
 */
const props = defineProps<{ blocks: TemplateBlock[]; kind: DocumentKind; selected?: BlockKind | null }>()
const emit = defineEmits<{ open: [kind: BlockKind] }>()
const { t } = useI18n()
</script>

<template>
  <div class="mx-auto aspect-[210/297] w-full max-w-xl overflow-hidden rounded-md border border-border bg-card p-5 text-xs" data-template-preview>
    <template v-for="block in props.blocks" :key="block.kind">
      <Button
        v-if="!block.hidden"
        variant="ghost"
        size="block"
        :class="cn('mb-3 block h-auto w-full rounded-sm p-0 text-left text-xs font-normal outline-offset-2', props.selected === block.kind && 'outline outline-2 outline-ring')"
        :data-template-preview-block="block.kind"
        @click="emit('open', block.kind)"
      >
        <p v-if="block.kind === 'header'" class="text-sm font-semibold">
          {{ t(`documents.kind.${props.kind}`) }} № {{ SAMPLE_VALUES['document.number'] }} · {{ SAMPLE_VALUES['document.date'] }}
        </p>
        <div v-else-if="block.kind === 'parties'" class="grid grid-cols-2 gap-2">
          <span>{{ SAMPLE_VALUES['issuer.name'] }}<br />{{ SAMPLE_VALUES['issuer.tax_id'] }}</span>
          <span>{{ SAMPLE_VALUES['client.name'] }}<br />{{ SAMPLE_VALUES['client.tax_id'] }}</span>
        </div>
        <div v-else-if="block.kind === 'lines'" class="flex justify-between border-y border-border py-1">
          <span>{{ t('docTemplates.sampleLine') }}</span><span>{{ SAMPLE_VALUES['document.total'] }}</span>
        </div>
        <p v-else-if="block.kind === 'totals'" class="text-right font-semibold">
          {{ t('documents.total') }} {{ SAMPLE_VALUES['document.total'] }}
        </p>
        <p v-else-if="block.kind === 'signatures'" class="pt-4 text-muted-foreground">________ / {{ SAMPLE_VALUES['issuer.name'] }}</p>
        <p v-else class="whitespace-pre-line">{{ fillSample(block.text) || t(`docTemplates.block.${block.kind}`) }}</p>
      </Button>
    </template>
  </div>
</template>
