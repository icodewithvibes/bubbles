// Run: npm test. Cases come from the complaints people have about phone autocorrect.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildDict, check, protectedSpot, atSentenceStart } from '../src/lib/autocorrect.ts'
import { TARGETS, KNOWN } from '../src/lib/autocorrect-words.ts'

const dict = buildDict(TARGETS, KNOWN)
const fix = (w: string, start = false) => check(w, dict, { sentenceStart: start }).to

test('fixes badly mangled typos', () => {
  const cases: Record<string, string> = {
    oblysusly: 'obviously', obviusly: 'obviously', worng: 'wrong', becuase: 'because', definately: 'definitely',
    teh: 'the', recieve: 'receive', tommorow: 'tomorrow', probaly: 'probably', acually: 'actually',
    beautful: 'beautiful', diffrent: 'different', remeber: 'remember', somthing: 'something', realy: 'really',
    tonigth: 'tonight', wierd: 'weird', freind: 'friend', thnaks: 'thanks', amazng: 'amazing', happend: 'happened',
    enoguh: 'enough', alredy: 'already', excitd: 'excited', basicly: 'basically', seriosuly: 'seriously',
    apparantly: 'apparently', literaly: 'literally', comming: 'coming', untill: 'until', wating: 'waiting',
    finaly: 'finally', fron: 'from', minuts: 'minutes', togehter: 'together', evrything: 'everything', nevermind: 'nevermind',
  }
  const misses: string[] = []
  for (const [typo, want] of Object.entries(cases)) if (fix(typo) !== want && !(want === typo)) misses.push(`${typo} → ${fix(typo)} (want ${want})`)
  assert.deepEqual(misses, [])
})

test('keeps the capital at the start of a sentence', () => {
  assert.equal(fix('Oblysusly', true), 'Obviously')
})

test('never touches slang, abbreviations or swears (the "ducking" problem)', () => {
  const words = 'idc idk brb lol ngl smh tbh istg wyd hbu fr ong rn bc ily imy omw lmk nvm ofc rizz bussin delulu lowkey highkey deadass finna tryna gonna wanna boutta yall aint dont cant im ive fuck fucking shit bitch damn wtf stfu lmao lmfao bruh sus slay goated ick periodt sheesh yeet skibidi gyat ok okk hmm ugh haha hehe xd'
  const changed = words.split(' ').filter((w) => fix(w) !== null)
  assert.deepEqual(changed, [])
})

test('never changes a real word (the most common complaint)', () => {
  const words = 'well ill were hell its wed shed cant wont the it hi hello wrong right okay there their they theyre your well weird duck its were whose who sure lite nite tho thru gonna'.split(' ')
  assert.deepEqual(words.filter((w) => fix(w) !== null), [])
})

test('never adds or removes apostrophes (well → we\'ll, its → it\'s)', () => {
  for (const w of ['well', 'ill', 'its', 'were', 'hell', 'shell', 'wed', 'dont', 'im', 'youre', 'thats']) assert.equal(fix(w), null, w)
})

test('leaves names, ALL CAPS, iPhone-style words, stretched words and other languages alone', () => {
  assert.equal(check('Gabbu', dict, { sentenceStart: false }).to, null) // a name mid-sentence
  assert.equal(fix('OMGGG'), null)
  assert.equal(fix('WRONG'), null) // shouting is on purpose
  assert.equal(fix('iPhone'), null)
  assert.equal(fix('sooo'), null)
  assert.equal(fix('yesss'), null)
  assert.equal(fix('nooooo'), null)
  assert.equal(fix('café'), null)
  assert.equal(fix('mañana'), null)
  assert.equal(fix('abc123'), null)
})

test('learned words (reverted, sent before, friends\' names) stay as typed', () => {
  const learned = new Set(['gabbu', 'yurii', 'blockhaven'])
  for (const w of learned) assert.equal(check(w, dict, { learned }).to, null)
})

test('does not guess when two fixes are equally likely', () => {
  // Short, ambiguous typos with several close real words: leave them.
  for (const w of ['thw', 'hge', 'bnt']) assert.equal(fix(w), null, w)
})

test('links, emails, @mentions, #tags, code and :emoji: are protected', () => {
  const at = (text: string, word: string) => { const s = text.indexOf(word); return protectedSpot(text, s, s + word.length) }
  assert.ok(at('see https://exmaple.com/wrng ok', 'exmaple'))
  assert.ok(at('mail me at jonh@gmial.com', 'gmial'))
  assert.ok(at('hey @gabbu', 'gabbu'))
  assert.ok(at('#throwbak vibes', 'throwbak'))
  assert.ok(at('run `consle log` now', 'consle'))
  assert.ok(at('so cute :smilng:', 'smilng'))
  assert.ok(!at('this is worng', 'worng'))
})

test('knows when a capital letter means a new sentence', () => {
  assert.ok(atSentenceStart('', 0))
  assert.ok(atSentenceStart('ok. ', 4))
  assert.ok(!atSentenceStart('hey ', 4))
})

test('is fast enough to run on every word', () => {
  const t = performance.now()
  for (const w of ['oblysusly', 'worng', 'beautful', 'somthing', 'xqzvplk', 'asdfgh']) fix(w)
  const each = (performance.now() - t) / 6
  assert.ok(each < 15, `${each.toFixed(1)}ms per word`)
  console.log(`  ~${each.toFixed(2)} ms per word`)
})

test('leaves a message alone once it is clearly another language', async () => {
  const { foreignContext } = await import('../src/lib/autocorrect.ts')
  assert.ok(foreignContext('hola amiga que ', dict))
  assert.ok(foreignContext('obrigado tudo bem ', dict))
  assert.ok(!foreignContext('this is so ', dict))
  assert.ok(!foreignContext('idk ngl this is ', dict))
  assert.equal(fix('mucho'), null)
  assert.equal(fix('obrigado'), null)
})

test('words someone kept do not make the message look foreign', async () => {
  const { foreignContext } = await import('../src/lib/autocorrect.ts')
  assert.ok(!foreignContext('that was worng and worng ', dict, new Set(['worng'])))
})
