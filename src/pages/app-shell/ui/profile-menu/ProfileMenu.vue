<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { UserRound } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { useIsPhone } from '@/shared/lib/phone'
import { NotificationList } from '@/widgets/notification-list'

import ProfileMenuList from './ProfileMenuList.vue'
import { useProfileMenu } from './use-profile-menu'

/**
 * The profile menu (boards 961270 desktop, 432122 phone; owner 27.11 Q18, 29.11 Q70): a sheet named after the vault
 * with its protection level under the name, a dialog in the middle on a desktop and a bottom sheet on a phone. One
 * list of rows in one style, every fact on its own row. A dot on the button: sync in trouble.
 */
const { t } = useI18n()
const { open, notificationsOpen, unread, attention, vaultName, vaultLevel, entries } = useProfileMenu()
/** A phone fits every row in one sheet: the rows take the dense size there. */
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
    <span v-else-if="unread" class="absolute right-2 top-2 size-2 rounded-full bg-primary ring-2 ring-background" data-profile-unread />
  </Button>
  <Dialog
    v-model:open="open"
    :title="vaultName"
    :description="vaultLevel || undefined"
    size="sheet"
    overlay="profile-menu"
    plain
  >
    <ProfileMenuList :entries="entries" :compact="phone" />
  </Dialog>
  <NotificationList v-model:open="notificationsOpen" />
</template>
