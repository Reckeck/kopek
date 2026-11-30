import { computed, type Ref, ref, watch } from 'vue'

import {
  type BlockHistory,
  pushHistory,
  redoHistory,
  startHistory,
  templateProblems,
  undoHistory,
  useResetTemplateBlock,
  useSaveTemplateVersion,
} from '@/features/document-template-edit'

/**
 * The editor's working copy of a template (T146/T147): the blocks with undo / redo, the version they started from,
 * «Проверить» and «Сохранить версию». Reloads when the template or its saved versions change.
 */
export function useTemplateDraft(template: Ref<DocumentTemplate | null>) {
  const history = ref<BlockHistory>(startHistory([]))
  const base = ref(0)
  watch(
    () => [template.value?.id, template.value?.versions.length] as const,
    () => {
      const latest = template.value?.versions.at(-1)
      history.value = startHistory(latest?.blocks ?? [])
      base.value = latest?.version ?? 0
    },
    { immediate: true },
  )
  const blocks = computed<TemplateBlock[]>({
    get: () => history.value.present,
    set: (next) => {
      history.value = pushHistory(history.value, next)
    },
  })
  const saved = computed(() => template.value?.versions.find((entry) => entry.version === base.value)?.blocks ?? [])
  const dirty = computed(() => JSON.stringify(saved.value) !== JSON.stringify(blocks.value))
  const problems = ref<ReturnType<typeof templateProblems> | null>(null)
  const save = useSaveTemplateVersion()
  const reset = useResetTemplateBlock()

  function loadVersion(version: number) {
    const found = template.value?.versions.find((entry) => entry.version === version)
    if (!found) return
    blocks.value = found.blocks
  }
  function check() {
    problems.value = templateProblems(blocks.value)
    return problems.value.length === 0
  }
  function saveVersion() {
    if (!template.value || !check()) return
    save.mutate({ id: template.value.id, blocks: blocks.value })
  }
  function resetBlock(kind: BlockKind) {
    if (template.value) reset.mutate({ id: template.value.id, block: kind })
  }
  return {
    blocks,
    dirty,
    problems,
    canUndo: computed(() => history.value.past.length > 0),
    canRedo: computed(() => history.value.future.length > 0),
    undo: () => {
      history.value = undoHistory(history.value)
    },
    redo: () => {
      history.value = redoHistory(history.value)
    },
    loadVersion,
    check,
    saveVersion,
    resetBlock,
    saving: computed(() => save.isPending.value),
  }
}
