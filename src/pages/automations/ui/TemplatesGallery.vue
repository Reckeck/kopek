<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { TemplateDialog, useTemplateActions } from '@/features/workflow-template-gallery'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { RULE_TEMPLATES, TEMPLATE_KINDS, type RuleTemplate, type TemplateKind } from '../model/rule-templates'

/**
 * «Шаблоны правил» (boards 1031874 desktop, 485144 phone): chips by what a rule is for, then one card
 * of ready-made starts. A pick opens its form: the salary's own, a scheme's short form, or the scheme editor.
 * Since Q33 it is the «Из шаблона» sheet of «Правила и схемы» (`?templates=1`), not a page.
 */
const emit = defineEmits<{ picked: [] }>()
const { t } = useI18n()
const router = useRouter()
const { templates } = useTemplateActions()
const kind = ref<TemplateKind>('all')
const shown = computed(() => RULE_TEMPLATES.filter((template) => kind.value === 'all' || template.kinds.includes(kind.value)))
const picked = ref<WorkflowTemplateInfo | null>(null)
const dialogOpen = ref(false)

function start(template: RuleTemplate) {
  const how = template.start
  if ('form' in how) {
    emit('picked')
    return void router.replace({ name: 'automations', query: { new: how.form } })
  }
  if ('scheme' in how) return void router.push({ name: 'workflow-new', query: { template: how.scheme } })
  picked.value = templates.data.value?.find((info) => info.id === how.gallery) ?? null
  dialogOpen.value = Boolean(picked.value)
}
</script>

<template>
  <div class="grid gap-4" data-templates-page>
    <ToggleGroup
      :model-value="kind"
      type="single"
      variant="chip"
      :spacing="2"
      class="min-w-0 flex-nowrap justify-start overflow-x-auto"
      data-tour="templates-kinds"
      :aria-label="t('automations.templates.kinds')"
      @update:model-value="(value) => value && (kind = value as TemplateKind)"
    >
      <ToggleGroupItem v-for="item in TEMPLATE_KINDS" :key="item" :value="item" class="shrink-0 px-3">
        {{ t(`automations.templates.kind.${item}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <Card flush class="overflow-hidden" data-tour="templates-list">
      <ul>
        <li v-for="template in shown" :key="template.id" class="border-b border-border last:border-b-0" :data-template="template.id">
          <Button
            variant="ghost"
            class="h-auto w-full justify-start gap-3 rounded-none px-4 py-3 text-left font-normal whitespace-normal"
            :disabled="'gallery' in template.start && templates.isPending.value"
            @click="start(template)"
          >
            <IconBadge :icon="template.icon" size="md" />
            <span class="grid min-w-0 flex-1">
              <span class="text-base font-medium">{{ t(`automations.templates.${template.id}.title`) }}</span>
              <span class="text-sm text-muted-foreground">{{ t(`automations.templates.${template.id}.hint`) }}</span>
            </span>
            <ChevronRight class="size-5 shrink-0 text-muted-foreground" />
          </Button>
        </li>
      </ul>
    </Card>
    <TemplateDialog v-model:open="dialogOpen" :template="picked" />
  </div>
</template>
