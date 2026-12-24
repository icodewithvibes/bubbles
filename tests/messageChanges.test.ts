import assert from 'node:assert/strict'
import test from 'node:test'
import { updateMessages } from '../src/lib/messageChanges.ts'

const message = (id: string, pending = false) => ({ id, pending, senderId: 'me', text: id })
const before = ['a', 'b', 'c'].map((id) => message(id))
const decode = (id: string) => message(id)

test('cache status alone does not rebuild the list', () => {
  assert.equal(updateMessages(before, [], decode), before)
})

test('a write acknowledgement clears pending and reuses unaffected messages', () => {
  const pending = before.with(1, message('b', true))
  const next = updateMessages(pending, [{ doc: 'b', oldIndex: 1, newIndex: 1 }], decode)
  assert.equal(next[1].pending, false)
  assert.equal(pending[1].pending, true)
  assert.equal(next[0], before[0])
  assert.equal(next[2], before[2])
})

test('moving window, server reordering and older inserts use sequential query indices', () => {
  const next = updateMessages(before, [
    { doc: 'a', oldIndex: 2, newIndex: -1 },
    { doc: 'd', oldIndex: -1, newIndex: 0 },
    { doc: 'b', oldIndex: 2, newIndex: 1 },
    { doc: 'z', oldIndex: -1, newIndex: 3 },
    { doc: 'd', oldIndex: 0, newIndex: 2 },
  ], decode)
  assert.deepEqual(next.map((m) => m.id), ['z', 'd', 'c', 'b'])
  assert.equal(next[2], before[2])
  assert.deepEqual(before.map((m) => m.id), ['a', 'b', 'c'])
})

test('a fresh snapshot keeps unchanged message objects so their rows do not re-render', async () => {
  const { reuseUnchanged } = await import('../src/lib/messageChanges.ts')
  const ts = (ms: number) => ({ toMillis: () => ms })
  const old = [
    { id: 'a', senderId: 'me', text: 'hi', createdAt: ts(1), reactions: { x: '❤️' } },
    { id: 'b', senderId: 'me', text: 'yo', createdAt: ts(2) },
  ]
  // Same content, brand-new objects (what Firestore gives on every query).
  const same = old.map((m) => ({ ...m, createdAt: ts(m.createdAt.toMillis()), ...(m.reactions ? { reactions: { ...m.reactions } } : {}) }))
  assert.equal(reuseUnchanged(old as never, same as never), old)
  // One edited, one older message loaded above: only those are new objects.
  const next = [{ id: 'z', senderId: 'me', text: 'older', createdAt: ts(0) }, same[0], { ...same[1], text: 'yo!' }]
  const out = reuseUnchanged(old as never, next as never)
  assert.equal(out[0], next[0])
  assert.equal(out[1], old[0])
  assert.notEqual(out[2], old[1])
  // A reaction change counts as a change.
  const reacted = [{ ...same[0], reactions: { x: '😂' } }, same[1]]
  assert.notEqual(reuseUnchanged(old as never, reacted as never)[0], old[0])
})
