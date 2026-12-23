// Cache the bytes, not a permanent object URL. Each view owns its own URL and
// can release it without breaking a photo, player or forward in another view.
export class BlobCache {
  private files = new Map<string, Blob>()
  private pending = new Map<string, Promise<Blob>>()
  private bytes = 0
  private limit: number

  constructor(limit: number) {
    this.limit = limit
  }

  load(key: string, read: () => Promise<Blob>): Promise<Blob> {
    const hit = this.files.get(key)
    if (hit) {
      this.files.delete(key)
      this.files.set(key, hit)
      return Promise.resolve(hit)
    }
    const inflight = this.pending.get(key)
    if (inflight) return inflight
    const task = read().then((blob) => {
      // A sign-out or unsend during a read must not repopulate the cache.
      if (this.pending.get(key) === task && blob.size <= this.limit) {
        this.files.set(key, blob)
        this.bytes += blob.size
        while (this.bytes > this.limit) this.drop(this.files.keys().next().value!)
      }
      return blob
    }).finally(() => {
      if (this.pending.get(key) === task) this.pending.delete(key)
    })
    this.pending.set(key, task)
    return task
  }

  drop(key: string) {
    this.pending.delete(key)
    this.bytes -= this.files.get(key)?.size ?? 0
    this.files.delete(key)
  }

  clear() {
    this.pending.clear()
    this.files.clear()
    this.bytes = 0
  }
}
