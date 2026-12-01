<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { FilePlus2, FolderOpen } from 'lucide-vue-next'

import { parseError } from '@/shared/api/ipc'
import { formatDateTime } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { useVaultLink } from '../../model/use-vault-link'

/**
 * «Внешняя копия»: after every save the vault is copied into a file the user picks (Downloads, a cloud, Syncthing).
 * Off: «Создать файл-копию» and «Выбрать существующий» (its content is replaced). On: where it goes, when it was
 * written, why it stopped if it did, «Сменить» and «Выключить» (the file stays where it is).
 */
const props = defineProps<{ status: VaultLinkStatus | undefined }>()
const open = defineModel<boolean>('open', { required: true })
const { t, te } = useI18n()
const { link, unlink } = useVaultLink()

const busy = computed(() => link.isPending.value || unlink.isPending.value)
/** `CODE: text` from the backend: a known code shows its translation, anything else stays as it came. */
const failure = computed(() => {
  const raw = props.status?.last_error
  if (!raw) return null
  const { code } = parseError(raw)
  return te(`errors.${code}`) ? t(`errors.${code}`) : `${t('vaultLink.lastFailed')}: ${raw}`
})

function pick(existing: boolean) {
  link.mutate(existing, {
    onSuccess: (data) => {
      if (data) open.value = false
    },
  })
}
function turnOff() {
  unlink.mutate(undefined, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('vaultLink.title')" :description="t('vaultLink.hint')" size="sheet" plain overlay="settings-external-copy">
    <div class="grid gap-4" data-settings-external-copy>
      <div v-if="props.status?.linked" class="grid gap-1 text-sm" data-vault-link-status>
        <p class="min-w-0 break-words">
          <span class="font-medium text-success">{{ t('vaultLink.statusOn') }}</span>
          · {{ props.status.display_name }}
          <template v-if="props.status.last_synced_at && !props.status.last_error"> · {{ formatDateTime(props.status.last_synced_at) }}</template>
        </p>
        <p v-if="failure" role="alert" class="text-xs text-destructive">{{ failure }}</p>
      </div>
      <p v-else class="text-sm font-medium text-muted-foreground">{{ t('vaultLink.statusOff') }}</p>

      <div v-if="props.status?.linked" class="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" :disabled="busy" :loading="link.isPending.value" data-vault-link-change @click="pick(false)">
          {{ t('vaultLink.change') }}
        </Button>
        <Button variant="outline" size="lg" :disabled="busy" :loading="unlink.isPending.value" data-vault-link-off @click="turnOff">
          {{ t('vaultLink.turnOff') }}
        </Button>
      </div>
      <div v-else class="grid gap-2">
        <Button variant="outline" size="lg" class="gap-2" :disabled="busy" data-vault-link-create @click="pick(false)">
          <FilePlus2 class="size-4" />
          {{ t('vaultLink.createCopy') }}
        </Button>
        <Button variant="outline" size="lg" class="gap-2" :disabled="busy" data-vault-link-existing @click="pick(true)">
          <FolderOpen class="size-4" />
          {{ t('vaultLink.pickExisting') }}
        </Button>
        <p class="text-xs text-muted-foreground">{{ t('vaultLink.pickExistingHint') }}</p>
      </div>
    </div>
  </Dialog>
</template>
