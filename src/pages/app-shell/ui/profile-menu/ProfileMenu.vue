<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { UserRound } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import ProfileMenuList from './ProfileMenuList.vue'
import { useProfileMenu } from './use-profile-menu'

/**
 * The profile menu (boards 961270 desktop, 432122 phone): a sheet named after the vault, a dialog
 * in the middle on a desktop and a bottom sheet on a phone (the shared `Dialog`, the mockup's
 * `Sheet` look). Everything rare lives here, not in the bottom bar. A tap on the vault's name
 * turns the list to the vault's own actions (board 1040680). A dot on the button: sync in trouble.
 */
const { t } = useI18n()
const { open, view, attention, vaultName, entries, vaultEntries } = useProfileMenu()
const toggleView = () => (view.value = view.value === 'main' ? 'vault' : 'main')
</script>

<template>
  <Button
    variant="ghost"
    size="icon-lg"
    :aria-label="t('profile.open')"
    :title="t('profile.open')"
    class="relative shrink-0"
    data-profile-trigger
    data-tour="profile-trigger"
    @click="open = true"
  >
    <UserRound class="size-5" />
    <span v-if="attention" class="absolute right-2 top-2 size-2 rounded-full bg-destructive ring-2 ring-background" data-profile-dot />
  </Button>
  <Dialog v-model:open="open" :title="vaultName" size="sheet" overlay="profile-menu" plain>
    <template #title>
      <Button
        v-if="vaultEntries.length"
        variant="link"
        class="h-auto max-w-full justify-start truncate p-0 text-left font-[inherit] text-[length:inherit] text-foreground"
        :aria-label="`${vaultName} — ${t('profile.vaultMenu')}`"
        data-profile-vault
        @click="toggleView"
      >
        {{ vaultName }}
      </Button>
      <template v-else>{{ vaultName }}</template>
    </template>
    <ProfileMenuList :entries="view === 'main' ? entries : vaultEntries" />
  </Dialog>
</template>
