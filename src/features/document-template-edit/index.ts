export { default as TemplateBlockEditor } from './ui/TemplateBlockEditor.vue'
export { default as TemplateBlockList } from './ui/TemplateBlockList.vue'
export { default as TemplatePreview } from './ui/TemplatePreview.vue'
export { useDuplicateTemplate, useResetTemplateBlock, useSaveTemplateVersion } from './model/use-template-edit'
export {
  type BlockHistory,
  pushHistory,
  redoHistory,
  startHistory,
  templateProblems,
  undoHistory,
} from './lib/template-blocks'
