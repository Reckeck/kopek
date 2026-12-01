<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { UpdateCheck } from '@/entities/custom-theme'
import type { ThemeMode } from '@/shared/lib/theme/types'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { required, useFormValidation } from '@/shared/lib/form'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Tabs } from '@/shared/ui/tabs'

import { type ThemePreview, useThemeImport } from '../model/use-theme-import'
import ModeChoice from './ModeChoice.vue'
import PairList from './PairList.vue'
import UpdateDiff from './UpdateDiff.vue'
import ValidationList from './ValidationList.vue'

/**
 * Import of a custom theme from a `.css` file or an `https://` address (CS1, CS2), and, with `updateId`,
 * the on-demand update of a URL theme (CS3). Nothing is stored before the user decides: errors block
 * Save, a contrast warning needs an explicit «Use anyway» that names the failing pairs.
 */
const props = defineProps<{ open: boolean; updateId?: string }>()
const emit = defineEmits<{ 'update:open': [boolean]; done: [] }>()

const { t } = useI18n()
const { pickFile, fetchUrl, save, check: checkMutation, apply } = useThemeImport()

const tab = ref('file')
const url = ref('')
const preview = ref<ThemePreview | null>(null)
const mode = ref<ThemeMode>('light')
const update = ref<UpdateCheck | null>(null)
const confirming = ref(false)
const urlForm = useFormValidation(() => ({ url: required(url.value.trim()) }), { resetOn: () => props.open })

const tabs = computed(() => [
  { value: 'file', label: t('themeImport.tab.file') },
  { value: 'url', label: t('themeImport.tab.url') },
])
const updating = computed(() => props.updateId !== undefined)
const validation = computed(() => (updating.value ? update.value?.validation : preview.value?.validation))
const theme = computed(() => validation.value?.theme)
const savable = computed(
  () =>
    validation.value?.errors.length === 0 &&
    theme.value !== undefined &&
    (!updating.value || update.value?.applicable === true),
)
const warned = computed(() => validation.value?.contrastWarning === true)
const busy = computed(() => save.isPending.value || apply.isPending.value)

function reset() {
  tab.value = 'file'
  url.value = ''
  preview.value = null
  update.value = null
  confirming.value = false
}

function show(next: ThemePreview | null) {
  if (!next) return
  preview.value = next
  mode.value = next.validation.theme?.mode ?? 'light'
  confirming.value = false
}

function runCheck(id: string) {
  checkMutation.mutate(id, { onSuccess: (result) => (update.value = result) })
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    reset()
    if (props.updateId) runCheck(props.updateId)
  },
  { immediate: true },
)

watch(tab, () => {
  preview.value = null
  confirming.value = false
})

function finish() {
  emit('done')
  emit('update:open', false)
}

function commit(acceptWarning: boolean) {
  if (updating.value && update.value) {
    apply.mutate(update.value, { onSuccess: finish })
  } else if (preview.value) {
    save.mutate({ preview: preview.value, mode: mode.value, acceptWarning }, { onSuccess: finish })
  }
}

/** A clean theme is stored at once; one with a contrast warning first asks «Use anyway». */
function submit() {
  if (warned.value) confirming.value = true
  else commit(false)
}
</script>

<template>
  <Dialog
    overlay="theme-import"
    size="form"
    :open="props.open"
    :title="updating ? t('themeImport.updateTitle') : t('themeImport.title')"
    @update:open="emit('update:open', $event)"
  >
    <div class="grid gap-3" data-theme-import>
      <template v-if="updating">
        <UpdateDiff v-if="update" :check="update" />
        <p v-else-if="checkMutation.isPending.value" class="text-sm text-muted-foreground">{{ t('themeImport.checking') }}</p>
        <p v-else class="text-sm text-destructive" data-theme-import-check-failed>{{ t('themeImport.checkFailed') }}</p>
      </template>
      <Tabs v-else v-model="tab" :tabs="tabs" fill>
        <template #file>
          <div class="grid gap-2 pt-3">
            <p class="text-sm text-muted-foreground">{{ t('themeImport.fileHint') }}</p>
            <Button variant="outline" :disabled="pickFile.isPending.value" data-theme-import-pick @click="pickFile.mutate(undefined, { onSuccess: show })">
              {{ t('themeImport.pickFile') }}
            </Button>
          </div>
        </template>
        <template #url>
          <form class="grid gap-2 pt-3" @submit.prevent="urlForm.submit(() => fetchUrl.mutate(url, { onSuccess: show }), $event)">
            <p class="text-sm text-muted-foreground">{{ t('themeImport.urlHint') }}</p>
            <div class="flex gap-2">
              <FormField class="flex-1" for="theme-import-url" :error="urlForm.error('url')">
                <Input
                  v-model="url"
                  type="url"
                  inputmode="url"
                  id="theme-import-url"
                  :placeholder="t('themeImport.urlPlaceholder')"
                  :aria-label="t('themeImport.urlLabel')"
                  data-theme-import-url
                />
              </FormField>
              <Button type="submit" variant="outline" :disabled="fetchUrl.isPending.value" data-theme-import-fetch>
                {{ t('themeImport.fetch') }}
              </Button>
            </div>
          </form>
        </template>
      </Tabs>

      <template v-if="!updating && preview">
        <p class="truncate text-sm font-medium" data-theme-import-source>{{ preview.label }}</p>
        <ValidationList :validation="preview.validation" />
        <ModeChoice v-if="theme?.modeGuessed" v-model="mode" />
      </template>

      <Alert v-if="confirming && validation" variant="warning" data-theme-import-confirm>
        <div class="col-start-2 grid gap-1">
          <p class="font-medium">{{ t('themeImport.confirmTitle') }}</p>
          <PairList :pairs="validation.contrast" />
        </div>
      </Alert>
    </div>
    <template #footer>
      <Button variant="outline" @click="emit('update:open', false)">{{ t('actions.cancel') }}</Button>
      <Button v-if="confirming" variant="outline" @click="confirming = false">{{ t('actions.back') }}</Button>
      <Button :disabled="!savable || busy" data-theme-import-save @click="confirming ? commit(true) : submit()">
        {{ confirming ? t('themeImport.useAnyway') : updating ? t('themeImport.update') : t('actions.save') }}
      </Button>
    </template>
  </Dialog>
</template>
