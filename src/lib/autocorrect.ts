// Quiet autocorrect: fixes real typos (even badly mangled ones, like "oblysusly" → "obviously")
// and leaves everything else alone. Built around what people hate most about phone keyboards:
//  - it never touches a real word, slang, abbreviation, swear, name, link, @mention, code or emoji
//  - short words (3 letters or less) are only fixed from a tiny list of classic typos
//  - it never adds or removes apostrophes (no "well" → "we'll", "its" → "it's")
//  - it only fixes when one answer clearly wins; when unsure it does nothing
// Pure and dependency-free, so it's fast (a few ms at most, only when a word ends) and testable.

export interface Dict {
  count: Map<string, number> // words a fix may produce → how common they are
  known: Set<string> // other real words (never "fixed", never produced)
  byStart: Map<string, Entry[]> // fix targets grouped by first letter
}
interface Entry {
  w: string
  logf: number
  key: string
}

export function buildDict(targets: string, known: string): Dict {
  const count = new Map<string, number>()
  const byStart = new Map<string, Entry[]>()
  for (const line of targets.split('\n')) {
    const sp = line.indexOf(' ')
    const w = line.slice(0, sp)
    const c = Number(line.slice(sp + 1))
    count.set(w, c)
    const e = { w, logf: Math.log10(c + 1), key: sound(w) }
    const k = w[0]
    if (!byStart.has(k)) byStart.set(k, [])
    byStart.get(k)!.push(e)
  }
  return { count, known: new Set(known.split(' ')), byStart }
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
    'dookie cringey vibey laggy sweaty tryhard nerfed buffed respawn'
  ).split(' '),
)

// Classic typos everyone makes, including short ones too risky to guess at otherwise.
export const TYPOS: Record<string, string> = {
  teh: 'the', hte: 'the', adn: 'and', nad: 'and', taht: 'that', thta: 'that', tht: 'that', waht: 'what',
  thier: 'their', recieve: 'receive', recieved: 'received', wierd: 'weird', freind: 'friend', freinds: 'friends',
  becuase: 'because', beacuse: 'because', becasue: 'because', definately: 'definitely', definatly: 'definitely',
  seperate: 'separate', untill: 'until', occured: 'occurred', tommorow: 'tomorrow', tomorow: 'tomorrow', tommorrow: 'tomorrow',
  goverment: 'government', beleive: 'believe', belive: 'believe', acually: 'actually', actaully: 'actually',
  probaly: 'probably', probly: 'probably', realy: 'really', reallly: 'really', jsut: 'just', ahve: 'have', hvae: 'have',
  yuo: 'you', yoru: 'your', knwo: 'know', konw: 'know', nkow: 'know', abotu: 'about', baout: 'about',
  wiht: 'with', iwth: 'with', whit: 'with', nto: 'not', tihs: 'this', htis: 'this',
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
  if (Math.abs(n - m) > max + 0.01) return Infinity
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
      const ins = cur[j - 1] + (j > 1 && t[j - 2] === b ? 0.4 : VOWEL.test(b) ? 0.6 : 0.9)
      let v = Math.min(del, ins, prev[j - 1] + subCost(a, b))
      if (i > 1 && j > 1 && a === t[j - 2] && s[i - 2] === b && a !== b) v = Math.min(v, prev2[j - 2] + 0.6) // swapped
      cur[j] = v
      if (v < best) best = v
    }
    if (best > max + 0.01) return Infinity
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

const maxFor = (len: number) => (len <= 4 ? 0.6 : len === 5 ? 1.2 : len === 6 ? 1.6 : len <= 8 ? 2.2 : 3.1)

export type Skip =
  | 'short' | 'known' | 'slang' | 'learned' | 'caps' | 'name' | 'mixed' | 'symbol' | 'stretched'
  | 'abbrev' | 'foreign' | 'unsure' | 'none'

export interface Verdict {
  to: string | null
  why: Skip | 'typo' | 'fix'
  score?: number
}

/**
 * What to do with a word someone just finished typing. `learned` holds words this person
 * uses (reverted fixes, words they've sent, everyone's names in the chat).
 */
export function check(raw: string, dict: Dict, opts: { learned?: Set<string>; sentenceStart?: boolean } = {}): Verdict {
  if (!/^[A-Za-z]+$/.test(raw)) return { to: null, why: /[^\x00-\x7f]/.test(raw) ? 'foreign' : 'symbol' }
  const lower = raw.toLowerCase()
  if (raw.length >= 2 && raw === raw.toUpperCase()) return { to: null, why: 'caps' } // LOUD, or an acronym
  if (/[A-Z]/.test(raw.slice(1))) return { to: null, why: 'mixed' } // iPhone, McDonald
  if (/^[A-Z]/.test(raw) && !opts.sentenceStart) return { to: null, why: 'name' } // a name mid-sentence
  const typo = TYPOS[lower]
  if (typo && typo !== lower) return { to: matchCase(raw, typo), why: 'typo' }
  if (dict.count.has(lower) || dict.known.has(lower)) return { to: null, why: 'known' }
  if (SLANG.has(lower)) return { to: null, why: 'slang' }
  if (FOREIGN.has(lower)) return { to: null, why: 'foreign' }
  if (opts.learned?.has(lower)) return { to: null, why: 'learned' }
  if (/^(b|j|m)?(a?h+a+|h+e+|j+a+|j+e+|k+e+)+h?$/.test(lower)) return { to: null, why: 'slang' } // haha, bahaha, jajaja, hehe
  if (/(.)\1\1/.test(lower)) return { to: null, why: 'stretched' } // sooo, yesss, nooo
  if (lower.length <= 3) return { to: null, why: 'short' } // idc, ngl, brb: too easy to get wrong
  if (!VOWEL.test(lower)) return { to: null, why: 'abbrev' } // smh, tbh, istg, wyd
  const best = bestFix(lower, dict)
  // Slang built from real words (laggy, cringey, tryhard) stays, unless it's an obvious slip of a
  // common word that sounds the same (basicly → basically, comming → coming).
  const strong = best && best.d <= 1.0 && (dict.count.get(best.w) || 0) >= 500 && best.k === 0
  if (!strong && (realish(lower, dict) || compound(lower, dict))) return { to: null, why: 'known' }
  return best ? { to: matchCase(raw, best.w), why: 'fix', score: best.s } : { to: null, why: 'unsure' }
}

const isWord = (w: string, dict: Dict) => dict.count.has(w) || dict.known.has(w) || SLANG.has(w)

// Slang is mostly real words with a casual ending: laggy, cringey, vibey, yappin, chillin, bruhh.
function realish(w: string, dict: Dict) {
  for (const end of ['in', 'ing', 'y', 'ey', 'ie', 'ies', 's', 'es', 'z', 'er', 'ers', 'ed', 'ly', 'h']) {
    if (!w.endsWith(end) || w.length - end.length < 3) continue
    const base = w.slice(0, -end.length)
    if (isWord(base, dict) || isWord(base + 'e', dict)) return true
    if (/(.)\1$/.test(base) && isWord(base.slice(0, -1), dict)) return true // lag+gy, yap+pin
  }
  return false
}

// Two real words run together: tryhard, playstation, snapchat, yessir.
function compound(w: string, dict: Dict) {
  for (let i = 3; i <= w.length - 3; i++) if ((dict.count.get(w.slice(0, i)) || 0) >= 50 && (dict.count.get(w.slice(i)) || 0) >= 50) return true
  return false
}

function bestFix(w: string, dict: Dict) {
  const max = maxFor(w.length)
  const key = sound(w)
  // Same first letter (people rarely miss the first one), or a neighbouring key for long words.
  const starts = [w[0], ...(w.length >= 7 ? [...POS.keys()].filter((k) => k !== w[0] && near(k, w[0])) : [])]
  const scored: { w: string; s: number; d: number; k: number }[] = []
  for (const st of starts) {
    for (const e of dict.byStart.get(st) || []) {
      if (Math.abs(e.w.length - w.length) > 2 || e.w.length < 2) continue
      let d = distance(w, e.w, max)
      if (st !== w[0]) d += 0.5
      if (d > max) continue
      const kd = e.key === key ? 0 : distance(e.key, key, 1.2)
      if (d > 1.0 && kd > 1) continue // a bigger change must still sound like what they typed
      const phon = e.key === key ? 0.55 : distance(e.key, key, 1) <= 1 ? 0.2 : 0
      const last = e.w[e.w.length - 1] === w[w.length - 1] ? 0.15 : 0 // people usually get the last letter right too
      scored.push({ w: e.w, d, k: kd, s: d - 0.22 * e.logf - phon - last })
    }
  }
  if (!scored.length) return null
  scored.sort((a, b) => a.s - b.s)
  const [a, b] = scored
  if (a.d / w.length > 0.38) return null // too much of the word would change
  if (w.length <= 4 && (dict.count.get(a.w) || 0) < 200) return null // 4 letters: only common words
  // Only when one answer clearly wins. Two close guesses means we'd be guessing.
  const margin = b ? b.s - a.s : 9
  if (margin < (a.d <= 0.6 ? 0.25 : 0.45)) return null
  return a
}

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
  if (/[@#:/\\._~=<>{}[\]|$%^&*+\d]/.test(text.slice(s, start)) || /^[@#:]/.test(chunk)) return true
  if (/^(https?|www)/i.test(chunk) || /\.(com|net|org|io|gg|co|app|dev)\b/i.test(text.slice(s, end + 12))) return true
  const ticks = (text.slice(0, start).match(/`/g) || []).length
  if (ticks % 2 === 1) return true // inside `code`
  return false
}

/** Is the word at the start of a sentence (so a capital letter doesn't mean it's a name)? */
export function atSentenceStart(text: string, start: number) {
  const before = text.slice(0, start).trimEnd()
  return !before || /[.!?\n]$/.test(before)
}

// Common words in the other languages people mix in (Spanish, Portuguese, French, Tagalog…).
// A message that is already mostly not English is left alone (the bilingual complaint).
export const FOREIGN = new Set(
  (
    'que porque pero mucho mucha muchos gracias hola bueno buena bien mal como esta estas estoy eres soy tengo tiene vamos ' +
    'donde cuando quien nada todo todos amigo amiga mija mijo nena chica chico hermano hermana mama papa abuela jaja ' +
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
