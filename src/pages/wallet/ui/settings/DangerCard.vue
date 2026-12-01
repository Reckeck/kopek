<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { parseError } from '@/shared/api/ipc'
import { notify } from '@/shared/lib/notify'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'

import { useStoreArchive, useStoreDelete } from '../../model/use-store-edit'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Опасная зона» of board 1025421: change the kind or merge (`change`), archive, and delete — the
 * last only for an account with no operations and no sub-accounts («только пустой»).
 */
const props = defineProps<{ overview: StoreOverview }>()
const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()
const router = useRouter()

const store = computed(() => props.overview.store)
const empty = computed(() => props.overview.tx_count === 0 && props.overview.children.length === 0)
const archiveOpen = ref(false)
const deleteOpen = ref(false)
const inUse = ref(false)
const archive = useStoreArchive()
const remove = useStoreDelete()

const leave = () => void router.push({ name: 'money-wealth' })
const confirmArchive = () => archive.mutate(store.value.id, { onSuccess: leave })
const refuseDelete = (err: unknown) => {
  if (parseError(err).code === 'STORE_IN_USE') inUse.value = true
  else notify.error(err, 'accountSettings.deleteFailed')
}
const confirmDelete = () => remove.mutate(store.value.id, { onSuccess: leave, onError: refuseDelete })
const openDelete = () => {
  inUse.value = false
  deleteOpen.value = true
}
</script>

<template>
  <SettingsCard :title="t('accountSettings.danger')" data-tour="account-settings-danger">
    <SettingsRow :label="t('accountSettings.change.row')" data-account-change @click="emit('change')" />
    <SettingsRow v-if="!store.archived" :label="t('accountSettings.archive.row')" @click="archiveOpen = true" />
    <SettingsRow
      :label="t('accountSettings.delete.row')"
      :value="empty ? undefined : t('accountSettings.delete.onlyEmpty')"
      tone="destructive"
      :disabled="!empty"
      @click="openDelete"
    />
    <ConfirmDialog
      v-model:open="archiveOpen"
      overlay="account-archive"
      :title="t('accountSettings.archive.title', { name: store.name })"
      :description="t('accountSettings.archive.body')"
      :confirm-label="t('accountSettings.archive.row')"
      :pending="archive.isPending.value"
      @confirm="confirmArchive"
    />
    <ConfirmDialog
      v-model:open="deleteOpen"
      overlay="account-delete"
      :title="inUse ? t('accountSettings.inUse.title', { name: store.name }) : t('accountSettings.delete.title', { name: store.name })"
      :description="inUse ? t('accountSettings.inUse.body') : t('accountSettings.delete.body')"
      :confirm-label="inUse ? t('accountSettings.archive.row') : t('accountSettings.delete.row')"
      :pending="inUse ? archive.isPending.value : remove.isPending.value"
      data-delete-dialog
      @confirm="inUse ? confirmArchive() : confirmDelete()"
    />
  </SettingsCard>
</template>
