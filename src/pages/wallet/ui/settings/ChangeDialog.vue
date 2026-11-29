<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { GitMerge, Info, Layers, Pencil } from 'lucide-vue-next'

import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { useFormValidation } from '@/shared/lib/form'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useSettingsStore } from '@/shared/store/settings'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { mergeTargets } from '../../model/merge-targets'
import { type ChangeWay, storeChange, useMoveTargets, useStoreChangeApply, useStoreChangePlan } from '../../model/use-store-change'
import ChangeOption from './ChangeOption.vue'
import KindPicker from './KindPicker.vue'

/**
 * «Сменить вид или перенести» (boards 1025591 desktop, 389743 phone): pick a new kind, a parent to
 * move into or an account to merge into; the box under the ways says what the change does
 * (`plan_store_change`), and «Продолжить» makes it (`apply_store_change`) once the account's name is
 * typed. After a merge the account is gone, so the screen goes to the one it was merged into.
 */
const props = defineProps<{ store: Store; txCount: number }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const router = useRouter()

const way = ref<ChangeWay | null>(null)
const kind = ref('')
const parent = ref('')
const mergeTarget = ref('')
const typed = ref('')
watch(open, (now) => {
  if (!now) return
  way.value = null
  kind.value = parent.value = mergeTarget.value = typed.value = ''
})
/** A pick in one way makes it the chosen one and clears the others. */
const picks = { kind, move: parent, merge: mergeTarget }
for (const [name, pick] of Object.entries(picks) as [ChangeWay, typeof kind][]) {
  watch(pick, (value) => {
    if (!value) return
    way.value = name
    for (const [other, otherPick] of Object.entries(picks)) if (other !== name) otherPick.value = ''
  })
}

const storeId = toRef(() => props.store.id)
const tree = useStoreTree(open)
const targets = useMoveTargets(storeId, open)
const nameOf = (id: string) => flattenStoreTree(tree.data.value ?? []).find((node) => node.store.id === id)?.store.name ?? ''
const settings = useSettingsStore()
/** One tree of every account, the source in place and disabled, its bank's own balance first (Q102). */
const merge = computed(() => mergeTargets(tree.data.value ?? [], props.store.id, settings.baseCurrency, t))
/** The picker opens inside the dialog, never past its edge. */
const body = ref<HTMLElement | null>(null)

const target = computed(() => (way.value ? picks[way.value].value : ''))
const change = computed(() => storeChange(way.value, target.value))
const plan = useStoreChangePlan(storeId, change)
const apply = useStoreChangeApply()

const kindLabel = computed(() =>
  (props.store.sub_type ? t(`subType.${props.store.sub_type}`) : t(`stores.kind.${props.store.kind}`)).toLocaleLowerCase(),
)
const subtitles = computed(() => ({
  kind: t('accountSettings.change.kindTo', { from: kindLabel.value, to: kind.value ? t(`stores.kind.${kind.value}`).toLocaleLowerCase() : '…' }),
  move: parent.value ? t('accountSettings.change.moveTo', { name: nameOf(parent.value) }) : t('accountSettings.change.moveHint'),
  merge: mergeTarget.value ? t('accountSettings.change.mergeTo', { name: nameOf(mergeTarget.value) }) : t('accountSettings.change.mergeHint'),
}))
const planError = computed(() => plan.data.value?.error ?? plan.data.value?.conflicts[0]?.message ?? null)
/** What the change does: the backup and the moved operations, the transfers a merge deletes, the undo. */
const backup = computed(() => {
  const moved = plan.data.value?.moved_transactions ?? 0
  const deleted = plan.data.value?.deleted_transfers ?? 0
  return [
    moved > 0 ? t('accountSettings.change.backupMoved', { count: moved }) : t('accountSettings.change.backup', { count: props.txCount }),
    deleted > 0 ? t('accountSettings.change.deletedTransfers', { count: deleted }) : '',
    t('accountSettings.change.undoHint'),
  ].filter(Boolean)
})
const form = useFormValidation(
  () => ({
    way: change.value ? null : t('accountSettings.change.pickFirst'),
    confirm: typed.value.trim() === props.store.name ? null : t('accountSettings.change.mismatch'),
  }),
  { resetOn: open },
)

function proceed(event: Event) {
  form.submit(() => {
    const picked = change.value
    if (picked && plan.isSuccess.value && !planError.value) applyChange(picked)
  }, event)
}

function applyChange(picked: StoreChange) {
  const merged = way.value === 'merge' ? mergeTarget.value : ''
  apply.mutate(
    { store_id: props.store.id, change: picked },
    {
      onSuccess: () => {
        open.value = false
        if (merged) void router.push({ name: 'wallet', params: { id: merged } })
      },
    },
  )
}
</script>

<template>
  <Dialog v-model:open="open" overlay="account-change" size="confirm" :title="t('accountSettings.change.title')">
    <form ref="body" class="flex flex-col gap-3" @submit.prevent="proceed">
      <div class="flex flex-col">
        <KindPicker v-model="kind" :current="props.store.kind">
          <ChangeOption :icon="Pencil" :title="t('accountSettings.change.kind')" :subtitle="subtitles.kind" :picked="way === 'kind'" />
        </KindPicker>
        <StoreNodeSelect v-model="parent" :nodes="targets.data.value?.parents ?? []" :placeholder="t('accountSettings.change.move')">
          <template #trigger>
            <ChangeOption :icon="Layers" :title="t('accountSettings.change.move')" :subtitle="subtitles.move" :picked="way === 'move'" />
          </template>
        </StoreNodeSelect>
        <StoreNodeSelect
          v-model="mergeTarget"
          :nodes="merge.nodes"
          :marks="merge.marks"
          :by-purpose="false"
          :boundary="body"
          :placeholder="t('accountSettings.change.merge')"
        >
          <template #trigger>
            <ChangeOption data-change-way="merge" :icon="GitMerge" :title="t('accountSettings.change.merge')" :subtitle="subtitles.merge" :picked="way === 'merge'" />
          </template>
        </StoreNodeSelect>
      </div>
      <p v-if="form.error('way')" class="text-xs text-destructive" role="alert">{{ form.error('way') }}</p>
      <Alert v-if="planError" variant="destructive">
        <Info />
        <AlertDescription>{{ planError }}</AlertDescription>
      </Alert>
      <Alert v-else class="border-transparent bg-muted text-foreground">
        <Info />
        <AlertDescription class="text-foreground" data-change-summary>
          <p v-for="line in backup" :key="line">{{ line }}</p>
        </AlertDescription>
      </Alert>
      <FormField for="account-change-confirm" :error="form.error('confirm')">
        <template #label>
          <Label for="account-change-confirm" class="text-xs font-medium text-muted-foreground">
            {{ t('accountSettings.change.confirm', { name: props.store.name }) }}
          </Label>
        </template>
        <Input id="account-change-confirm" v-model="typed" autocomplete="off" class="h-12 text-base" />
      </FormField>
      <Button type="submit" class="h-11 w-full" :loading="apply.isPending.value">
        {{ t('accountSettings.change.continue') }}
      </Button>
    </form>
  </Dialog>
</template>
