<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { cn } from '@/shared/lib/utils'

import { interactiveVariants } from '@/shared/ui/interactive'
import { BOTTOM_FAB_CLASS, showsBottomFab } from '../../lib/bottom-fab'
import { NAV_SECTIONS, SECTION_TOP_ROUTES } from '../../lib/nav-sections'

/**
 * The phone's bar (Shell · phone bottom bar): the five sections, icon over label with a pill on the
 * active one, and a round «+» that floats above the bar's right edge and opens quick add. While the page
 * scrolls down the «+» fades out (opacity only, it keeps its place) and comes back on a scroll up.
 */
const props = defineProps<{ fabHidden?: boolean }>()
const emit = defineEmits<{ quickAdd: [] }>()

const { t } = useI18n()
const route = useRoute()

/** One row model per section: label and active state computed once, not per call in the template. */
const tabs = computed(() =>
  NAV_SECTIONS.map((section) => ({
    section,
    label: t(section.key),
    active: typeof route.name === 'string' && section.routes.includes(route.name),
  })),
)

const fab = computed(() => showsBottomFab(route.name, SECTION_TOP_ROUTES))

/** Board 431905: five equal columns 52 high (`basis-0`, no gap), a 52×30 pill over an 11 Medium label, 3 apart. */
const ITEM = cn(
  interactiveVariants({ kind: 'row' }),
  'flex h-13 min-w-0 shrink grow basis-0 flex-col items-center justify-center gap-[3px] rounded-md px-0.5 text-[0.6875rem] font-medium',
)
const PILL = 'flex h-7.5 w-13 items-center justify-center rounded-full transition-colors'
</script>

<template>
  <nav
    class="relative z-sticky flex shrink-0 items-stretch border-t border-border bg-card px-2 pt-2 pb-[max(0.5rem,calc(var(--safe-bottom)-0.625rem))]"
    :aria-label="t('nav.bottom')"
    data-tour="bottom-nav"
  >
    <RouterLink
      v-for="tab in tabs"
      :key="tab.section.id"
      :to="{ name: tab.section.root }"
      :class="cn(ITEM, tab.active ? 'text-foreground' : 'text-muted-foreground')"
      :aria-current="tab.active ? 'page' : undefined"
    >
      <span :class="cn(PILL, tab.active && 'bg-muted')">
        <component :is="tab.section.icon" class="size-5 shrink-0" />
      </span>
      <span class="max-w-full truncate">{{ tab.label }}</span>
    </RouterLink>
    <Button
      v-if="fab"
      size="icon"
      :class="cn(BOTTOM_FAB_CLASS, 'transition-opacity duration-200', props.fabHidden && 'pointer-events-none opacity-0')"
      :aria-hidden="props.fabHidden || undefined"
      :tabindex="props.fabHidden ? -1 : undefined"
      :aria-label="t('quickAdd.title')"
      data-bottom-fab
      data-tour="quick-add"
      @click="emit('quickAdd')"
    >
      <Plus class="size-7" />
    </Button>
  </nav>
</template>
