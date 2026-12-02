import type { Component } from 'vue'

export interface ModuleRowProps {
  /** The switch's id; the title points at it. */
  id: string
  icon: Component
  title: string
  description: string
  disabled?: boolean
}
