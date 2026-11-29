<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { FormValidation } from '@/shared/lib/form'
import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { Button } from '@/shared/ui/button'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SwitchRow } from '@/shared/ui/switch-row'

import type { SourceDraftState, SourceField } from '../model/use-source-draft'
import type { useSourceActions } from '../model/use-source-actions'
import type { useSourcePick } from '../model/use-source-pick'
import JsonPicker from './JsonPicker.vue'
import MethodFields from './MethodFields.vue'
import PagePicker from './PagePicker.vue'
import RowsPicker from './RowsPicker.vue'

/**
 * «Что взять» of the source editor: the page at the address as the background fetch sees it, a click
 * on the value, the method it became (editable) and how to read the number. «Готово» keeps the pick.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{
  state: SourceDraftState
  pick: ReturnType<typeof useSourcePick>
  actions: ReturnType<typeof useSourceActions>
  form: FormValidation<SourceField>
}>()
const { t } = useI18n()
const preview = computed(() => props.pick.preview.value)
// The page opens by itself once there is an address: the pick is the point of the dialog.
watch(open, (value) => {
  if (value && !preview.value && props.state.url.value.trim()) void props.pick.open()
})
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="source-pick"
    :title="t('sources.editor.what')"
    :description="t('sources.addHint')"
    size="lg"
    form-id="source-pick-form"
    :submit-label="t('sources.editor.done')"
    @submit="open = false"
  >
    <div class="flex flex-wrap items-center gap-2" data-tour="source-picker">
      <p class="min-w-0 flex-1 truncate text-sm text-muted-foreground">{{ props.state.url.value || t('sources.editor.noUrl') }}</p>
      <Button
        type="button"
        variant="outline"
        :disabled="!props.state.url.value.trim()"
        :loading="props.actions.preview.isPending.value"
        @click="props.pick.open"
      >
        {{ t('sources.open') }}
      </Button>
    </div>
    <p v-if="props.pick.previewError.value" class="text-sm text-destructive">{{ props.pick.previewError.value }}</p>
    <template v-if="preview">
      <PagePicker v-if="preview.kind === 'html' && preview.html" :html="preview.html" :selected="props.pick.marked.value" @pick="props.pick.pickElement" />
      <JsonPicker
        v-else-if="preview.kind === 'json' && preview.json"
        :json="preview.json"
        :selected="props.state.path.value"
        @pick="props.pick.pickPath"
      />
      <RowsPicker v-else :rows="preview.rows" :selected="props.state.column.value" @pick="props.pick.pickColumn" />
    </template>

    <MethodFields :state="props.state" :error="props.form.error" />

    <AdvancedFields :label="t('sources.numberFormat')" :default-open="!!props.form.error('multiplier')">
      <div class="grid gap-4 sm:grid-cols-2">
        <SwitchRow
          id="source-comma"
          v-model="props.state.decimalComma.value"
          :label="t('sources.decimalComma')"
          :hint="t('sources.decimalCommaHint')"
          class="sm:col-span-2"
        />
        <FormField
          for="source-multiplier"
          :label="t('sources.multiplier')"
          :hint="t('sources.multiplierHint')"
          required
          :error="props.form.error('multiplier')"
        >
          <Input id="source-multiplier" v-model="props.state.multiplier.value" inputmode="decimal" />
        </FormField>
        <FormField for="source-strip" :label="t('sources.strip')" :hint="t('sources.stripHint')">
          <Input id="source-strip" v-model="props.state.strip.value" />
        </FormField>
      </div>
    </AdvancedFields>
  </FormDialog>
</template>
