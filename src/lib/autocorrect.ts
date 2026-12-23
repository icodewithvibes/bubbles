// Offline chat spelling. A correction needs a specific typing mistake and a clear
// winner. Word frequency alone is never enough to replace what someone wrote.
export interface Dict {
  count: Map<string, number>
  known: Set<string>
  index: Index
}

function* dictionary(targets: string, known: string) {
  let processed = 0
  const count = new Map<string, number>()
  for (const line of targets.split('\n')) {
    const sp = line.indexOf(' ')
    count.set(line.slice(0, sp), Number(line.slice(sp + 1)))
    if (++processed % 512 === 0) yield
  }
  const words = new Set<string>()
  for (const word of known.split(' ')) {
    words.add(word)
    if (++processed % 512 === 0) yield
  }
  return { count, known: words, index: yield* buildIndex(count) }
}

export function buildDict(targets: string, known: string): Dict {
  const work = dictionary(targets, known)
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}

// Build in small slices, never on the keystroke that needs the first fuzzy match.
// Publish only a complete dictionary so a partial index can't change the winner.
export async function prepareDict(targets: string, known: string): Promise<Dict> {
  const work = dictionary(targets, known)
  const tasks = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler
  for (;;) {
    const until = performance.now() + 4
    do {
      const step = work.next()
      if (step.done) return step.value
    } while (performance.now() < until)
    if (tasks?.yield) await tasks.yield()
    else await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

// ---------------------------------------------------------------------------
// Words that are real in texting even though no dictionary has them. Never corrected.
// ---------------------------------------------------------------------------
export const SLANG = new Set(
  (
    'idc idk idek idgaf ik ikr ily ilysm imy imo imho irl iykyk istg ig igs ion icl ' +
    'brb btw bc bcs cuz cus coz tho tho thru u ur ure r ya yall yal ye yea yeah yeh ya yuh yup yep nah nope naw ' +
    'lol lmao lmfao lmk lmaoo rofl roflmao kms kys smh tbh tbf tbt ngl nvm np ty tysm thx tx pls plz plez ' +
    'omg omfg wtf wth wyd wbu hbu hmu hru wru wdym fr frfr ong ofc obv obvs omw otw rn atm asap fyi jk jfc ' +
    'gn gm gg ggs ez gl hf afk ttyl ttyt tmi tmr tmrw tmw tn tnite 2nite b4 l8r gr8 ' +
    'bf gf bff bestie besties bro bruh bra brah bish sis fam homie homies dude dawg ' +
    'gonna wanna gotta tryna finna boutta outta kinda sorta lemme gimme dunno whatcha gotcha betcha shoulda coulda woulda musta ' +
    'aint dont cant wont didnt doesnt isnt wasnt arent werent havent hasnt hadnt couldnt shouldnt wouldnt ' +
    'im ive id ill youre youve youd youll hes shes theyre theyve theyd theyll weve wed thats whats wheres whos hows ' +
    'sus rizz rizzed rizzler bussin yeet yeeted lowkey highkey deadass slay slayed slayin periodt purr ate delulu ' +
    'situationship sheesh bet cap nocap goated goat mid ick vibe vibes vibin vibing cringe oop oops yikes yass yas ' +
    'stan stans simp simping glowup rent fax facts bop banger snatched tea spill lit savage salty extra basic ' +
    'pov ofc irl dm dms pfp bio ootd fomo yolo hype hyped bae boo babe babes hun hon luv lov wifey hubby ' +
    'skibidi gyat fanum mewing sigma ohio aura opp opps unc ate ' +
    'fuck fucking fucked fucker fuckin fk fkn fking shit shitty shitting bullshit bitch bitches bitchy damn dammit ' +
    'ass asshole badass dumbass jackass af asf wtaf stfu gtfo omfg crap piss pissed hell heck dang darn frick fricking ' +
    'ok okay okk okie okey k kk mhm hmm hmmm uh uhh um umm ugh ew eww aw aww awww ahh ah oh ooh ohh huh welp ' +
    'haha hahaha hehe hehehe lolol xd xoxo xo bday hbd congrats grats ty tyvm yw ofc np nw ' +
    'insta ig snap sc tiktok yt fb twitter discord bubbles gabbu aight ight ite gyatt gyat bruhh ' +
    'fortnite roblox minecraft valorant genshin spotify netflix youtube youtuber snapchat instagram whatsapp facetime imessage ' +
    'iphone ipad airpods chromebook playstation xbox nintendo pokemon zelda mario luigi kirby sonic fifa nba nfl ' +
    'google googled uber ubered venmo zelle cashapp paypal amazon walmart starbucks chipotle mcdonalds wendys ' +
    'noob noobs pog poggers kekw sadge copium hopium based ratio ratioed yapping yappin yapper glazing glazin pookie ' +
    'dookie cringey vibey laggy sweaty tryhard nerfed buffed respawn ' +
    'alr lowk lowky prolly tryna whatchu whatchya wussup wassup yesir yessir nahh smth smthing sumn finna ' +
    'shouldve couldve wouldve mightve mustve howd whyd whatd whered imma ima ion idrk idrc idfk ' +
    'chatgpt codex claude macbook github copilot tiktok doin goin nothin nuthin yoru'
  ).split(' '),
)

// Classic typos everyone makes, including short ones too risky to guess at otherwise.
export const TYPOS: Record<string, string> = {
  minuts: 'minutes',
  oblysusly: 'obviously', basicly: 'basically', fron: 'from', tommrow: 'tomorrow',
  thnaks: 'thanks', frend: 'friend', wating: 'waiting', happend: 'happened', comming: 'coming',
  apparantly: 'apparently', thabk: 'thank', aboit: 'about', havr: 'have',
  accomodate: 'accommodate', accidently: 'accidentally', arround: 'around', carefull: 'careful', cemetary: 'cemetery',
  excercise: 'exercise', mistery: 'mystery', puting: 'putting', tatoo: 'tattoo',
  theif: 'thief', teh: 'the', hte: 'the', adn: 'and', taht: 'that', thta: 'that', waht: 'what',
  thier: 'their', recieve: 'receive', recieved: 'received', wierd: 'weird', freind: 'friend', freinds: 'friends',
  becuase: 'because', beacuse: 'because', becasue: 'because', definately: 'definitely', definatly: 'definitely',
  seperate: 'separate', untill: 'until', occured: 'occurred', tommorow: 'tomorrow', tomorow: 'tomorrow', tommorrow: 'tomorrow',
  goverment: 'government', beleive: 'believe', belive: 'believe', acually: 'actually', actaully: 'actually',
  probaly: 'probably', probly: 'probably', realy: 'really', jsut: 'just', ahve: 'have', hvae: 'have',
  yuo: 'you', knwo: 'know', konw: 'know', nkow: 'know', abotu: 'about', baout: 'about',
  wiht: 'with', iwth: 'with', nto: 'not', tihs: 'this', htis: 'this',
  thsi: 'this', tehy: 'they', tehre: 'there', hwat: 'what', woudl: 'would', coudl: 'could', shoudl: 'should', aslo: 'also',
}

const VOWEL = /[aeiouy]/
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const POS = new Map<string, [number, number]>()
KEYS.forEach((row, r) => [...row].forEach((ch, c) => POS.set(ch, [r, c + r * 0.5])))
const near = (a: string, b: string) => {
  const p = POS.get(a)
  const q = POS.get(b)
  return !!p && !!q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1.01
}
export type Skip =
  | 'short' | 'known' | 'slang' | 'learned' | 'caps' | 'name' | 'mixed' | 'symbol' | 'stretched'
  | 'abbrev' | 'foreign' | 'unsure' | 'none'

export interface Verdict {
  to: string | null
  why: Skip | 'typo' | 'fix'
  suggestion?: string
}

/**
 * What to do with a word someone just finished typing. `learned` holds words this person
 * uses (reverted fixes, words they've sent, everyone's names in the chat).
 */
export function check(raw: string, dict: Dict, opts: { learned?: Set<string>; sentenceStart?: boolean; before?: string } = {}): Verdict {
  if (!/^[A-Za-z]+$/.test(raw)) return { to: null, why: /[^\x00-\x7f]/.test(raw) ? 'foreign' : 'symbol' }
  const lower = raw.toLowerCase()
  if (raw.length >= 2 && raw === raw.toUpperCase()) return { to: null, why: 'caps' } // LOUD, or an acronym
  if (/[A-Z]/.test(raw.slice(1))) return { to: null, why: 'mixed' } // iPhone, McDonald
  if (/^[A-Z]/.test(raw) && !opts.sentenceStart) return { to: null, why: 'name' } // a name mid-sentence
  if (opts.learned?.has(lower)) return { to: null, why: 'learned' }
  if (SLANG.has(lower)) return { to: null, why: 'slang' }
  if (FOREIGN.has(lower)) return { to: null, why: 'foreign' }
  if (/(.)\1\1/.test(lower)) return { to: null, why: 'stretched' }
  // A few conventional misspellings occur in subtitles, the source of KNOWN.
  const typo = Object.hasOwn(TYPOS, lower) ? TYPOS[lower] : null
  if (typo) return { to: matchCase(raw, typo), why: 'typo' }
  if (isWord(lower, dict)) return { to: null, why: 'known' }
  if (lower.length < 4) return { to: null, why: 'short' }
  if (lower.length > 24) return { to: null, why: 'abbrev' }
  // No vowels is usually shorthand (thx, srry, wrng). A vowel hit as a neighbouring key (thwt,
  // whzt, tdll) is the one exception, checked below.
  const vowelless = !VOWEL.test(lower)
  if (/^(b|j|m)?(a?h+a+|h+e+|j+a+|j+e+|k+e+)+h?$/.test(lower)) return { to: null, why: 'slang' }
  // A doubled last letter on a real word is stretching on purpose (waitt, helloo); "adress" is not.
  if (/(.)\1$/.test(lower) && isWord(lower.slice(0, -1), dict)) return { to: null, why: 'stretched' }
  if (lower.endsWith('in') && isWord(lower + 'g', dict)) return { to: null, why: 'slang' }
  const best = bestFix(lower, dict, opts.before)
  if (!best) return { to: null, why: 'unsure' }
  const { word, count, cost, margin, ctx } = best
  const swap = cost <= 0.61 && [...lower].sort().join('') === [...word].sort().join('')
  // A capitalized unknown word might be a name even at the start of a sentence.
  if (raw !== lower && !swap) return { to: null, why: 'name' }
  // Casual forms built from real words (laggy, vibey, yappin, tryhard) stay, unless the fix
  // is that same word spelled the standard way (definitly → definitely, allready → already).
  const casual = casualBase(lower, dict)
  if (casual && !(cost <= 1.21 && count >= 100 && word.endsWith(casual.end) && word.startsWith(casual.stem.replace(/[ey]$/, '')))) {
    return { to: null, why: 'known' }
  }
  const fix = matchCase(raw, word)
  const len = lower.length
  // Names hide behind two slips that look like typos: an extra last letter (mateo → mate) and
  // one different vowel or sound-alike (draven → driven, jazmine → jasmine). On shorter words
  // those are only ever a hint. So is a fix two or more slips away that lands on a rare word.
  const dropsLast = word === lower.slice(0, -1)
  const oneVowel =
    word.length === len &&
    [...word].filter((ch, i) => ch !== lower[i]).length === 1 &&
    [...word].every((ch, i) => ch === lower[i] || (VOWEL.test(ch) && VOWEL.test(lower[i])) || alike(ch, lower[i]))
  // Sure: one cheap slip on a short word, or a small slip for the word's length, a common
  // result, and nothing else close. Anything less clear is only offered as a hint.
  const firstOk = word[0] === lower[0] || (word[0] === lower[1] && word[1] === lower[0])
  if (vowelless) {
    return word.length === len && cost <= 0.51 && count >= 20000 && margin >= 0.7 && word[0] === lower[0] ? { to: fix, why: 'fix' } : { to: null, why: 'abbrev' }
  }
  const sure =
    firstOk && !dropsLast && !(oneVowel && len < 8) && (cost <= 1.01 || count >= 2000) &&
    (len === 4
      ? (word.length === 4 && count >= 5000 && (swap ? margin >= 0.3 : cost <= 0.51 && margin >= 0.7)) ||
        // One missing letter, when the sentence points at the word too (i thik → think).
        (word.length === 5 && word[0] === lower[0] && cost <= (ctx > 0 ? 0.91 : 0.61) && count >= 20000 && margin >= 0.55)
      : cost <= autoMax(len) && count >= (len >= 8 ? 100 : 150) && margin >= (len >= 6 ? 0.4 : 0.5))
  if (sure) return { to: fix, why: 'fix' }
  const nameLike = !firstOk || dropsLast || (oneVowel && len < 8)
  if (!nameLike && margin >= 0.3 && len >= 5 && count >= 300 && cost <= autoMax(len) + 0.15) return { to: null, suggestion: fix, why: 'unsure' }
  return { to: null, why: 'unsure' }
}

const isWord = (w: string, dict: Dict) => dict.count.has(w) || dict.known.has(w) || SLANG.has(w)

// Slang is mostly real words with a casual ending (laggy, cringey, vibey, yappin, chillin) or two
// real words run together (tryhard, playstation, snapchat). Returns the part a standard fix keeps.
function casualBase(w: string, dict: Dict): { stem: string; end: string } | null {
  for (const end of ['in', 'ing', 'y', 'ey', 'ie', 'ies', 's', 'es', 'z', 'er', 'ers', 'ed', 'ly', 'h']) {
    if (!w.endsWith(end) || w.length - end.length < 3) continue
    const base = w.slice(0, -end.length)
    if (isWord(base, dict)) return { stem: base, end }
    if (isWord(base + 'e', dict)) return { stem: base, end }
    if (/(.)\1$/.test(base) && isWord(base.slice(0, -1), dict)) return { stem: base.slice(0, -1), end } // lag+gy, yap+pin
  }
  for (let i = 3; i <= w.length - 3; i++) {
    if ((dict.count.get(w.slice(0, i)) || 0) >= 50 && (dict.count.get(w.slice(i)) || 0) >= 50) return { stem: w[0], end: '' }
  }
  return null
}

// ---------------------------------------------------------------------------
// Finding the word someone meant. Candidates come from a small index built once:
// every common word and its one-letter-shorter forms (covers one or two slips), plus
// a "how it sounds" key (covers speshal, rember, butiful). Each candidate is scored by
// typing distance, where keyboard neighbours, swapped letters, doubled letters, skipped
// vowels and sound-alikes cost less, and by how common the word is.
// ---------------------------------------------------------------------------
const SOUND_ALIKE = ['ckqs', 'sz', 'gj', 'mn', 'bp', 'dt', 'fv', 'iy', 'aeiouy']
const alike = (a: string, b: string) => SOUND_ALIKE.some((g) => g.includes(a) && g.includes(b))

function subCost(a: string, b: string) {
  if (a === b) return 0
  if (near(a, b)) return 0.5 // fat finger
  if (VOWEL.test(a) && VOWEL.test(b)) return 0.6 // vowels get mixed up the most
  if (alike(a, b)) return 0.6 // sounds alike
  return 1
}

/** Typo distance: keyboard slips, swapped letters, doubled letters and sound-alikes cost less. */
export function distance(s: string, t: string, max = Infinity): number {
  const n = s.length
  const m = t.length
  if (Math.abs(n - m) * 0.4 > max + 0.01) return Infinity
  let prev2 = new Array<number>(m + 1).fill(0)
  let prev = new Array<number>(m + 1)
  let cur = new Array<number>(m + 1)
  for (let j = 0; j <= m; j++) prev[j] = j * 0.9
  for (let i = 1; i <= n; i++) {
    cur[0] = i * 0.9
    let best = cur[0]
    for (let j = 1; j <= m; j++) {
      const a = s[i - 1]
      const b = t[j - 1]
      // A doubled letter (repeating its neighbour) or a skipped vowel is a cheap slip.
      const del = prev[j] + (i > 1 && s[i - 2] === a ? 0.4 : VOWEL.test(a) ? 0.6 : 0.9)
      const ins = cur[j - 1] + (j > 1 && t[j - 2] === b ? 0.4 : VOWEL.test(b) ? 0.5 : 0.9)
      let v = Math.min(del, ins, prev[j - 1] + subCost(a, b))
      if (i > 1 && j > 1 && a === t[j - 2] && s[i - 2] === b && a !== b) v = Math.min(v, prev2[j - 2] + 0.6) // swapped
      cur[j] = v
      if (v < best) best = v
    }
    if (best > max + 0.61) return Infinity // a swap two rows later can still bring it back under
    ;[prev2, prev, cur] = [prev, cur, prev2]
  }
  return prev[m]
}

/** A rough "how it sounds" key: first letter, then consonants, with sound-alikes merged. */
export function sound(w: string) {
  let s = w
    .replace(/ph/g, 'f')
    .replace(/ck|q/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 's')
    .replace(/wh/g, 'w')
    .replace(/gh/g, '')
    .replace(/dg/g, 'j')
  s = s[0] + s.slice(1).replace(/[aeiouyhw]/g, '')
  return s.replace(/(.)\1+/g, '$1')
}

// How far a typo may be from what was meant: a hint up to maxFor, a fix up to autoMax.
const maxFor = (len: number) => (len <= 4 ? 0.95 : len === 5 ? 1.2 : len === 6 ? 1.6 : len <= 8 ? 2.2 : 3.1)
const autoMax = (len: number) => (len === 5 ? 0.9 : len === 6 ? 1.25 : len <= 8 ? 1.65 : 2.25)

interface Index { byDelete: Map<string, string[]>; bySound: Map<string, string[]> }
const deletes = (w: string) => { const out = new Set<string>(); for (let i = 0; i < w.length; i++) out.add(w.slice(0, i) + w.slice(i + 1)); return out }

function* buildIndex(counts: Map<string, number>) {
  const idx: Index = { byDelete: new Map(), bySound: new Map() }
  let processed = 0
  const add = (m: Map<string, string[]>, k: string, w: string) => { const l = m.get(k); if (l) l.push(w); else m.set(k, [w]) }
  for (const [w, c] of counts) {
    if (++processed % 64 === 0) yield
    if (c < 40 || w.length < 3 || w.length > 18) continue
    add(idx.byDelete, w, w)
    for (const d of deletes(w)) add(idx.byDelete, d, w)
    const s = sound(w)
    if ((idx.bySound.get(s)?.length ?? 0) < 60) add(idx.bySound, s, w) // most common first
  }
  return idx
}

interface Candidate { word: string; count: number; cost: number; ctx: number; score: number }

function bestFix(w: string, dict: Dict, before = '') {
  const idx = dict.index
  const max = maxFor(w.length)
  const keys = new Set([w, ...deletes(w)])
  if (w.length >= 6) for (const d of [...keys]) for (const dd of deletes(d)) keys.add(dd)
  const pool = new Set<string>()
  for (const k of keys) for (const c of idx.byDelete.get(k) ?? []) pool.add(c)
  for (const c of idx.bySound.get(sound(w)) ?? []) pool.add(c)
  const prev = before.toLowerCase().match(/([a-z']+)\W*$/)?.[1] ?? ''
  const found: Candidate[] = []
  for (const c of pool) {
    const count = dict.count.get(c) ?? 0
    // People rarely miss the first key; swapping the first two letters (hte) is common.
    const firstSlip = c[0] === w[0] || (c[0] === w[1] && c[1] === w[0]) ? 0 : near(c[0], w[0]) ? 0.4 : 1.2
    const cost = distance(w, c, max) + firstSlip
    if (cost > max + 0.01) continue
    found.push({ word: c, count, cost, ctx: contextBoost(prev, c), score: -cost + 0.3 * Math.log10(count + 1) + contextBoost(prev, c) - (c === w.slice(0, -1) ? 0.25 : 0) })
  }
  found.sort((a, b) => b.score - a.score)
  const [first, second] = found
  if (!first) return null
  return { ...first, margin: second ? first.score - second.score : 9 }
}

// A little sentence sense for picking between close candidates: words that almost always
// follow the previous word (i → am/was/think, to → be/go, the → +noun not +verb).
const AFTER: Record<string, string> = {
  i: 'am was have had think know will would can could just really want dont did do love feel need mean like got thought guess',
  to: 'be go do get see the make have take say tell talk know come find help eat sleep play',
  you: 'are were have know can will think want need should could would see got look',
  the: 'same best first last only other next way thing time game world people end',
  a: 'lot little few bit good great new big long while',
  of: 'the course them my your his her our their it this that',
  it: 'is was will would does did has had',
  we: 'are were have can will should could need',
  they: 'are were have can will said want need',
  so: 'much many good bad cute funny',
  very: 'good much well nice',
  thank: 'you',
  in: 'the a my your his her',
}
const afterSets = new Map(Object.entries(AFTER).map(([k, v]) => [k, new Set(v.split(' '))]))
// And words that never follow: the their, a your, i this, we the.
const DETERMINER = new Set('the a an my your his her our their this these those'.split(' '))
const SUBJECT = new Set('i you we they he she'.split(' '))
const NOT_AFTER = /^(the|a|an|my|your|his|our|their|this|these|those|they|them|there|you|we|he|she|me|him|us|is)$/
const contextBoost = (prev: string, cand: string) =>
  afterSets.get(prev)?.has(cand) ? 0.6 : (DETERMINER.has(prev) || SUBJECT.has(prev)) && NOT_AFTER.test(cand) ? -0.6 : 0

function matchCase(raw: string, fix: string) {
  return /^[A-Z]/.test(raw) ? fix[0].toUpperCase() + fix.slice(1) : fix
}

/** The word right before the caret, if a word just ended there. */
export function wordBefore(text: string, end: number) {
  let s = end
  while (s > 0 && /[A-Za-zÀ-ɏ'’]/.test(text[s - 1])) s--
  return { start: s, word: text.slice(s, end) }
}

/** Is the word inside something that must never change: a link, email, @mention, #tag, `code`, :emoji:? */
export function protectedSpot(text: string, start: number, end: number) {
  let s = start
  while (s > 0 && !/\s/.test(text[s - 1])) s--
  const chunk = text.slice(s, end + 1)
  if (/[-@#:/\\._~=<>{}[\]|$%^&*+\d]/.test(text.slice(s, start)) || /^[@#:]/.test(chunk)) return true
  if (/^(https?|www)/i.test(chunk) || /\.(com|net|org|io|gg|co|app|dev)\b/i.test(text.slice(s, end + 12))) return true
  if (/\b(?:my name is|named|called|username is|call me|meet|hey|hi|dear)\s+$/i.test(text.slice(0, start))) return true
  const ticks = (text.slice(0, start).match(/`/g) || []).length
  if (ticks % 2 === 1) return true // inside `code`
  return false
}

/** Is the word at the start of a sentence (so a capital letter doesn't mean it's a name)? */
export function atSentenceStart(text: string, start: number) {
  const before = text.slice(0, start).replace(/[^\S\n]+$/, '')
  return !before || /[.!?\n]$/.test(before)
}

// Common words in the other languages people mix in (Spanish, Portuguese, French, Tagalog…).
// A message that is already mostly not English is left alone (the bilingual complaint).
export const FOREIGN = new Set(
  (
    'que porque pero mucho mucha muchos gracias hola bueno buena bien mal como esta estas estoy eres soy tengo tiene vamos ' +
    'donde cuando quien nada todo todos amigo amiga mija mijo nena chica chico hermano hermana mama papa abuela jaja ' +
    'pasa podemos tiempo siempre haciendo juego hablando saludos quiero puedes puedo tienes para aqui buenas noches ' +
    'tambien ahora luego manana hoy ayer noche dia dias claro verdad entonces pues osea neta wey guey chido chida ' +
    'obrigado obrigada tudo bem voce nao sim muito obg vc tbm blz kkk kkkk ' +
    'merci oui non bonjour salut bisous ça cava mdr ptdr jsp tkt ' +
    'danke bitte ja nein ciao grazie prego ' +
    'po opo naman lang talaga sige ano bakit kasi ikaw ako siya tayo kayo sila mahal salamat'
  ).split(' '),
)

/** True when the text so far looks like another language, or is mostly unknown words. */
export function foreignContext(before: string, dict: Dict, learned?: Set<string>) {
  const words = [...new Set((before.toLowerCase().match(/[a-zà-ÿñ]+/g) || []).slice(-8))]
  if (words.length < 2) return words.some((w) => FOREIGN.has(w) && !dict.count.has(w))
  let other = 0
  for (const w of words) if (FOREIGN.has(w) || /[à-ÿñ]/.test(w) || !(dict.count.has(w) || dict.known.has(w) || SLANG.has(w) || learned?.has(w))) other++
  return other >= 2 && other / words.length >= 0.4
}
