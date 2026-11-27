<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Info, CloudDownload, RefreshCw, Trash2 } from 'lucide-vue-next'

import { sourceValueText } from '@/entities/data-source'
import { useFormValidation } from '@/shared/lib/form'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ConfirmButton } from '@/shared/ui/confirm-button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'

import { whatText } from '../lib/what-text'
import { useSourceActions } from '../model/use-source-actions'
import { useSourceDraft } from '../model/use-source-draft'
import { useSourcePick } from '../model/use-source-pick'
import SourceNowCard from './SourceNowCard.vue'
import SourcePickDialog from './SourcePickDialog.vue'
import SourceUsesCard from './SourceUsesCard.vue'
import SourceUsesDialog from './SourceUsesDialog.vue'

/**
 * «Источник данных» (boards 1032831 desktop, 478711 phone): the name and the address, «Что взять»
 * (the page picker in a dialog) and «Обновлять»; on the right «Сейчас», «Где используется», the IP
 * warning, «Сохранить» / «Проверить». A saved source also refreshes and deletes here: beside
 * «Проверить» on a desktop, under it on a phone (the page head has no «⋯»). `view` null is a new source.
 */
const props = defineProps<{ view: DataSourceView | null }>()
const emit = defineEmits<{ saved: [view: DataSourceView]; removed: [] }>()
const { t } = useI18n()
const phone = useIsPhone()

const state = useSourceDraft()
const actions = useSourceActions()
const pick = useSourcePick(state, actions)
const form = useFormValidation(() => state.rules())
const pickOpen = ref(false)
const usesOpen = ref(false)

watch(
  () => props.view?.source.id ?? null,
  () => {
    state.load(props.view)
    pick.reset()
    form.reset()
  },
  { immediate: true },
)

const INTERVALS = ['hour', 'day', 'week'] as const
const intervals = computed(() => INTERVALS.map((interval) => ({ value: interval, label: t(`sources.interval.${interval}`) })))
/** In the script, not the template: vue-tsc 3 misreads the `//` of a static attribute. */
const URL_PLACEHOLDER = 'https://'
const what = computed(() => whatText(state, t))
const uses = computed<SourceUse[]>(() => [...state.toDraft().uses, ...state.workflowUses.value])

const id = computed(() => props.view?.source.id ?? null)
const busy = computed(() => actions.refresh.isPending.value || actions.confirm.isPending.value)
const pending = computed(() => (props.view?.source.status === 'pending' ? props.view.source : null))
const refresh = () => id.value && actions.refresh.mutate(id.value)
const confirm = (accept: boolean) => id.value && actions.confirm.mutate({ id: id.value, accept })
const remove = () => id.value && actions.remove.mutate(id.value, { onSuccess: () => emit('removed') })

function save(event: Event) {
  const done = form.submit(() => actions.save.mutate(state.toDraft(), { onSuccess: (view) => emit('saved', view) }), event)
  if (!done && (form.errors.value.target || form.errors.value.column || form.errors.value.multiplier)) pickOpen.value = true
}
</script>

<template>
  <div :class="phone ? 'grid gap-4' : 'grid grid-cols-2 items-start gap-6'" data-source-editor>
    <div class="grid gap-4">
      <p class="text-sm text-muted-foreground">{{ t('sources.editor.lead') }}</p>
      <p v-if="props.view?.source.status === 'broken'" class="text-sm text-destructive">
        {{ t('sources.fixHint', { error: props.view.source.error ?? '' }) }}
      </p>
      <Card flush>
        <div class="grid gap-3 p-4 pt-3" data-tour="source-url">
          <h2 class="pt-1 text-base font-medium">{{ t('sources.editor.source') }}</h2>
          <FormField for="source-name" :label="t('sources.name')" :error="form.error('name')">
            <Input id="source-name" v-model="state.name.value" maxlength="64" class="h-12" :placeholder="t('sources.namePlaceholder')" />
          </FormField>
          <FormField for="source-url" :label="t('sources.url')" :error="form.error('url')">
            <Input id="source-url" v-model="state.url.value" type="url" inputmode="url" class="h-12" :placeholder="URL_PLACEHOLDER" />
          </FormField>
          <div class="grid [&>*:not(:last-child)]:border-b [&>*]:border-border" data-tour="source-method">
            <Button
              type="button"
              variant="ghost"
              class="h-auto w-full justify-between gap-3 rounded-none px-0 py-3 font-normal hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent"
              :data-invalid="form.error('target') ? '' : undefined"
              @click="pickOpen = true"
            >
              <span class="shrink-0 text-body text-muted-foreground">{{ t('sources.editor.what') }}</span>
              <span class="ml-auto min-w-0 truncate text-right text-body font-medium" :class="!what && 'text-muted-foreground'">
                {{ what || t('sources.editor.pick') }}
              </span>
              <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
            </Button>
            <OptionPicker
              v-model="state.interval.value"
              variant="row"
              :label="t('sources.editor.every')"
              :title="t('sources.interval.label')"
              :options="intervals"
            />
          </div>
          <p v-if="form.error('target')" class="text-sm text-destructive">{{ form.error('target') }}</p>
        </div>
      </Card>
    </div>
    <div class="grid gap-4" :class="!phone && 'gap-6'">
      <SourceNowCard :source="props.view?.source ?? null" :tested="pick.result.value" :test-error="pick.testError.value" />
      <SourceUsesCard :uses="uses" @edit="usesOpen = true" />
      <p class="flex items-center gap-3 rounded-xl bg-warning-soft px-4 py-3 text-sm" data-source-ip>
        <Info class="size-5 shrink-0 text-warning" />
        {{ t('sources.editor.ip') }}
      </p>
      <div v-if="pending" class="grid gap-2 rounded-xl border border-dashed border-border p-4 text-sm" data-source-pending>
        <p>{{ t('sources.pendingHint', { value: sourceValueText(pending.pending) ?? '—', previous: sourceValueText(pending.last) ?? '—' }) }}</p>
        <div class="flex flex-wrap gap-2">
          <Button size="sm" :disabled="busy" @click="confirm(true)">{{ t('sources.accept') }}</Button>
          <Button size="sm" variant="outline" :disabled="busy" @click="confirm(false)">{{ t('sources.reject') }}</Button>
        </div>
      </div>
      <div class="flex gap-3 [&>*]:h-11" data-tour="source-test">
        <Button class="min-w-0 flex-1" :disabled="actions.save.isPending.value" @click="save">{{ t('actions.save') }}</Button>
        <Button variant="outline" class="min-w-0 flex-1" :disabled="actions.test.isPending.value || !state.url.value.trim()" @click="pick.test">
          <RefreshCw class="size-4" />
          {{ t('sources.test') }}
        </Button>
        <template v-if="id && !phone">
          <Button variant="outline" size="icon" :aria-label="t('sources.refresh')" :title="t('sources.refresh')" :disabled="busy" data-source-refresh @click="refresh">
            <CloudDownload class="size-4" />
          </Button>
          <ConfirmButton class="size-9" :label="t('sources.delete')" :confirm-label="t('sources.deleteConfirm')" @confirm="remove">
            <Trash2 class="size-4" />
          </ConfirmButton>
        </template>
      </div>
      <div v-if="id && phone" class="grid gap-2" data-source-phone-actions>
        <Button variant="outline" class="h-11" :disabled="busy" data-source-refresh @click="refresh">
          <CloudDownload class="size-4" />
          {{ t('sources.refresh') }}
        </Button>
        <ConfirmButton show-label class="h-11 w-full text-destructive" :label="t('sources.delete')" :confirm-label="t('sources.deleteConfirm')" @confirm="remove">
          <Trash2 class="size-4" />
        </ConfirmButton>
      </div>
    </div>
    <SourcePickDialog v-model:open="pickOpen" :state="state" :pick="pick" :actions="actions" :form="form" />
    <SourceUsesDialog v-model:open="usesOpen" :state="state" />
  </div>
</template>
