/**
 * Files and links picked in a form before the operation exists.
 * - `PendingAttachments`: the list with its file and link buttons (`v-model` of `PendingAttachment[]`).
 * - `AttachmentsList`: the files and links of a saved operation: open, save a copy, rename, delete.
 * - `useAttachPending`: attaches them to the operation once it is saved.
 */
export { default as PendingAttachments } from './ui/PendingAttachments.vue'
export { useAttachPending } from './model/use-attach-pending'
export type { PendingAttachment } from './lib/pending-attachment'
export { default as AttachmentsList } from './ui/AttachmentsList.vue'
export { useAttachments } from './model/use-attachments'
export { MAX_ATTACHMENT_BYTES, readPendingFile } from './lib/pending-attachment'
