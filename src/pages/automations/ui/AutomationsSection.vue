<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute, useRouter } from 'vue-router'

import { WorkflowImportDialog } from '@/features/workflow-manage'
import { WorkflowVars } from '@/widgets/workflow-vars'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import { NewAutomation } from './new-automation'

/**
 * «Automations»: each screen draws its own head (the boards have no tab strip). The forms open over
 * any screen by the address: `?new=`, `?edit=`, `?card=`, the variables sheet `?vars=1`, the import `?import=1`.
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
</script>

<template>
  <div class="min-w-0 @container" data-tour="section-content">
    <RouterView />
    <NewAutomation />
    <WorkflowImportDialog v-model:open="importOpen" @imported="(workflow) => router.push({ name: 'workflow-edit', params: { id: workflow.id } })" />
    <Sheet v-model:open="varsOpen">
      <SheetContent overlay="workflow-vars" side="right" class="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{{ t('workflow.tab.vars') }}</SheetTitle>
          <SheetDescription>{{ t('workflow.vars.sheetHint') }}</SheetDescription>
        </SheetHeader>
        <div class="px-4 pb-4"><WorkflowVars /></div>
      </SheetContent>
    </Sheet>
  </div>
</template>
