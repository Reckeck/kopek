<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-vue-next'

import { periodLabel, useRulePresets } from '@/entities/operation-period'
import { templateRefusal, useTemplateMutations } from '@/entities/operation-template'
import { localDay } from '@/shared/lib/datetime'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «Шаблоны» of the quick add (BQ11: managed from its templates sheet, no screen of its own): the live templates, then
 * the archived ones; a row opens its editor, «⋯» archives or deletes it (with «Отменить»). A delete the core refuses
 * because an automation uses the template shows the core's words under the row and offers «В архив».
 */
const props = defineProps<{ templates: OperationTemplate[] }>()
const emit = defineEmits<{ edit: [template: OperationTemplate | null] }>()
const { t } = useI18n()
const { archive, remove } = useTemplateMutations()
const refused = ref<{ id: string; text: string } | null>(null)
const ordered = computed(() => [...props.templates].sort((left, right) => Number(left.archived) - Number(right.archived)))
const presets = useRulePresets(localDay())

/** «Аванс · за 1–15 ноя» style subtitle: the kind and what the rule gives today. */
function subtitle(template: OperationTemplate): string {
  const kind = t(`templates.kind.${template.kind}`)
  const rule = template.period_rule
  const preset = typeof rule === 'string' ? presets.data.value?.find((entry) => entry.rule === rule) : null
  const period = preset ? ` · ${periodLabel(preset.period, t, localDay())}` : rule ? ` · ${t('templates.ownRule')}` : ''
  return `${kind}${period}${template.archived ? ` · ${t('templates.inArchive')}` : ''}`
}

function actions(template: OperationTemplate) {
  return [
    { id: 'edit', label: t('actions.edit'), icon: Pencil, run: () => emit('edit', template) },
    {
      id: 'archive',
      label: t(template.archived ? 'templates.restore' : 'templates.archive'),
      icon: template.archived ? ArchiveRestore : Archive,
      run: () => archive.mutate({ id: template.id, archived: !template.archived }),
    },
    {
      id: 'delete',
      label: t('actions.delete'),
      icon: Trash2,
      destructive: true,
      run: () => {
        refused.value = null
        remove.mutate(template, { onError: (error) => (refused.value = { id: template.id, text: templateRefusal(error) ?? '' }) })
      },
    },
  ]
}
function archiveRefused(id: string) {
  refused.value = null
  archive.mutate({ id, archived: true })
}
</script>

<template>
  <div class="grid gap-2" data-template-list>
    <EmptyState v-if="!ordered.length" compact :title="t('templates.emptyTitle')" :description="t('templates.emptyText')" />
    <div v-else class="grid divide-y divide-border">
      <div v-for="template in ordered" :key="template.id" class="grid" :data-template-row="template.name">
        <div class="flex items-center gap-1">
          <Button type="button" variant="ghost" size="block" class="min-w-0 flex-1" :class="template.archived && 'opacity-60'" @click="emit('edit', template)">
            <ListRow :title="template.name" :subtitle="subtitle(template)" class="w-full" />
          </Button>
          <ActionMenu :actions="actions(template)" :label="t('actions.more')" :sheet="{ title: template.name }" />
        </div>
        <div v-if="refused?.id === template.id" class="flex flex-wrap items-center gap-2 pb-2 text-sm" role="alert" data-template-refused>
          <span class="min-w-0 flex-1 text-destructive">{{ refused.text }}</span>
          <Button type="button" variant="outline" size="sm" @click="archiveRefused(template.id)">{{ t('templates.archive') }}</Button>
        </div>
      </div>
    </div>
    <Button type="button" variant="outline" class="w-full" data-template-new @click="emit('edit', null)"><Plus />{{ t('templates.new') }}</Button>
  </div>
</template>
