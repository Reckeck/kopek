<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Plus } from 'lucide-vue-next'

import { useDocumentTemplates } from '@/entities/document'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'
import { interactiveVariants } from '@/shared/ui/interactive'

import NewTemplateDialog from './NewTemplateDialog.vue'

/** «Шаблоны» (T146): the user's own templates, each a copy of a country pack's one, and «Новый шаблон». */
const { t } = useI18n()
useScreenTitle(() => t('docTemplates.title'))
const list = useDocumentTemplates()
const templates = computed(() => list.data.value ?? [])
const newOpen = ref(false)
</script>

<template>
  <PageColumn data-templates-page>
    <SectionState
      :loading="list.isPending.value"
      :error="list.error.value"
      :empty="!templates.length"
      :empty-title="t('docTemplates.empty')"
      :empty-description="t('docTemplates.emptyHint')"
      :rows="3"
      @retry="list.refetch()"
    >
      <Card flush class="overflow-hidden">
        <ul class="divide-y divide-border">
          <li v-for="template in templates" :key="template.id">
            <RouterLink
              :to="{ name: 'document-template', params: { id: template.id } }"
              class="flex min-h-14 items-center gap-3 px-4 py-2" :class="interactiveVariants({ kind: 'row' })"
              :data-template-row="template.id"
            >
              <span class="grid min-w-0 flex-1">
                <span class="truncate font-medium">{{ template.name }}</span>
                <span class="truncate text-sm text-muted-foreground">
                  {{ t(`documents.kind.${template.kind}`) }} · {{ t(`documents.pack.${template.pack}`) }} ·
                  {{ t('docTemplates.version', { version: template.versions.at(-1)?.version ?? 1 }) }}
                </span>
              </span>
              <ChevronRight class="size-4 text-muted-foreground" />
            </RouterLink>
          </li>
        </ul>
      </Card>
    </SectionState>
    <Button class="h-11" data-templates-new data-tour="templates-new" @click="newOpen = true"><Plus class="size-4" />{{ t('docTemplates.new') }}</Button>
    <NewTemplateDialog v-model:open="newOpen" />
  </PageColumn>
</template>
