<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BookOpen, SlidersVertical } from 'lucide-vue-next'

import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'

/**
 * The feed's head: the title (with the count where the host wants it), what the host puts beside it (a day's total),
 * the filter button when the user may narrow the feed, and «⋯» with the quiet way to the journal.
 */
const props = defineProps<{ title: string; count?: number | null; filterable: boolean; active: number; journal: boolean; pad: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ journal: [] }>()
defineSlots<{ aside?(): unknown }>()
const { t } = useI18n()

const actions = computed(() => [{ id: 'journal', label: t('operationsFeed.journal'), icon: BookOpen, opens: true, run: () => emit('journal') }])
</script>

<template>
  <div :class="['flex min-h-13 items-center gap-2 pt-2', props.pad]" data-feed-head>
    <h3 class="min-w-0 flex-1 truncate text-base font-medium">
      {{ props.title }}
      <span v-if="props.count != null" class="ms-1 text-sm font-normal text-muted-foreground tabular-nums" data-feed-count>{{ props.count }}</span>
    </h3>
    <span v-if="$slots.aside" class="shrink-0 text-sm text-muted-foreground tabular-nums"><slot name="aside" /></span>
    <div v-if="props.filterable || props.journal" class="-me-2 flex shrink-0 items-center gap-1">
      <Button
        v-if="props.filterable"
        variant="ghost"
        size="icon-sm"
        class="relative text-muted-foreground"
        :aria-label="t('filter.title')"
        :aria-expanded="open"
        data-feed-filter
        @click="open = !open"
      >
        <SlidersVertical class="size-5" />
        <span v-if="props.active" class="absolute top-1 right-1 size-2 rounded-full bg-destructive ring-2 ring-card" data-feed-filter-dot />
      </Button>
      <ActionMenu v-if="props.journal" :actions="actions" :label="t('operationsFeed.menu', { title: props.title })" :sheet="{ title: props.title }" />
    </div>
  </div>
</template>
