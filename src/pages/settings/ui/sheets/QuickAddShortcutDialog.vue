<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy } from 'lucide-vue-next'

import { copyText } from '@/shared/lib/clipboard'
import { required, useFormValidation } from '@/shared/lib/form'
import { useSettingsStore } from '@/shared/store/settings'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Skeleton } from '@/shared/ui/skeleton'

import { combinationOf } from '../../lib/shortcut'
import { useQuickAddShortcut } from '../../model/use-quick-add-shortcut'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «Быстрая операция»: the key that opens «+ Операция» from any program. Press the combination in the field (Backspace
 * clears it), «Сохранить»; «Выключить» removes it. Where the system gives no global keys (Wayland) the sheet shows the
 * line for the compositor's config instead.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const settings = useSettingsStore()
const { support, save, refusal } = useQuickAddShortcut()

const draft = ref('')
watch(
  open,
  (now) => {
    if (now) draft.value = settings.app?.quick_add_shortcut ?? ''
  },
  { immediate: true },
)
const binding = computed(() => `bind = SUPER SHIFT, A, exec, ${support.data.value?.launch_command ?? 'kopek --quick-add'}`)

function record(event: KeyboardEvent) {
  if (event.key === 'Tab') return
  event.preventDefault()
  if (event.key === 'Backspace' || event.key === 'Delete') draft.value = ''
  else draft.value = combinationOf(event) ?? draft.value
}
const check = useFormValidation(() => ({
  shortcut: required(draft.value) ?? (draft.value === settings.app?.quick_add_shortcut ? t('quickAdd.unchanged') : null),
}))
function submit(shortcut: string | null) {
  save.mutate(shortcut, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('quickAdd.settingsTitle')" :description="t('quickAdd.settingsHint')" size="sheet" plain overlay="settings-quick-add">
    <div class="grid gap-4" data-settings-quick-add>
      <Skeleton v-if="support.isPending.value" class="h-28 w-full" />
      <div v-else-if="support.data.value && !support.data.value.global_keys" class="grid gap-2">
        <p class="text-sm">{{ t('quickAdd.waylandHint') }}</p>
        <Scroller as="code" orientation="horizontal" :fade="false" class="block rounded-md bg-muted px-3 py-2 font-mono text-xs">{{ binding }}</Scroller>
        <Button variant="outline" size="lg" class="gap-2" @click="copyText(binding, 'quickAdd.copied')">
          <Copy class="size-4" />{{ t('quickAdd.copy') }}
        </Button>
        <p class="text-xs text-muted-foreground">{{ t('quickAdd.waylandWhere') }}</p>
      </div>
      <template v-else>
        <FormField for="quick-add-shortcut" :label="t('quickAdd.shortcut')" required :error="check.error('shortcut') ?? refusal">
          <Input id="quick-add-shortcut" v-model="draft" class="font-mono" :placeholder="t('quickAdd.shortcutPlaceholder')" @keydown="record" />
        </FormField>
        <div class="grid grid-cols-2 gap-2">
          <Button size="lg" :loading="save.isPending.value" data-quick-add-save @click="check.submit(() => submit(draft), $event)">
            {{ t('actions.save') }}
          </Button>
          <Button variant="outline" size="lg" :disabled="!settings.app?.quick_add_shortcut" data-quick-add-off @click="submit(null)">
            {{ t('quickAdd.turnOff') }}
          </Button>
        </div>
      </template>
    </div>
  </Dialog>
</template>
