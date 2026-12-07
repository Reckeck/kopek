<script setup lang="ts">
// check-ui-ignore control-height: emoji buttons are cells of a pick grid (content), not form controls
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { CATEGORY_EMOJI_SET } from '@/shared/lib/category-icon-set'
import { Button } from '@/shared/ui/button'
import { Scroller } from '@/shared/ui/scroller'

/** «Эмодзи»: the recent ones in a row, then the frequent ones in a grid. Own emoji go through «Символ». */
const props = defineProps<{ picked: string | null }>()
const emit = defineEmits<{ pick: [emoji: string] }>()
const { t } = useI18n()

const RECENT_KEY = 'kopek.category-emoji-recent'
const RECENT_MAX = 5
function readRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}
const recent = ref(readRecent())
const shown = computed(() => recent.value)

function pick(emoji: string) {
  recent.value = [emoji, ...recent.value.filter((item) => item !== emoji)].slice(0, RECENT_MAX)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent.value))
  } catch {
    // Remembering is a convenience: a blocked storage only loses the row.
  }
  emit('pick', emoji)
}
/** An emoji is a cell of the pick grid (44 px, the touch target of the board), content like a list row: not on the control scale. */
const CELL = 'h-11 rounded-xl p-0 text-xl'
</script>

<template>
  <div class="grid gap-3" data-category-icon-tab="emoji">
    <section v-if="shown.length" class="grid gap-2">
      <h4 class="text-xs font-medium text-muted-foreground">{{ t('categoryIcon.recent') }}</h4>
      <div class="flex gap-2">
        <Button v-for="emoji in shown" :key="emoji" type="button" variant="outline" :class="[CELL, 'w-11 rounded-full']" :data-category-emoji-recent="emoji" @click="pick(emoji)">
          {{ emoji }}
        </Button>
      </div>
    </section>
    <section class="grid gap-2 rounded-2xl bg-muted p-2">
      <h4 class="px-1 text-xs font-medium text-muted-foreground">{{ t('categoryIcon.frequent') }}</h4>
      <Scroller class="grid max-h-48 grid-cols-8 gap-1">
        <Button
          v-for="emoji in CATEGORY_EMOJI_SET"
          :key="emoji"
          type="button"
          variant="ghost"
          :class="[CELL, props.picked === emoji && 'bg-card ring-1 ring-foreground']"
          :aria-pressed="props.picked === emoji"
          :data-category-emoji="emoji"
          @click="pick(emoji)"
        >
          {{ emoji }}
        </Button>
      </Scroller>
    </section>
  </div>
</template>
