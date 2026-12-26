// Keeps people signed in when their device is slow to start.
//
// Firebase Auth reads the saved sign-in from IndexedDB at startup, but gives up after 2.5 s
// (_DB_TIMEOUT_MS in @firebase/auth) and then reports "signed out", even though the sign-in is
// still saved. On a slow disk (Chromebooks waking up, or Firestore's offline cache opening at the
// same moment) that sent people to the sign-in screen for no reason.
//
// So before believing a "signed out" at startup, look for the saved sign-in ourselves, patiently.
// If it's there, reload once so Firebase picks it up. Real sign-outs are untouched: signing out,
// signing out in another tab, or a revoked session all delete the saved sign-in first.

export const RETRY_KEY = 'bubbles.authRestore'
export const MAX_RETRIES = 1

/** What to do when Firebase says "signed out": show sign-in, or reload to finish restoring. */
export function afterSignedOut(saved: boolean | null, tries: number, signingOut: boolean): 'sign-in' | 'reload' {
  if (signingOut || saved !== true) return 'sign-in' // gone, or we can't tell: don't guess
  return tries < MAX_RETRIES ? 'reload' : 'sign-in'
}

/** Is a Firebase sign-in saved on this device? null when IndexedDB can't answer within `ms`. */
export function savedSignIn(apiKey: string, appName: string, ms = 10000): Promise<boolean | null> {
  return new Promise((resolve) => {
    let done = false
    const finish = (v: boolean | null) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(v)
    }
    const timer = setTimeout(() => finish(null), ms)
    let req: IDBOpenDBRequest
    try {
      req = indexedDB.open('firebaseLocalStorageDb')
    } catch {
      return finish(null)
    }
    // No database yet means nothing saved. Abort so we don't create an empty one for Firebase.
    req.onupgradeneeded = () => {
      req.transaction?.abort()
      finish(false)
    }
    req.onerror = () => finish(null)
    req.onsuccess = () => {
      const db = req.result
      try {
        const get = db.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').get(`firebase:authUser:${apiKey}:${appName}`)
        get.onsuccess = () => {
          db.close()
          finish(!!get.result)
        }
        get.onerror = () => {
          db.close()
          finish(null)
        }
      } catch {
        db.close()
        finish(false) // no store: nothing saved
      }
    }
  })
}

/** Firebase said "signed out" at startup. Returns true when it is reloading to restore the sign-in. */
export async function restoreSlowSignIn(apiKey: string, appName: string, signingOut: boolean, current: () => boolean = () => true): Promise<boolean> {
  let tries = 0
  try {
    tries = Number(sessionStorage.getItem(RETRY_KEY) || 0)
  } catch {
    return false // no sessionStorage: can't count tries, so never reload
  }
  if (signingOut || tries >= MAX_RETRIES) return false
  if (afterSignedOut(await savedSignIn(apiKey, appName), tries, signingOut) !== 'reload') return false
  // A newer auth event (including a sign-out in another tab) wins the race.
  if (!current()) return false
  try {
    sessionStorage.setItem(RETRY_KEY, String(tries + 1))
  } catch {
    return false
  }
  console.warn('Saved sign-in was slow to load; reloading to restore it')
  location.reload()
  return true
}

/** Signed in for real: start counting retries from zero next time. */
export function signInRestored() {
  try {
    sessionStorage.removeItem(RETRY_KEY)
  } catch {
    /* private mode */
  }
}
