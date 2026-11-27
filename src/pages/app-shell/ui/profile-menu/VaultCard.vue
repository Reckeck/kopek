<script setup lang="ts">
import { toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { Archive, ChevronRight, RefreshCw, ShieldCheck } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'

import ProfileMenuList from './ProfileMenuList.vue'
import type { ProfileEntry } from './use-profile-menu'
import { useVaultCard } from './use-vault-card'

/**
 * The vault card on top of the profile menu (owner, 27.11, Q18 «оставить, сделать полезным»): live facts — the
 * protection level with «Повысить ›», the last sync with the devices, the last backup with «Сохранить копию» — then
 * the vault's actions of board 1040680 (switch, send to another device, forget) as rows of the card.
 */
const props = defineProps<{ open: boolean; actions: ProfileEntry[] }>()
const emit = defineEmits<{ raise: [] }>()
const { t } = useI18n()
const card = useVaultCard(toRef(props, 'open'))
</script>

<template>
  <Card flush class="overflow-hidden" data-vault-card data-tour="profile-vault-card">
    <div class="grid divide-y divide-border [&>*]:min-w-0 [&>*]:px-4">
      <div class="flex items-center gap-3" data-vault-fact="level">
        <ListRow :icon="ShieldCheck" :title="t('profile.card.level')" :subtitle="card.level.value || '—'" class="min-w-0 flex-1" />
        <Button v-if="card.canRaise.value" variant="ghost" size="sm" class="shrink-0 gap-1" data-vault-raise @click="emit('raise')">
          {{ t('profile.card.raise') }}<ChevronRight class="size-4" aria-hidden="true" />
        </Button>
      </div>
      <div data-vault-fact="sync">
        <ListRow :icon="RefreshCw" :title="t('profile.card.sync')" :subtitle="card.sync.value || '—'" />
      </div>
      <div class="flex items-center gap-3" data-vault-fact="backup">
        <ListRow :icon="Archive" :title="t('profile.card.backup')" :subtitle="card.backup.value || '—'" class="min-w-0 flex-1" />
        <Button
          variant="outline"
          size="sm"
          class="shrink-0"
          :loading="card.backupNow.isPending.value"
          data-vault-backup
          @click="card.backupNow.mutate()"
        >
          {{ t('profile.card.backupNow') }}
        </Button>
      </div>
    </div>
    <div v-if="props.actions.length" class="border-t border-border">
      <ProfileMenuList :entries="props.actions" :bleed="false" compact />
    </div>
  </Card>
</template>
