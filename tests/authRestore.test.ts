// Run: npm test. The "keeps getting logged out" bug: Firebase reports "signed out" when it is only
// slow to read the saved sign-in. These pin down when the app may second-guess that, and when not.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { afterSignedOut, MAX_RETRIES, restoreSlowSignIn, RETRY_KEY } from '../src/lib/authRestore.ts'

test('a saved sign-in Firebase was too slow to read gets restored, not the sign-in screen', () => {
  assert.equal(afterSignedOut(true, 0, false), 'reload')
  assert.equal(afterSignedOut(true, MAX_RETRIES - 1, false), 'reload')
})

test('real sign-outs are never second-guessed', () => {
  assert.equal(afterSignedOut(true, 0, true), 'sign-in') // pressed Sign out
  assert.equal(afterSignedOut(false, 0, false), 'sign-in') // signed out elsewhere or session revoked: nothing saved
  assert.equal(afterSignedOut(null, 0, false), 'sign-in') // storage can't answer at all: don't guess
})

test('never reloads forever', () => {
  assert.equal(afterSignedOut(true, MAX_RETRIES, false), 'sign-in')
})

test('restoreSlowSignIn respects the retry limit and explicit sign-outs without touching storage', async () => {
  const store = new Map<string, string>()
  ;(globalThis as Record<string, unknown>).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
  // No indexedDB in Node: if these reached storage they would throw, so returning false proves they didn't.
  assert.equal(await restoreSlowSignIn('key', '[DEFAULT]', true), false)
  store.set(RETRY_KEY, String(MAX_RETRIES))
  assert.equal(await restoreSlowSignIn('key', '[DEFAULT]', false), false)
})

test('a later auth event or unavailable retry counter cancels an in-flight restore', async () => {
  const env = globalThis as Record<string, unknown>
  const previous = [env.sessionStorage, env.indexedDB]
  let writes = 0
  env.sessionStorage = { getItem: () => null, setItem() { writes++; throw new Error('quota') } }
  env.indexedDB = {
    open() {
      const request = { result: { transaction: () => ({ objectStore: () => ({ get: () => read }) }), close() {} }, onsuccess() {} }
      const read = { result: true, onsuccess() {} }
      queueMicrotask(() => { request.onsuccess(); read.onsuccess() })
      return request
    },
  }
  try {
    assert.equal(await restoreSlowSignIn('key', '[DEFAULT]', false, () => false), false)
    assert.equal(writes, 0)
    assert.equal(await restoreSlowSignIn('key', '[DEFAULT]', false), false)
    assert.equal(writes, 1)
  } finally {
    ;[env.sessionStorage, env.indexedDB] = previous
  }
})
