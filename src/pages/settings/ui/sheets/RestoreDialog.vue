<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { useBackups } from '../../model/use-backups'

/**
 * «Восстановить копию?» (board 395799): which copy, that the current data is kept as a copy of its own, then
 * «Восстановить» and «Отмена». The backend keeps the state before as one more copy, so nothing is lost for good.
 */
const props = defineProps<{ backup: VaultBackup | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const backups = useBackups()

function restore() {
  if (!props.backup) return
  backups.restore.mutate(props.backup.name, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('settingsScreen.restore.title')" size="sheet" plain overlay="settings-restore">
    <div class="grid gap-5" data-settings-restore>
      <p class="text-sm text-muted-foreground">
        {{ t('settingsScreen.restore.body', { when: props.backup ? backups.when(props.backup.modified_at) : '' }) }}
      </p>
      <div class="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="lg"
          class="bg-destructive-soft text-destructive"
          :loading="backups.restore.isPending.value"
          @click="restore"
        >
          {{ t('settingsScreen.restore.submit') }}
        </Button>
        <Button variant="outline" size="lg" @click="open = false">{{ t('actions.cancel') }}</Button>
      </div>
    </div>
  </Dialog>
</template>
