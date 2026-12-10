export type Side = 'left' | 'right'

export interface War {
  id: string
  title: string
  left_label: string
  right_label: string
  left_total: number
  right_total: number
}

export const DEFAULT_WARS: War[] = [
  { id: 'tabs-spaces', title: 'Tabs vs Spaces', left_label: 'Tabs', right_label: 'Spaces', left_total: 0, right_total: 0 },
  { id: 'vim-emacs', title: 'Vim vs Emacs', left_label: 'Vim', right_label: 'Emacs', left_total: 0, right_total: 0 },
  { id: 'light-dark', title: 'Light vs Dark', left_label: 'Light', right_label: 'Dark', left_total: 0, right_total: 0 },
  { id: 'react-vue', title: 'React vs Vue', left_label: 'React', right_label: 'Vue', left_total: 0, right_total: 0 },
]

export const fmt = (n: number) => Math.max(0, Math.round(n)).toLocaleString('en-US')
