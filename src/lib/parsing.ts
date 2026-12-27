// MorphGNT tags: two characters of part of speech, then person, tense, voice, mood, case, number, gender, degree
const PARTS: Record<string, string> = {
  'A-': 'adjective', 'C-': 'conjunction', 'D-': 'adverb', 'I-': 'interjection', 'N-': 'noun', 'P-': 'preposition',
  RA: 'article', RD: 'demonstrative pronoun', RI: 'interrogative or indefinite pronoun', RP: 'personal pronoun',
  RR: 'relative pronoun', 'V-': 'verb', 'X-': 'particle',
}
const FIELDS: Record<string, string>[] = [
  { 1: '1st person', 2: '2nd person', 3: '3rd person' },
  { P: 'present', I: 'imperfect', F: 'future', A: 'aorist', X: 'perfect', Y: 'pluperfect' },
  { A: 'active', M: 'middle', P: 'passive' },
  { I: 'indicative', D: 'imperative', S: 'subjunctive', O: 'optative', N: 'infinitive', P: 'participle' },
  { N: 'nominative', G: 'genitive', D: 'dative', A: 'accusative', V: 'vocative' },
  { S: 'singular', P: 'plural' },
  { M: 'masculine', F: 'feminine', N: 'neuter' },
  { C: 'comparative', S: 'superlative' },
]

export function describeTag(tag: string): string {
  const fields = FIELDS.map((names, i) => names[tag[i + 2]]).filter(Boolean)
  return [PARTS[tag.slice(0, 2)] ?? '', ...fields].filter(Boolean).join(', ')
}
