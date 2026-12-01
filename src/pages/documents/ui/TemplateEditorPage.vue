<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { useDocumentTemplates } from '@/entities/document'
import { TemplateBlockEditor, TemplateBlockList, TemplatePreview } from '@/features/document-template-edit'
import { useScreenTitle } from '@/shared/lib/page-title'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { FormDialog } from '@/shared/ui/form-dialog'
import { PageContainer } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { useTemplateDraft } from '../model/use-template-draft'
import TemplateToolbar from './TemplateToolbar.vue'

/**
 * A template (T146 phone: the block list, a block in a sheet, the preview below; T147 desktop: blocks | live A4 with
 * the sample client | the chosen block). Undo / redo, versions, «Проверить», «Сохранить версию».
 */
const { t } = useI18n()
const route = useRoute()
const phone = useIsPhone()
const list = useDocumentTemplates()
const template = computed(() => (list.data.value ?? []).find((entry) => entry.id === String(route.params.id)) ?? null)
useScreenTitle(() => template.value?.name ?? t('docTemplates.title'))
const draft = useTemplateDraft(template)
const selected = ref<BlockKind | null>(null)
const sheetOpen = ref(false)
function open(kind: BlockKind) {
  selected.value = kind
  if (phone.value) sheetOpen.value = true
}
</script>

<template>
  <PageContainer data-template-page>
    <SectionState :loading="list.isPending.value" :error="list.error.value" :empty="!template" :empty-title="t('docTemplates.gone')" :rows="4" @retry="list.refetch()">
      <div v-if="template" class="grid gap-4">
        <TemplateToolbar :template="template" :draft="draft" />
        <ul v-if="draft.problems.value?.length" class="grid gap-1 text-sm text-destructive" role="alert" data-template-problems>
          <li v-for="problem in draft.problems.value" :key="problem.kind + problem.key">
            {{ t(`docTemplates.block.${problem.kind}`) }}: {{ t(problem.key, { fields: (problem.fields ?? []).join(', ') }) }}
          </li>
        </ul>
        <p v-else-if="draft.problems.value" class="text-sm text-success" data-template-ok>{{ t('docTemplates.ok') }}</p>
        <div class="grid gap-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_minmax(0,20rem)] md:items-start">
          <TemplateBlockList v-model="draft.blocks.value" :selected="selected" @open="open" />
          <TemplatePreview :blocks="draft.blocks.value" :kind="template.kind" :selected="selected" @open="open" />
          <Card v-if="!phone" class="grid gap-4 p-4" data-template-side>
            <template v-if="selected">
              <p class="font-semibold">{{ t(`docTemplates.block.${selected}`) }}</p>
              <TemplateBlockEditor v-model="draft.blocks.value" :kind="selected" />
              <Button variant="outline" class="w-fit" data-template-reset @click="draft.resetBlock(selected)">{{ t('docTemplates.reset') }}</Button>
            </template>
            <p v-else class="text-sm text-muted-foreground">{{ t('docTemplates.pickBlock') }}</p>
          </Card>
        </div>
        <FormDialog
          v-if="phone && selected"
          v-model:open="sheetOpen"
          overlay="template-block"
          :title="t(`docTemplates.block.${selected}`)"
          form-id="template-block-form"
          :submit-label="t('docTemplates.done')"
          @submit="sheetOpen = false"
        >
          <TemplateBlockEditor v-model="draft.blocks.value" :kind="selected" />
        </FormDialog>
      </div>
    </SectionState>
  </PageContainer>
</template>
