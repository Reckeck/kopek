<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { loadCustomThemes } from '@/entities/custom-theme'
import { ThemeImportDialog } from '@/features/theme-import'
import { type CustomThemeItem, ThemePicker } from '@/features/theme-picker'
import { call } from '@/shared/api/ipc'
import { useAreas } from '@/shared/lib/areas'
import { themeOfMode } from '@/shared/lib/theme'
import { getTheme } from '@/shared/lib/theme/registry'
import type { ThemeMode } from '@/shared/lib/theme/types'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Label } from '@/shared/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { useSettingsStore } from '@/shared/store/settings'

/**
 * Appearance block: the Light / Dark / Auto mode and the theme pickers.
 * Light and Dark show one picker (`themeId`); Auto shows the pair
 * (`themeLightId`, `themeDarkId`). Every id stays stored when the mode changes.
 */
const emit = defineEmits<{ change: [patch: Partial<UpdateAppSettingsInput>] }>()

const { t } = useI18n()
const settingsStore = useSettingsStore()
/** Importing a theme is the advanced level's; picking one and resetting stay simple. */
const areas = useAreas()

/** At most this many custom themes (CS6). */
const MAX_CUSTOM_THEMES = 50
const CUSTOM_THEMES_KEY = ['custom-themes'] as const

const queryClient = useQueryClient()
const entries = useQuery({ queryKey: CUSTOM_THEMES_KEY, queryFn: loadCustomThemes })
const customItems = computed<CustomThemeItem[]>(() =>
  (entries.data.value ?? []).flatMap((entry) => {
    const theme = getTheme(entry.id)
    return theme ? [{ theme, contrastWarning: entry.contrastWarning }] : []
  }),
)
const limitReached = computed(() => (entries.data.value?.length ?? 0) >= MAX_CUSTOM_THEMES)

const importOpen = ref(false)
const deleting = ref<CustomThemeItem | null>(null)
const deleteOpen = computed({
  get: () => deleting.value !== null,
  set: (open) => {
    if (!open) deleting.value = null
  },
})

function onConfirm() {
  if (deleting.value) remove.mutate(deleting.value.theme.id)
}

const remove = useMutation({
  mutationFn: async (id: string) => {
    await call('theme_delete', { id })
    await loadCustomThemes()
  },
  onSuccess: (_data, id) => {
    // A slot that held the deleted theme returns to Default (CS6); an empty id clears a slot, null leaves it.
    const patch: Partial<UpdateAppSettingsInput> = {}
    if (settingsStore.themeId === id) patch.theme_id = ''
    if (settingsStore.themeLightId === id) patch.theme_light_id = ''
    if (settingsStore.themeDarkId === id) patch.theme_dark_id = ''
    if (Object.keys(patch).length > 0) emit('change', patch)
    deleting.value = null
    queryClient.invalidateQueries({ queryKey: CUSTOM_THEMES_KEY })
  },
  meta: { success: 'themePicker.deleted', error: 'themePicker.deleteFailed' },
})

const modes: Theme[] = ['light', 'dark', 'auto']

const singleMode = computed<ThemeMode | null>(() => (settingsStore.theme === 'auto' ? null : settingsStore.theme))

/** Always available (CF1, CF4): both slots and the single choice return to Default; the mode stays. */
function resetTheme() {
  emit('change', { theme_id: '', theme_light_id: '', theme_dark_id: '' })
}

function setMode(mode: Theme) {
  if (settingsStore.theme !== mode) emit('change', { theme: mode })
}
</script>

<template>
  <div class="grid gap-4" data-tour="appearance-settings">
    <div class="grid gap-1.5">
      <Label>{{ t('settings.theme.title') }}</Label>
      <ToggleGroup
        type="single"
        variant="segmented"
        :spacing="1"
        class="max-w-full"
        :model-value="settingsStore.theme"
        :aria-label="t('settings.theme.title')"
        @update:model-value="(value) => value && setMode(value as Theme)"
      >
        <ToggleGroupItem v-for="option in modes" :key="option" :value="option" class="h-10 px-3 md:px-5">
          {{ t(`settings.theme.${option}`) }}
        </ToggleGroupItem>
      </ToggleGroup>
    </div>

    <ThemePicker
      v-if="singleMode"
      :custom-themes="customItems"
      :modes="singleMode"
      :selected-id="themeOfMode(settingsStore.themeId, singleMode).id"
      @select="emit('change', { theme_id: $event })"
      @delete="deleting = customItems.find((item) => item.theme.id === $event) ?? null"
    />
    <template v-else>
      <div class="grid gap-1.5" data-slot="light">
        <Label>{{ t('settings.theme.lightSlot') }}</Label>
        <ThemePicker
          modes="light"
          :custom-themes="customItems"
          :selected-id="themeOfMode(settingsStore.themeLightId, 'light').id"
          @select="emit('change', { theme_light_id: $event })"
          @delete="deleting = customItems.find((item) => item.theme.id === $event) ?? null"
        />
      </div>
      <div class="grid gap-1.5" data-slot="dark">
        <Label>{{ t('settings.theme.darkSlot') }}</Label>
        <ThemePicker
          modes="dark"
          :custom-themes="customItems"
          :selected-id="themeOfMode(settingsStore.themeDarkId, 'dark').id"
          @select="emit('change', { theme_dark_id: $event })"
          @delete="deleting = customItems.find((item) => item.theme.id === $event) ?? null"
        />
      </div>
    </template>

    <div class="grid gap-1.5">
      <Button v-if="areas.on.value.advanced" variant="outline" class="justify-self-start" data-theme-import :disabled="limitReached" @click="importOpen = true">
        {{ t('themePicker.import') }}
      </Button>
      <Button variant="outline" class="justify-self-start" data-theme-reset @click="resetTheme">
        {{ t('themePicker.reset') }}
      </Button>
      <p v-if="limitReached" class="text-sm text-muted-foreground" data-theme-limit>
        {{ t('themePicker.limit', { max: MAX_CUSTOM_THEMES }) }}
      </p>
    </div>

    <ThemeImportDialog v-model:open="importOpen" @done="queryClient.invalidateQueries({ queryKey: CUSTOM_THEMES_KEY })" />
    <ConfirmDialog
      v-model:open="deleteOpen"
      :title="t('themePicker.deleteTitle', { name: deleting?.theme.name ?? '' })"
      :description="t('themePicker.deleteBody')"
      :pending="remove.isPending.value"
      @confirm="onConfirm"
    />
  </div>
</template>
