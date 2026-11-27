<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CategorySelect } from '@/entities/category'
import { useCategories } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SwitchRow } from '@/shared/ui/switch-row'

import { type RuleDraft, useRuleMutations } from '../model/use-rule-mutations'

/**
 * A «text → category» rule (the «Правила» card's «Добавить ›» and a rule's row, board 528789): the text to look for in
 * the comment or the contact's name, the category it sends the operation to, and — for a saved rule — on/off and
 * «Удалить» (with «Отменить» in the toast). `category` is where a new rule points first.
 */
const props = defineProps<{ rule: CategorizationRule | null; category?: string; ids: string[] }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { create, update, remove } = useRuleMutations()
const categories = useCategories(open)
const options = computed(() => categoryOptions(categories.data.value, t))

const draft = ref<RuleDraft>({ pattern: '', category: '', active: true })
watch(open, (isOpen) => {
  if (!isOpen) return
  const rule = props.rule
  draft.value = rule ? { pattern: rule.pattern, category: rule.category, active: rule.active } : { pattern: '', category: props.category ?? '', active: true }
})
const validation = useFormValidation(
  () => ({ pattern: required(draft.value.pattern), category: draft.value.category ? null : t('categoriesScreen.rule.pickCategory') }),
  { resetOn: open },
)
const pending = computed(() => create.isPending.value || update.isPending.value)
const close = () => (open.value = false)
function save() {
  if (props.rule) update.mutate({ before: props.rule, draft: draft.value }, { onSuccess: close })
  else create.mutate(draft.value, { onSuccess: close })
}
function drop() {
  if (!props.rule) return
  remove.mutate({ rule: props.rule, ids: props.ids }, { onSuccess: close })
}
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t(props.rule ? 'categoriesScreen.rule.editTitle' : 'categoriesScreen.rule.newTitle')"
    :description="t('categoriesScreen.rule.lead')"
    size="sheet"
    plain
    bare-footer
    overlay="rule-edit"
  >
    <form id="rule-edit" class="grid gap-4" novalidate @submit.prevent="validation.submit(save, $event)">
      <FormField for="rule-edit-pattern" :label="t('categoriesScreen.rule.pattern')" required :error="validation.error('pattern')">
        <Input id="rule-edit-pattern" v-model="draft.pattern" :placeholder="t('categoriesScreen.rule.patternPlaceholder')" />
      </FormField>
      <div class="grid border-b border-border">
        <CategorySelect
          v-model="draft.category"
          :options="options"
          :row-label="t('categoriesScreen.rule.category')"
          :invalid="Boolean(validation.error('category'))"
        />
        <p v-if="validation.error('category')" class="pb-2 text-xs text-destructive">{{ validation.error('category') }}</p>
      </div>
      <SwitchRow
        v-if="props.rule"
        id="rule-edit-active"
        v-model="draft.active"
        plain
        :label="t('categoriesScreen.rule.active')"
        :hint="t('categoriesScreen.rule.activeHint')"
      />
      <Button
        v-if="props.rule"
        type="button"
        variant="ghost"
        class="justify-self-start px-0 text-destructive hover:bg-transparent hover:text-destructive"
        :disabled="remove.isPending.value"
        data-rule-delete
        @click="drop"
      >
        {{ t('categoriesScreen.rule.delete') }}
      </Button>
    </form>
    <template #footer>
      <Button type="submit" form="rule-edit" class="h-11 flex-1" :disabled="pending" :loading="pending">{{ t('actions.save') }}</Button>
      <Button type="button" variant="outline" class="h-11 px-5" @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
