<script setup lang="ts">
import { computed, onScopeDispose } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { GraduationCap, MapPin, Search, Sparkles } from 'lucide-vue-next'

import { WORKFLOW_LESSONS, lessonsDone } from '@/entities/workflow'
import { tourIdOf, useTour } from '@/shared/lib/tour'
import { hotkeyLabel } from '@/shared/lib/hotkeys'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Kbd } from '@/shared/ui/kbd'

import { useHelp } from '../../model/use-help'
import { SEARCH_FINDS, helpShortcuts } from './help-content'

/**
 * «Справка» (Ctrl K, or `?` outside a field): how to search, this page's tour, the lessons, «Что нового» and every
 * shortcut the app registers. A dialog on a desktop, a bottom sheet on a phone (`Dialog` is both).
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const tour = useTour()
const phone = useIsPhone()
const help = useHelp()

const tourId = computed(() => tourIdOf(String(route.name ?? ''), route.query))
const hasTour = computed(() => tour.hasTour(tourId.value))
const done = computed(() => (help.open.value ? lessonsDone() : []))
const nextLesson = computed(() => WORKFLOW_LESSONS.find((lesson) => !done.value.includes(lesson.id)) ?? WORKFLOW_LESSONS[0])
const groups = computed(() =>
  helpShortcuts().map((group) => ({ ...group, rows: group.rows.filter((row) => !row.desktopOnly || !phone.value) })),
)

let tourTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => clearTimeout(tourTimer))

function showTour() {
  const id = tourId.value
  help.open.value = false
  // Let the dialog leave first: its focus return and the tour's overlay would fight.
  tourTimer = setTimeout(() => tour.start(id), 300)
}
function go(to: Parameters<typeof router.push>[0]) {
  help.open.value = false
  void router.push(to)
}

const WHATS_NEW_LINK = { name: 'settings', query: { section: 'about', whatsNew: '1' } }
const ROW = 'h-auto justify-start gap-3 px-2 py-2 text-left whitespace-normal'
const FIELD = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]'
/** `?` outside a field opens the help, unless a dialog or the palette is open (their keys are their own). */
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
  if ((event.target as Element | null)?.closest?.(FIELD)) return
  if (document.querySelector('[role="dialog"][data-state="open"], [data-command-palette]')) return
  event.preventDefault()
  help.show()
})
</script>

<template>
  <Dialog v-model:open="help.open.value" :title="t('helpCenter.title')" size="form" overlay="help" plain>
    <div class="grid gap-6" data-help>
      <section class="grid gap-2" data-help-search>
        <h3 class="flex items-center gap-2 text-sm font-semibold"><Search class="size-4" />{{ t('helpCenter.search.title') }}</h3>
        <ul class="grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground marker:text-tertiary">
          <li v-for="find in SEARCH_FINDS" :key="find">{{ t(`helpCenter.search.finds.${find}`) }}</li>
          <li>{{ t('helpCenter.search.type') }}</li>
          <li>{{ t('helpCenter.search.convert') }}</li>
          <li v-if="!phone" class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span class="whitespace-nowrap"><Kbd>↑</Kbd> <Kbd>↓</Kbd> {{ t('helpCenter.search.keysChoose') }}</span>
            <span class="whitespace-nowrap"><Kbd>Enter</Kbd> {{ t('helpCenter.search.keysOpen') }}</span>
            <span class="whitespace-nowrap"><Kbd>Esc</Kbd> {{ t('helpCenter.search.keysClose') }}</span>
            <span class="whitespace-nowrap"><Kbd>{{ hotkeyLabel('palette') }}</Kbd> {{ t('helpCenter.search.keysAnywhere') }}</span>
          </li>
          <li>{{ t('helpCenter.search.commands') }}</li>
        </ul>
      </section>

      <section class="grid gap-1" data-help-learn>
        <Button v-if="hasTour" variant="ghost" :class="ROW" data-help-tour @click="showTour">
          <IconBadge :icon="MapPin" size="md" />
          <span class="grid min-w-0 gap-0.5">
            <span>{{ t('helpCenter.tour') }}</span>
            <span class="text-xs font-normal text-muted-foreground">{{ t('helpCenter.tourHint') }}</span>
          </span>
        </Button>
        <Button
          v-if="nextLesson"
          variant="ghost"
          :class="ROW"
          data-help-lessons
          @click="go({ name: 'workflow-new', query: { lesson: nextLesson.id } })"
        >
          <IconBadge :icon="GraduationCap" size="md" />
          <span class="grid min-w-0 gap-0.5">
            <span>{{ t('helpCenter.lessons', { done: done.length, total: WORKFLOW_LESSONS.length }) }}</span>
            <span class="text-xs font-normal text-muted-foreground">{{ t('helpCenter.lessonNext', { name: t(`workflow.lesson.${nextLesson.id}.title`) }) }}</span>
          </span>
        </Button>
        <Button variant="ghost" :class="ROW" data-help-whats-new @click="go(WHATS_NEW_LINK)">
          <IconBadge :icon="Sparkles" size="md" />
          <span class="grid min-w-0 gap-0.5">
            <span>{{ t('whatsNew.title') }}</span>
            <span class="text-xs font-normal text-muted-foreground">{{ t('helpCenter.whatsNewHint') }}</span>
          </span>
        </Button>
      </section>

      <section v-if="!phone" class="grid gap-4" data-help-keys>
        <h3 class="text-sm font-semibold">{{ t('helpCenter.keys.title') }}</h3>
        <div v-for="group in groups" :key="group.title" class="grid gap-1.5">
          <h4 class="text-xs font-medium text-muted-foreground">{{ t(group.title) }}</h4>
          <dl class="grid gap-1.5">
            <div v-for="row in group.rows" :key="row.label" class="flex items-center justify-between gap-4 text-sm">
              <dt class="min-w-0">{{ t(row.label) }}</dt>
              <dd class="flex shrink-0 items-center gap-1"><Kbd v-for="key in row.keys" :key="key">{{ key }}</Kbd></dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  </Dialog>
</template>
