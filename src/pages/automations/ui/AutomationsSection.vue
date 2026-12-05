<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute, useRouter } from 'vue-router'

import { WorkflowImportDialog } from '@/features/workflow-manage'
import { WorkflowVars } from '@/widgets/workflow-vars'
import { LessonList } from '@/entities/workflow'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Scroller } from '@/shared/ui/scroller'
import { useIsPhone } from '@/shared/lib/phone'

import { NewAutomation } from './new-automation'

/**
 * «Automations»: each screen draws its own head (the boards have no tab strip). The forms open over
 * any screen by the address: `?new=`, `?edit=`, the variables sheet `?vars=1`, the import `?import=1`, the
 * scheme lessons `?lessons=1` (the ready-made starts are variants inside the goal forms now, Q116).
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const flag = (key: string) =>
  computed({
    get: () => route.query[key] === '1',
    set: (open: boolean) => void router.replace({ query: { ...route.query, [key]: open ? '1' : undefined } }),
  })
const varsOpen = flag('vars')
const importOpen = flag('import')
const lessonsOpen = flag('lessons')
const phone = useIsPhone()
</script>

<template>
  <div class="min-w-0 @container" data-tour="section-content">
    <RouterView />
    <NewAutomation />
    <WorkflowImportDialog v-model:open="importOpen" @imported="(workflow) => router.push({ name: 'workflow-edit', params: { id: workflow.id } })" />
    <Sheet v-model:open="lessonsOpen">
      <SheetContent overlay="scheme-lessons" :side="phone ? 'bottom' : 'right'" :class="[phone && 'max-h-[90dvh]', 'w-full sm:max-w-xl']">
      <Scroller class="flex min-h-0 flex-1 flex-col gap-4">
        <SheetHeader>
          <SheetTitle>{{ t('fewerPages.lessonsTitle') }}</SheetTitle>
          <SheetDescription>{{ t('fewerPages.lessonsHint') }}</SheetDescription>
        </SheetHeader>
        <div class="px-4 pb-4"><LessonList /></div>
        </Scroller>
    </SheetContent>
    </Sheet>
    <Sheet v-model:open="varsOpen">
      <SheetContent overlay="workflow-vars" side="right" class="w-full sm:max-w-2xl">
      <Scroller class="flex min-h-0 flex-1 flex-col gap-4">
        <SheetHeader>
          <SheetTitle>{{ t('workflow.tab.vars') }}</SheetTitle>
          <SheetDescription>{{ t('workflow.vars.sheetHint') }}</SheetDescription>
        </SheetHeader>
        <div class="px-4 pb-4"><WorkflowVars /></div>
        </Scroller>
    </SheetContent>
    </Sheet>
  </div>
</template>
