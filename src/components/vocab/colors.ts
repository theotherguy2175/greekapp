// One colour per status, shared so a word looks the same wherever it appears
export const STATUS_COLORS = {
  known: 'bg-green-100 text-green-800',
  learning: 'bg-amber-100 text-amber-800',
  review: 'bg-red-100 text-red-700',
  unseen: 'bg-stone-100 text-stone-500',
} as const
