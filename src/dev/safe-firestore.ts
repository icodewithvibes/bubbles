// DEV SERVER ONLY (swapped in by the bubbles-agent-safe plugin in vite.config.ts, never in a build).
// Re-exports Firestore unchanged, except that while agent safe mode is on every write becomes a
// no-op. So an AI agent (or you) can click around the real app, type, "send", start a game or a
// call, and nothing reaches Firestore: no messages, typing dots, heartbeats, presence, call
// signals or game moves for real people. Reads keep working, so the app looks normal.
import * as real from 'firebase/firestore'

export * from 'firebase/firestore'

const safe = () => !!(globalThis as { __agentSafe?: boolean }).__agentSafe
const blocked = (what: string, ref?: unknown) => {
  const path = (ref as { path?: string } | undefined)?.path
  console.info(`[agent safe mode] blocked ${what}${path ? ` ${path}` : ''}`)
  ;(globalThis as { __agentBlocked?: string[] }).__agentBlocked?.push(`${what}${path ? ` ${path}` : ''}`)
}

export const setDoc = ((ref: real.DocumentReference, ...rest: unknown[]) => {
  if (safe()) return (blocked('setDoc', ref), Promise.resolve())
  return (real.setDoc as (...a: unknown[]) => Promise<void>)(ref, ...rest)
}) as typeof real.setDoc

export const updateDoc = ((ref: real.DocumentReference, ...rest: unknown[]) => {
  if (safe()) return (blocked('updateDoc', ref), Promise.resolve())
  return (real.updateDoc as (...a: unknown[]) => Promise<void>)(ref, ...rest)
}) as typeof real.updateDoc

export const deleteDoc = ((ref: real.DocumentReference) => {
  if (safe()) return (blocked('deleteDoc', ref), Promise.resolve())
  return real.deleteDoc(ref)
}) as typeof real.deleteDoc

export const addDoc = ((ref: real.CollectionReference, data: unknown) => {
  if (safe()) {
    blocked('addDoc', ref)
    return Promise.resolve(real.doc(ref)) // a local id, never written
  }
  return real.addDoc(ref, data as real.WithFieldValue<real.DocumentData>)
}) as typeof real.addDoc

export const writeBatch = ((db: real.Firestore) => {
  if (!safe()) return real.writeBatch(db)
  const fake = {
    set: () => fake,
    update: () => fake,
    delete: () => fake,
    commit: () => (blocked('writeBatch'), Promise.resolve()),
  }
  return fake as unknown as real.WriteBatch
}) as typeof real.writeBatch

export const runTransaction = ((db: real.Firestore, fn: (tx: real.Transaction) => Promise<unknown>, opts?: real.TransactionOptions) => {
  if (!safe()) return real.runTransaction(db, fn, opts)
  blocked('runTransaction')
  const tx = {
    get: (ref: real.DocumentReference) => real.getDoc(ref),
    set: () => tx,
    update: () => tx,
    delete: () => tx,
  }
  return fn(tx as unknown as real.Transaction)
}) as typeof real.runTransaction

// __agent.offlineLookup(): the next profile lookups fail the way they do offline or right after a
// Chromebook wakes up ("client is offline"), to test that this never looks like a missing account.
export const getDoc = ((ref: real.DocumentReference) => {
  if (sessionStorage.getItem('bubbles.agentOfflineLookup') === '1' && /^users\/[^/]+$/.test(ref.path)) {
    console.info(`[agent] simulated offline lookup of ${ref.path}`)
    return Promise.reject(Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable', name: 'FirebaseError' }))
  }
  return real.getDoc(ref)
}) as typeof real.getDoc
