<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { UserRound } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { useIsPhone } from '@/shared/lib/phone'
import { useVaultStore } from '@/shared/store/vault'

import ProfileMenuList from './ProfileMenuList.vue'
import VaultCard from './VaultCard.vue'
import { useProfileMenu } from './use-profile-menu'

/**
 * The profile menu (boards 961270 desktop, 432122 phone; owner 27.11, Q18): a sheet named after the vault, a dialog
 * in the middle on a desktop and a bottom sheet on a phone. On top the vault card with live facts and the vault's
 * actions (board 1040680), then the navigation rows — on a desktop without the ones its sidebar has. A dot on the
 * button: sync in trouble.
 */
const { t } = useI18n()
const { open, attention, vaultName, entries, vaultEntries, raise } = useProfileMenu()
/** The sandbox is a copy for trying things out: it has no level, sync or backups of its own to show. */
const vault = useVaultStore()
/** A phone fits the card and the six rows in one sheet: the rows take the dense size there. */
const phone = useIsPhone()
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
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3">
      <VaultCard v-if="!vault.sandbox" :open="open" :actions="vaultEntries" @raise="raise" />
      <ProfileMenuList :entries="entries" :compact="phone" />
    </div>
  </Dialog>
</template>
