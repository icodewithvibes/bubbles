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
