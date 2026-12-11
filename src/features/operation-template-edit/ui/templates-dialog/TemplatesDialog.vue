<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { templateRefusal, useOperationTemplates, useTemplateMutations } from '@/entities/operation-template'
import { StoreNodeSelect, useWalletAsset } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { useFormValidation } from '@/shared/lib/form'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Dialog } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'

import { type TemplateField, draftErrors, draftInput, draftOf } from '../../lib/template-draft'
import { TemplateEditor } from '../template-editor'
import { TemplateList } from '../template-list'

/**
 * «Шаблоны» (BQ11: from the quick add's chips and the regular income's editor): the list, and in place of it the
 * editor of one template; «Сохранить» checks the fields (rule 13)
 * and shows the core's refusal (a taken name) under them. The account's own asset goes into the template, so the quick
 * add writes the operation in it. A dialog over the quick add (a sheet on a phone), so the pickers inside it open over
 * it rather than closing it.
 */
/** `start`: what a new template starts on — the quick form's account and categories. */
const props = withDefaults(defineProps<{ kind?: TemplateKind; start?: { storeId: string; categories: string[] } }>(), {
  kind: 'income',
  start: () => ({ storeId: '', categories: [] }),
})
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const { save } = useTemplateMutations()
const list = useOperationTemplates()
const templates = computed(() => list.data.value ?? [])
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store)))
const editing = ref<OperationTemplate | null | undefined>(undefined)
const draft = ref(draftOf(null, props.kind))
const asset = useWalletAsset(() => draft.value.storeId)
const id = computed(() => editing.value?.id ?? null)
const check = useFormValidation<TemplateField>(() => draftErrors(draft.value, templates.value, id.value))
const shown = computed(() => ({
  name: check.error('name') ?? templateRefusal(save.error.value) ?? undefined,
  category: check.error('category'),
  storeId: check.error('storeId'),
  amount: check.error('amount'),
}))
const title = computed(() =>
  editing.value === undefined ? t('templates.title') : editing.value ? editing.value.name : t('templates.new'),
)

watch(open, (isOpen) => {
  if (!isOpen) editing.value = undefined
})
function edit(template: OperationTemplate | null) {
  editing.value = template
  draft.value = template ? draftOf(template) : { ...draftOf(null, props.kind), storeId: props.start.storeId, categories: [...props.start.categories] }
  check.reset()
  save.reset()
}
function submit(event: Event) {
  check.submit(
    () =>
      save.mutate(
        { id: id.value, template: draftInput(draft.value, asset.value, editing.value) },
        { onSuccess: () => (editing.value = undefined) },
      ),
    event,
  )
}
</script>

<template>
  <Dialog v-model:open="open" :title="title" overlay="quick-templates" size="sheet">
    <TemplateList v-if="editing === undefined" :templates="templates" @edit="edit" />
    <TemplateEditor v-else v-model="draft" :errors="shown" :currency="asset?.symbol ?? ''">
      <template #account="{ invalid }">
        <StoreNodeSelect id="template-store" v-model="draft.storeId" :nodes="nodes" :placeholder="t('quickAdd.toWhich')" :invalid="invalid" class="w-full" />
      </template>
    </TemplateEditor>
    <template v-if="editing !== undefined" #footer>
      <div class="grid w-full grid-cols-2 gap-2">
        <Button type="button" variant="outline" data-template-back @click="editing = undefined">{{ t('templates.back') }}</Button>
        <Button type="button" :disabled="save.isPending.value" data-template-save @click="submit">{{ t('actions.save') }}</Button>
      </div>
    </template>
  </Dialog>
</template>
