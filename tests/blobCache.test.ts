import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BlobCache } from '../src/lib/blobCache.ts'

test('media reads share pending work, refresh recently used files and evict by byte size', async () => {
  const cache = new BlobCache(6)
  const read = async () => new Blob(['abc'])
  const a = cache.load('a', read)
  assert.equal(cache.load('a', read), a)
  const first = await a
  const second = await cache.load('b', read)
  assert.equal(await cache.load('a', read), first)
  await cache.load('c', read)
  assert.equal(await cache.load('a', read), first)
  assert.notEqual(await cache.load('b', read), second)
  const large = async () => new Blob(['1234567'])
  assert.notEqual(await cache.load('big', large), await cache.load('big', large))
})

test('a failed download can retry, and a late download cannot undo sign-out or unsend', async () => {
  const cache = new BlobCache(10)
  const read = async () => new Blob(['abc'])
  await assert.rejects(cache.load('a', async () => { throw new Error('offline') }))
  const pending = cache.load('a', read)
  cache.clear()
  const fresh = cache.load('a', read)
  assert.notEqual(await pending, await fresh)
  assert.equal(await cache.load('a', read), await fresh)
  cache.drop('a')
  assert.notEqual(await cache.load('a', read), await fresh)
})
