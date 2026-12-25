<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { DetailPanelScroll } from '@/shared/ui/detail-panel'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

/**
 * The frame every goal form shares (Q116): the fields as a sentence (the slot), the name — the human default, editable —
 * the summary line, then «Сохранить» and «Проверить» of one height.
 * In a detail panel the fields (and the run list under them) are the part that scrolls; the buttons stay pinned under them.
 * «Удалить» is the host's «⋯» (`AutomationGoalForm.remove`).
 */
const props = defineProps<{
  formId: string
  summary: string
  placeholder: string
  saving: boolean
  checking?: boolean
  /** «Проверить» plays it on a copy; `false` hides it where the engine has no dry run. */
  checkable: boolean
  /** A reminder is named by its own text: no separate name field. */
  nameless?: boolean
}>()
const name = defineModel<string>('name', { required: true })
const emit = defineEmits<{ save: [event: Event]; check: [] }>()
defineSlots<{ default(): unknown; after?(): unknown }>()
const { t } = useI18n()
</script>

<template>
  <form :id="props.formId" class="flex min-h-0 min-w-0 flex-1 flex-col gap-4 pt-1 pb-4" data-goal-form novalidate @submit.prevent="emit('save', $event)">
    <DetailPanelScroll class="-mx-1 grid grid-cols-[minmax(0,1fr)] content-start gap-4 px-1 pointer-fine:-me-3">
    <slot />
    <FormField v-if="!props.nameless" :for="`${props.formId}-name`" :label="t('automationGoals.name.label')" data-tour="goal-name">
      <Input :id="`${props.formId}-name`" v-model="name" :placeholder="props.placeholder" data-goal-name />
    </FormField>
    <p class="min-h-5 text-sm text-muted-foreground" data-goal-summary>{{ props.summary }}</p>
    <slot name="after" />
    </DetailPanelScroll>
    <div class="flex shrink-0 items-center gap-2" data-tour="goal-actions">
      <Button type="submit" class="flex-1" :loading="props.saving" data-goal-save>{{ t('actions.save') }}</Button>
      <Button
        v-if="props.checkable"
        type="button"
        variant="outline"
        class="flex-1"
        :loading="props.checking"
        data-goal-check
        @click="emit('check')"
      >
        {{ t('automationGoals.check') }}
      </Button>
    </div>
  </form>
</template>
