<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { FolderOpen, Lock } from 'lucide-vue-next'

import { VaultDeleteDialog } from '@/features/vault-delete'
import { useVaultForget, useVaultRelocate } from '@/features/vault-forget'
import { VaultUnlockDialog, VaultUnlockForm } from '@/features/vault-unlock'
import { cn } from '@/shared/lib/utils'
import { useVaultStore } from '@/shared/store/vault'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { openedAt } from './lib/opened-at'
import RecentVaultList from './RecentVaultList.vue'
import RecentVaultMissing from './RecentVaultMissing.vue'

/**
 * The way in (boards 394375 phone, 394690 desktop): the lock in a circle — red after a wrong password (394467) —
 * the vault's name and when it was opened here, its password and «Открыть». The other vaults of the history are one
 * tap away, in the «Хранилища» sheet; the page puts the links («Другое хранилище», create, sandbox) under it.
 */
const { t, locale } = useI18n()
const vault = useVaultStore()
const { forget, clear } = useVaultForget()
const relocate = useVaultRelocate()

const unlockOpen = ref(false)
/** The vault the dialog opens; `null` lets the user pick any file. */
const unlockPath = ref<string | null>(null)
const picked = ref<string | null>(null)
const listOpen = defineModel<boolean>('listOpen', { default: false })
const failed = ref(false)
/** The in-app vault the question `Delete vault` is about. */
const deleteTarget = ref<RecentVault | null>(null)
const deleteOpen = ref(false)

onMounted(async () => {
  // `status` doubles as "is the default location free?" for the create dialog.
  await vault.refreshStatus().catch(() => {})
  await load()
})

/** A failed read shows the error with a retry, never the first-run welcome. */
async function load() {
  await vault.loadRecents().catch(() => {})
}

/** The vault on the screen: the one picked, else the last opened whose file is still there, else the last one. */
const current = computed(
  () =>
    vault.recents.find((recent: RecentVault) => recent.path === picked.value) ??
    vault.recents.find((recent: RecentVault) => recent.exists) ??
    vault.recents[0] ??
    null,
)
const missing = computed(() => current.value !== null && !current.value.exists)
const plain = computed(() => current.value !== null && !current.value.encrypted)
const name = computed(() => (current.value ? nameOf(current.value) : ''))
const opened = computed(() => {
  const when = current.value ? openedAt(current.value.last_opened, locale.value) : ''
  return when ? t('unlockScreen.opened', { when }) : ''
})

function nameOf(recent: RecentVault): string {
  return recent.display_name || recent.path.split(/[\\/]/).pop() || recent.path
}
function pick(path: string) {
  picked.value = path
  failed.value = false
  listOpen.value = false
}
function openUnlock(path: string | null) {
  listOpen.value = false
  unlockPath.value = path
  unlockOpen.value = true
}
function forgetRow(recent: RecentVault) {
  forget.mutate({ path: recent.path, name: nameOf(recent) })
}
function askDelete(recent: RecentVault) {
  deleteTarget.value = recent
  deleteOpen.value = true
}
/** `Find file…`: the row points at the file found, which the screen then shows. */
function findFile(recent: RecentVault) {
  relocate.mutate(recent.path, {
    onSuccess: (found) => {
      if (found) picked.value = found
    },
  })
}
/** Everything but the vault on the screen goes; the list stays open. */
function clearHistory() {
  const keep = current.value?.path
  const rest = vault.recents
    .filter((recent: RecentVault) => recent.path !== keep && !recent.in_app_folder)
    .map((recent: RecentVault) => ({ path: recent.path, name: nameOf(recent) }))
  if (rest.length) clear.mutate(rest)
}
</script>

<template>
  <section class="grid w-full max-w-sm justify-items-center gap-4 md:max-w-105" data-unlock-card data-tour="unlock-card">
    <template v-if="current">
      <span
        :class="cn('grid size-12 place-items-center rounded-full md:size-16', failed ? 'bg-destructive-soft text-destructive' : 'bg-muted text-muted-foreground')"
        aria-hidden="true"
      >
        <Lock class="size-5 md:size-6" :stroke-width="1.75" />
      </span>
      <div class="grid justify-items-center gap-3 text-center">
        <h1 class="text-xl font-medium" data-unlock-title>{{ name }}</h1>
        <p v-if="opened && !failed" class="text-sm text-muted-foreground">{{ opened }}</p>
      </div>
      <RecentVaultMissing
        v-if="missing"
        class="w-full"
        :recent="current"
        card
        :finding="relocate.isPending.value"
        @find="findFile(current)"
        @forget="forgetRow(current)"
      />
      <VaultUnlockForm class="w-full" :path="current.path" :plain="plain" :disabled="missing" @failed="failed = $event" />
    </template>

    <div v-else class="grid w-full justify-items-start gap-2">
      <template v-if="vault.recentsError">
        <p class="text-sm text-destructive" data-recents-error>{{ t('auth.recentsFailed') }}</p>
        <Button variant="outline" data-recents-retry @click="load">{{ t('actions.retry') }}</Button>
      </template>
      <Button variant="outline" class="w-full justify-start gap-2" @click="openUnlock(null)">
        <FolderOpen class="size-4" />
        {{ t(vault.appStorage ? 'auth.importFile' : 'auth.openOther') }}
      </Button>
    </div>
  </section>

  <Dialog v-model:open="listOpen" :title="t('unlockScreen.vaults')" size="sheet" plain overlay="unlock-vaults">
    <div class="grid gap-3" data-tour="unlock-recents">
      <RecentVaultList
        :selected="current?.path ?? null"
        @pick="pick"
        @forget="forgetRow"
        @remove="askDelete"
        @clear="clearHistory"
        @other="openUnlock(null)"
      />
      <slot name="sheet" />
    </div>
  </Dialog>
  <VaultUnlockDialog v-model:open="unlockOpen" :path="unlockPath" />
  <VaultDeleteDialog v-model:open="deleteOpen" :recent="deleteTarget" />
</template>
