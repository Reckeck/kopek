<script setup lang="ts">
import { useMutation } from '@tanstack/vue-query'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Theme } from '@/shared/lib/theme/types'
import { useSettingsStore } from '@/shared/store/settings'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

import {
  createDraft,
  ratioText,
  fieldProblems,
  isSavable,
  nameProblem,
  saveDraft,
  TOKEN_GROUPS,
  validateDraft,
} from '../model/draft'
import { exportDraft } from '../model/export'
import ColorField from './ColorField.vue'
import RadiusField from './RadiusField.vue'
import ThemePreview from './ThemePreview.vue'

/**
 * Editor of a custom theme (CE1-CE4, CE6): a draft copied from any theme, tokens in groups with a colour
 * input plus a text field (radius: slider), validity per field and live contrast. Nothing is stored before Save;
 * a live preview scoped to its own element (CE3) and «Apply» (save + select in the slot);
 * errors never save, a contrast warning needs «Use anyway», a URL theme becomes a local copy after confirmation.
 */
const props = defineProps<{ base: Theme; entry?: ThemeEntry }>()
const emit = defineEmits<{ saved: [ThemeEntry]; cancel: [] }>()

const { t } = useI18n()
const draft = reactive(createDraft(props.base, props.entry))
const validation = computed(() => validateDraft(draft))
const problems = computed(() => fieldProblems(validation.value))
const failing = computed(() => validation.value.contrast)
const attempted = ref(false)
type Step = 'local' | 'warning'
const step = ref<Step | null>(null)
const localConfirmed = ref(false)
const warningConfirmed = ref(false)

const submitLabel = computed(() => {
  if (step.value === 'local') return t('themeEditor.makeCopy')
  return step.value === 'warning' ? t('themeEditor.useAnyway') : t('actions.save')
})

const settingsStore = useSettingsStore()
const applying = ref(false)

/** The slot the theme goes to: the pair slot of its mode under Auto, else the single picker (switching to its mode). */
function slotPatch(id: string): Partial<UpdateAppSettingsInput> {
  if (settingsStore.theme === 'auto') return draft.mode === 'dark' ? { theme_dark_id: id } : { theme_light_id: id }
  return { theme: draft.mode, theme_id: id }
}

const save = useMutation({
  mutationFn: (acceptWarning: boolean) => saveDraft(draft, acceptWarning),
  meta: { success: (data) => t('themeEditor.saved', { name: (data as ThemeEntry).name }), error: 'themeEditor.saveFailed' },
})

const apply = useMutation({
  mutationFn: async (acceptWarning: boolean) => {
    const entry = await saveDraft(draft, acceptWarning)
    await settingsStore.updateApp(slotPatch(entry.id))
    return entry
  },
  meta: { success: (data) => t('themeEditor.applied', { name: (data as ThemeEntry).name }), error: 'themeEditor.applyFailed' },
})

/** CE5: the save dialog and the file write happen in Rust; only the dialog's path is ever written to. */
const exportFile = useMutation({
  mutationFn: () => exportDraft(draft),
  meta: {
    success: (data) => (data ? { text: t('themeEditor.exported'), description: data as string } : ''),
    error: 'themeEditor.exportFailed',
  },
})

function exportTheme() {
  attempted.value = true
  if (isSavable(draft, validation.value)) exportFile.mutate()
}

/** The last draft that passed validation: the preview keeps showing it while a field is mid-edit and invalid. */
const previewTokens = ref(validation.value.theme?.tokens ?? { ...props.base.tokens })
watch(validation, (next) => {
  if (next.errors.length === 0 && next.theme) previewTokens.value = next.theme.tokens
})

/** The confirmation still owed before storing, in order: local copy of a URL theme, then the contrast warning. */
function owed(): Step | null {
  if (draft.fromUrl && !localConfirmed.value) return 'local'
  return validation.value.contrastWarning && !warningConfirmed.value ? 'warning' : null
}

/** Asks the next owed question, or stores the draft when nothing is owed. */
function proceed() {
  step.value = owed()
  if (step.value === null) {
    const action = applying.value ? apply : save
    action.mutate(warningConfirmed.value, { onSuccess: (entry) => emit('saved', entry) })
  }
}

function submit(applyNow = false) {
  applying.value = applyNow
  attempted.value = true
  if (isSavable(draft, validation.value)) proceed()
}

function confirm() {
  if (step.value === 'local') localConfirmed.value = true
  else warningConfirmed.value = true
  proceed()
}

/** An edit after the warning was shown makes the old «Use anyway» stale: it is asked again. */
watch(validation, () => {
  warningConfirmed.value = false
  if (step.value === 'warning') step.value = null
})
</script>

<template>
  <form class="grid gap-4" data-theme-editor @submit.prevent="step ? confirm() : submit()">
    <div class="grid gap-1">
      <span class="text-sm font-medium">{{ t('themeEditor.name') }}</span>
      <Input v-model="draft.name" maxlength="80" :aria-label="t('themeEditor.name')" :aria-invalid="attempted && nameProblem(draft)" data-theme-editor-name />
    </div>

    <fieldset v-for="group in TOKEN_GROUPS" :key="group.id" class="grid gap-2" :data-theme-editor-group="group.id">
      <legend class="mb-1 text-sm font-medium text-muted-foreground">{{ t(`themeEditor.group.${group.id}`) }}</legend>
      <div class="grid grid-cols-1 gap-2 md:grid-cols-2">
        <RadiusField
          v-if="group.id === 'radius'"
          v-model="draft.tokens['--radius']"
          token="--radius"
          :problem="problems.get('--radius')"
        />
        <template v-else>
          <ColorField
            v-for="token in group.tokens"
            :key="token"
            v-model="draft.tokens[token]"
            :token="token"
            :problem="problems.get(token)"
          />
        </template>
      </div>
    </fieldset>

    <ThemePreview :tokens="previewTokens" :mode="draft.mode" />

    <section class="grid gap-1" data-theme-editor-contrast>
      <h3 class="text-sm font-medium">{{ t('themeEditor.contrast') }}</h3>
      <p v-if="problems.size > 0" class="text-sm text-muted-foreground">{{ t('themeEditor.contrastBlocked') }}</p>
      <p v-else-if="failing.length === 0" class="text-sm text-muted-foreground" data-theme-editor-contrast-ok>
        {{ t('themeEditor.contrastOk') }}
      </p>
      <ul v-else class="grid gap-1 text-sm">
        <li v-for="pair in failing" :key="`${pair.foreground}/${pair.background}`" data-theme-editor-pair>
          {{
            t('themeEditor.pair', {
              foreground: pair.foreground,
              background: pair.background,
              ratio: ratioText(pair.ratio),
              min: pair.min,
            })
          }}
        </li>
      </ul>
    </section>

    <Alert v-if="attempted && !isSavable(draft, validation)" variant="destructive" data-theme-editor-errors>
      <p class="col-start-2">{{ t('themeEditor.fixErrors') }}</p>
    </Alert>
    <Alert v-if="step === 'local'" variant="warning" data-theme-editor-local>
      <p class="col-start-2">{{ t('themeEditor.localCopy') }}</p>
    </Alert>
    <Alert v-if="step === 'warning'" variant="warning" data-theme-editor-confirm>
      <p class="col-start-2">{{ t('themeEditor.confirmWarning') }}</p>
    </Alert>

    <div class="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" @click="emit('cancel')">{{ t('actions.cancel') }}</Button>
      <Button type="button" variant="outline" :loading="exportFile.isPending.value" data-theme-editor-export @click="exportTheme">
        {{ t('themeEditor.export') }}
      </Button>
      <Button type="submit" :loading="save.isPending.value" data-theme-editor-save>{{ submitLabel }}</Button>
      <Button
        type="button"
        variant="secondary"
        :loading="apply.isPending.value"
        data-theme-editor-apply
        @click="step ? confirm() : submit(true)"
      >
        {{ t('themeEditor.apply') }}
      </Button>
    </div>
  </form>
</template>
