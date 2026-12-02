<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ThemeEditor } from '@/features/theme-editor'
import { AppearanceSettings } from '@/widgets/app-settings'
import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { useAppSetting } from '../../model/use-app-setting'
import { useCurrentTheme } from '../../model/use-current-theme'

/**
 * «Тема» (the «Вид» row): the mode and the palettes with import, reset and delete (`AppearanceSettings`), and the
 * theme editor, which starts from the theme in force (a custom one is edited, a built-in one is copied). The editor
 * is a second layer over the sheet; Back closes the top one.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = useAppSetting()
const { theme, entry } = useCurrentTheme()
const editing = ref(false)
/** The theme editor is the advanced level's; picking a built-in theme stays simple. */
const areas = useAreas()
</script>

<template>
  <Dialog v-model:open="open" :title="t('settings.theme.title')" size="sheet" plain overlay="settings-theme">
    <div class="grid gap-4" data-settings-theme>
      <Button v-if="areas.on.value.advanced" variant="outline" class="justify-self-start" data-theme-edit @click="editing = true">
        {{ t(entry ? 'themeEditor.edit' : 'themeEditor.create') }}
      </Button>
      <AppearanceSettings @change="save.mutate($event)" />
    </div>
  </Dialog>
  <Dialog v-model:open="editing" :title="t('themeEditor.title')" size="form" overlay="settings-theme-editor">
    <ThemeEditor :key="theme.id" :base="theme" :entry="entry" @saved="editing = false" @cancel="editing = false" />
  </Dialog>
</template>
