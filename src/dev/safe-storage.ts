// DEV SERVER ONLY (see safe-firestore.ts). In agent safe mode, uploads and deletes never reach
// Firebase Storage, so photos, videos, voice notes and stickers can't be sent to anyone.
import * as real from 'firebase/storage'

export * from 'firebase/storage'

const safe = () => !!(globalThis as { __agentSafe?: boolean }).__agentSafe

export const uploadBytesResumable = ((ref: real.StorageReference, ...rest: unknown[]) => {
  if (safe()) {
    console.info(`[agent safe mode] blocked upload ${ref.fullPath}`)
    throw new Error('Agent safe mode: uploads are off')
  }
  return (real.uploadBytesResumable as (...a: unknown[]) => real.UploadTask)(ref, ...rest)
}) as typeof real.uploadBytesResumable

export const deleteObject = ((ref: real.StorageReference) => {
  if (safe()) return (console.info(`[agent safe mode] blocked delete ${ref.fullPath}`), Promise.resolve())
  return real.deleteObject(ref)
}) as typeof real.deleteObject
