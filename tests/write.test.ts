import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace write - creates a new file', async () => {
  const folder = await Fixtures.root('write')
  const [item] = await Fixtures.items(
    Workspace.write({ path: `${folder}/note.txt`, content: 'hello' })
  )
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.kind, 'file')
    Assert.assertEquals(item.name, 'note.txt')
    Assert.assertEquals(item.size, 5)
  }
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'hello')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace write - creates missing parent folders', async () => {
  const folder = await Fixtures.root('write')
  const target = `${folder}/deep/nested/note.txt`
  const [item] = await Fixtures.items(Workspace.write({ path: target, content: 'hello' }))
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(target), 'hello')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace write - keeps multi-byte content', async () => {
  const folder = await Fixtures.root('write')
  const content = 'héllo 😀 world'
  const [item] = await Fixtures.items(Workspace.write({ path: `${folder}/note.txt`, content }))
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), content)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace write - overwrites an existing file', async () => {
  const folder = await Fixtures.root('write')
  await Deno.writeTextFile(`${folder}/note.txt`, 'a much longer original')
  const [item] = await Fixtures.items(
    Workspace.write({ path: `${folder}/note.txt`, content: 'hi' })
  )
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.size, 2)
  }
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'hi')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace write - rejects a negative timeout', () => {
  Assert.assertThrows(
    () => Workspace.write({ path: '/tmp/note.txt', content: 'hello', timeout: -1 }),
    RangeError
  )
})

Deno.test('Workspace write - reports a folder path', async () => {
  const folder = await Fixtures.root('write')
  await Deno.mkdir(`${folder}/child`)
  const path = await Deno.realPath(`${folder}/child`)
  const [item] = await Fixtures.items(Workspace.write({ path, content: 'hello' }))
  Assert.assertEquals(item, { success: false, path, reason: 'invalid' })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace write - reports an empty path', async () => {
  const [item] = await Fixtures.items(Workspace.write({ path: '', content: 'hello' }))
  Assert.assertEquals(item, { success: false, path: '', reason: 'missing' })
})

Deno.test('Workspace write - stops after abort', async () => {
  const folder = await Fixtures.root('write')
  const result = Workspace.write({ path: `${folder}/note.txt`, content: 'hello' })
  result.abort()
  Assert.assertEquals(await Fixtures.items(result), [])
  Assert.assertEquals(await Deno.stat(`${folder}/note.txt`).then(() => true, () => false), false)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace write - writes empty content', async () => {
  const folder = await Fixtures.root('write')
  const [item] = await Fixtures.items(Workspace.write({ path: `${folder}/empty.txt`, content: '' }))
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.size, 0)
  }
  Assert.assertEquals(await Deno.readTextFile(`${folder}/empty.txt`), '')
  await Deno.remove(folder, { recursive: true })
})
