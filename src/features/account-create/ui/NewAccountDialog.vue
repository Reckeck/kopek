<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useStoreTree } from '@/shared/api/queries'
import { Dialog } from '@/shared/ui/dialog'

import type { NewAccountKindInfo } from '../lib/account-kinds'
import { useAccountCreate } from '../model/use-account-create'
import NewAccountForm from './NewAccountForm.vue'
import NewAccountKinds from './NewAccountKinds.vue'

/**
 * «Новый счёт» (boards 388581 → 388875 phone, 1024267 → 1024607 desktop): one question «Что это?» instead of a
 * wizard, then the short form of that kind; a created account opens its page. The vault's one cash account is
 * opened instead of making a second one (the core keeps exactly one).
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const router = useRouter()
const tree = useStoreTree(open)

const picked = ref<NewAccountKindInfo | null>(null)
watch(open, (now) => {
  if (now) picked.value = null
})
const cash = computed(() => (tree.data.value ?? []).find((node) => node.store.kind === 'cash' && !node.store.archived)?.store ?? null)
const title = computed(() => (picked.value ? t(`newAccount.kinds.${picked.value.id}.form`) : t('newAccount.title')))

const create = useAccountCreate((store) => {
  open.value = false
  void router.push({ name: 'wallet', params: { id: store.id } })
})
function pick(info: NewAccountKindInfo) {
  if (info.id === 'cash' && cash.value) {
    open.value = false
    void router.push({ name: 'wallet', params: { id: cash.value.id } })
    return
  }
  picked.value = info
}
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="new-account" :title="title">
    <NewAccountForm v-if="picked" :info="picked" :pending="create.isPending.value" @submit="create.mutate($event)" />
    <NewAccountKinds v-else :cash-name="cash?.name ?? null" @pick="pick" />
  </Dialog>
</template>
