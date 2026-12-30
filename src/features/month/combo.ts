export interface Option {
  value: string
  label: string
}

const normalize = (text: string) => text.normalize('NFC').toLowerCase()

/** The options that contain every typed word, in any order. */
export function matchOptions(options: Option[], query: string): Option[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return options.filter(({ label }) => words.every((word) => normalize(label).includes(word)))
}

/**
 * What typed text stands for on leaving the field: the only match, no choice when it was
 * emptied, or undefined to keep what was chosen before.
 */
export function readTyped(options: Option[], query: string): string | undefined {
  if (query.trim() === '') return ''
  const exact = options.filter((o) => normalize(o.label) === normalize(query.trim()))
  const matches = exact.length > 0 ? exact : matchOptions(options, query)
  return matches.length === 1 ? matches[0].value : undefined
}
