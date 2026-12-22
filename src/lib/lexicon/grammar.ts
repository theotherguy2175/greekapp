// Turns a TAGNT grammar code (e.g. "V-2AAI-3S") into words.
const PARTS_OF_SPEECH: Record<string, string> = {
  N: 'noun', V: 'verb', A: 'adjective', T: 'article', ADV: 'adverb', CONJ: 'conjunction',
  PREP: 'preposition', PRT: 'particle', COND: 'conditional', INJ: 'interjection',
  P: 'personal pronoun', R: 'relative pronoun', C: 'reciprocal pronoun', D: 'demonstrative pronoun',
  K: 'correlative pronoun', I: 'interrogative pronoun', X: 'indefinite pronoun',
  Q: 'correlative or interrogative pronoun', F: 'reflexive pronoun', S: 'possessive pronoun',
}
const CASES: Record<string, string> = { N: 'nominative', G: 'genitive', D: 'dative', A: 'accusative', V: 'vocative' }
const NUMBERS: Record<string, string> = { S: 'singular', P: 'plural' }
const GENDERS: Record<string, string> = { M: 'masculine', F: 'feminine', N: 'neuter' }
const TENSES: Record<string, string> = {
  P: 'present', I: 'imperfect', F: 'future', A: 'aorist', R: 'perfect', L: 'pluperfect',
}
const VOICES: Record<string, string> = {
  A: 'active', M: 'middle', P: 'passive', E: 'middle/passive', D: 'middle deponent',
  O: 'passive deponent', N: 'middle/passive deponent',
}
const MOODS: Record<string, string> = {
  I: 'indicative', S: 'subjunctive', O: 'optative', M: 'imperative', N: 'infinitive', P: 'participle',
}

// "GSM", "1GS" or "1S" -> readable case/person, number, gender
function inflection(code: string): string[] {
  const m = code.match(/^([123])?([NGDAV])?([SP])([MFN])?$/)
  if (!m) return []
  const [, person, grammaticalCase, number, gender] = m
  return [
    person && `${{ 1: '1st', 2: '2nd', 3: '3rd' }[person]} person`,
    grammaticalCase && CASES[grammaticalCase],
    NUMBERS[number],
    gender && GENDERS[gender],
  ].filter((s): s is string => !!s)
}

export function describeGrammar(code: string): string {
  const [pos, first, second] = code.split('-')
  const name = PARTS_OF_SPEECH[pos]
  if (!name) return ''

  if (pos === 'V' && first) {
    const tvm = first.replace(/^2/, '')
    const words = [TENSES[tvm[0]], VOICES[tvm[1]], MOODS[tvm[2]], ...(second ? inflection(second) : [])]
    return [name, ...words.filter(Boolean)].join(', ')
  }

  return [name, ...(first ? inflection(first) : []), ...(first === 'N' && pos === 'PRT' ? ['negative'] : [])].join(', ')
}
