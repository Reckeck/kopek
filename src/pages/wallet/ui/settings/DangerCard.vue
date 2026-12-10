<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { parseError } from '@/shared/api/ipc'
import { notify } from '@/shared/lib/notify'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'

import { useStoreArchive, useStoreDelete } from '../../model/use-store-edit'
import DeleteAccountDialog from './DeleteAccountDialog.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Опасная зона» of board 1025421: change the kind or merge (`change`), archive, and delete — never disabled: the
 * dialog of the delete lists what still holds the account (`DeleteAccountDialog`).
 */
const props = defineProps<{ overview: StoreOverview }>()
const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()
const router = useRouter()

const store = computed(() => props.overview.store)
const archiveOpen = ref(false)
const deleteOpen = ref(false)
const archive = useStoreArchive()
const remove = useStoreDelete()

const leave = () => void router.push({ name: 'money-wealth' })
const confirmArchive = () => archive.mutate(store.value.id, { onSuccess: leave })
const queryClient = useQueryClient()
/** A link appeared meanwhile: the dialog reads the list again and shows it instead of a toast. */
const refuseDelete = (err: unknown) => {
  if (parseError(err).code === 'STORE_IN_USE') void queryClient.invalidateQueries({ queryKey: ['store-links', store.value.id] })
  else notify.error(err, 'accountSettings.deleteFailed')
}
const confirmDelete = () => remove.mutate(store.value.id, { onSuccess: leave, onError: refuseDelete })
const cash = computed(() => store.value.kind === 'cash' && !store.value.parent_id)
const archiveFromDelete = () => {
  deleteOpen.value = false
  confirmArchive()
}
</script>

<template>
  <SettingsCard :title="t('accountSettings.danger')" data-tour="account-settings-danger">
    <SettingsRow :label="t('accountSettings.change.row')" data-account-change @click="emit('change')" />
    <SettingsRow v-if="!store.archived" :label="t('accountSettings.archive.row')" @click="archiveOpen = true" />
    <SettingsRow
      :label="t('accountSettings.delete.row')"
      :value="cash ? t('accountSettings.delete.cash') : undefined"
      tone="destructive"
      :disabled="cash"
      data-account-delete
      @click="deleteOpen = true"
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
    <DeleteAccountDialog
      v-model:open="deleteOpen"
      :store="store"
      :deleting="remove.isPending.value"
      :archiving="archive.isPending.value"
      @confirm="confirmDelete"
      @archive="archiveFromDelete"
    />
  </SettingsCard>
</template>
