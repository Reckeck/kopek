<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'

import { isBlank, isWord, markFits, runsOf, type MarkRun } from '../lib/marks'

/**
 * A notification as words to tap: a tap puts the picked mark, a tap on a marked one takes it off. Words the mark makes
 * no sense on are quiet; signs are plain text between the words.
 */
const props = defineProps<{ pieces: BankPiece[]; field: BankField }>()
const emit = defineEmits<{ put: [index: number]; drop: [index: number] }>()
const { t } = useI18n()
const runs = computed(() => runsOf(props.pieces).filter((run) => !isBlank(run.text) || run.text.includes('\n')))
const tappable = (run: MarkRun) => Boolean(run.field) || isWord(run.text) || markFits(props.field, run.text)
const tap = (run: MarkRun) => (run.field ? emit('drop', run.from) : emit('put', run.from))
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-1 gap-y-2" data-bank-marks>
    <template v-for="run in runs" :key="run.from">
      <span v-if="isBlank(run.text)" class="h-0 basis-full" />
      <span v-else-if="!tappable(run)" class="text-base text-muted-foreground">{{ run.text }}</span>
      <Button
        v-else
        type="button"
        :variant="run.field ? 'default' : 'outline'"
        size="sm"
        class="h-auto min-h-10 max-w-full flex-col gap-0 px-2 py-1 whitespace-normal"
        :aria-pressed="Boolean(run.field)"
        :disabled="!run.field && !markFits(props.field, run.text)"
        :data-bank-mark="run.field ?? ''"
        @click="tap(run)"
      >
        <span class="text-sm break-words">{{ run.text.trim() }}</span>
        <span v-if="run.field" class="text-xs font-normal opacity-80">{{ t(`bankRule.field.${run.field}`) }}</span>
      </Button>
    </template>
  </div>
</template>
