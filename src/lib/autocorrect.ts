// Offline chat spelling. A correction needs a specific typing mistake and a clear
// winner. Word frequency alone is never enough to replace what someone wrote.
export interface Dict {
  count: Map<string, number>
  known: Set<string>
}

export function buildDict(targets: string, known: string): Dict {
  const count = new Map<string, number>()
  for (const line of targets.split('\n')) {
    const sp = line.indexOf(' ')
    count.set(line.slice(0, sp), Number(line.slice(sp + 1)))
  }
  return { count, known: new Set(known.split(' ')) }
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
    'chatgpt codex claude macbook github copilot tiktok doin goin nothin nuthin'
  ).split(' '),
)

// Classic typos everyone makes, including short ones too risky to guess at otherwise.
export const TYPOS: Record<string, string> = {
  minuts: 'minutes',
  oblysusly: 'obviously', basicly: 'basically', fron: 'from', tommrow: 'tomorrow',
  thnaks: 'thanks', frend: 'friend', wating: 'waiting', happend: 'happened', comming: 'coming',
  apparantly: 'apparently', thabk: 'thank', aboit: 'about', havr: 'have',
  teh: 'the', hte: 'the', adn: 'and', taht: 'that', thta: 'that', waht: 'what',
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
export function check(raw: string, dict: Dict, opts: { learned?: Set<string>; sentenceStart?: boolean } = {}): Verdict {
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
  if (lower.length < 5) return { to: null, why: 'short' }
  if (lower.length > 24 || !VOWEL.test(lower)) return { to: null, why: 'abbrev' }
  if (/^(b|j|m)?(a?h+a+|h+e+|j+a+|j+e+|k+e+)+h?$/.test(lower)) return { to: null, why: 'slang' }
  if (/(.)\1$/.test(lower)) return { to: null, why: 'stretched' }
  if (lower.endsWith('in') && isWord(lower + 'g', dict)) return { to: null, why: 'slang' }
  if (compound(lower, dict)) return { to: null, why: 'known' }
  const best = bestFix(lower, dict)
  if (!best) return { to: null, why: 'unsure' }
  const { word, kind, count } = best
  const swap = kind === 'swap'
  // A capitalized unknown word might be a name even at the start of a sentence.
  if (raw !== lower && !swap) return { to: null, why: 'name' }
  if (!swap && kind !== 'double' && realish(lower, dict)) return { to: null, why: 'known' }
  const fix = matchCase(raw, word)
  if (count >= 500 && (swap || (lower.length >= 6 && (kind === 'missing' || kind === 'double')))) {
    return { to: fix, why: 'fix' }
  }
  // A nearby key, a missing final character or a rarer word is only a hint.
  return { to: null, suggestion: fix, why: 'unsure' }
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

type Slip = 'swap' | 'double' | 'missing' | 'nearby' | 'vowel' | 'extra' | 'ending'
interface Candidate { word: string; count: number; kind: Slip; score: number }

// Probe one-edit spellings directly instead of comparing with thousands of
// dictionary entries. Only generate changes a person could plausibly type.
function bestFix(w: string, dict: Dict) {
  const candidates = new Map<string, Candidate>()
  const offer = (word: string, kind: Slip, weight: number) => {
    const count = dict.count.get(word)
    if (!count || count < 60) return
    const score = weight + Math.log10(count) * 0.25
    if ((candidates.get(word)?.score ?? -Infinity) < score) candidates.set(word, { word, count, kind, score })
  }
  for (let i = 0; i < w.length; i++) {
    const before = w.slice(0, i)
    const after = w.slice(i + 1)
    const a = w[i]
    if (after && a !== after[0]) offer(before + after[0] + a + after.slice(1), 'swap', 1.4)
    if (!i) continue
    if (after) {
      if (a === w[i - 1]) offer(before + after, 'double', 1.1)
      else offer(before + after, 'extra', 0.5)
    }
    for (const ch of POS.keys()) {
      if (ch !== a && near(a, ch)) offer(before + ch + after, 'nearby', 0.7)
      else if (ch !== a && VOWEL.test(a) && VOWEL.test(ch)) offer(before + ch + after, 'vowel', 0.5)
      if (ch === a || ch === w[i - 1]) offer(before + ch + a + after, 'double', 1.1)
      else offer(before + ch + a + after, 'missing', 1)
    }
  }
  for (const ch of POS.keys()) offer(w + ch, 'ending', 0.5)
  const [first, second] = [...candidates.values()].sort((a, b) => b.score - a.score)
  if (!first || (second && first.score - second.score < 0.35)) return null
  return first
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
