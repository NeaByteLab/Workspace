import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace open - accepts an empty text file', async () => {
  const folder = await Fixtures.root('open')
  await Deno.writeTextFile(`${folder}/empty.txt`, '')
  const [item] = await Fixtures.items(Workspace.open({ paths: [`${folder}/empty.txt`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success && item.kind === 'file' && 'content' in item) {
    Assert.assertEquals(item.size, 0)
    Assert.assertEquals(item.content, '')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - continues after a broken symlink child', async () => {
  const folder = await Fixtures.root('open')
  await Deno.symlink(`${folder}/missing.txt`, `${folder}/broken`)
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const list = await Fixtures.items(Workspace.open({ paths: [folder] }))
  Assert.assertEquals(list.some((item) => item.success && item.name === 'note.txt'), true)
  Assert.assertEquals(
    list.some((item) => !item.success && 'path' in item && item.reason === 'missing'),
    true
  )
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - does not list a nested child', async () => {
  const folder = await Fixtures.root('open')
  await Deno.mkdir(`${folder}/child`)
  await Deno.writeTextFile(`${folder}/child/nested.txt`, 'hello')
  const list = await Fixtures.items(Workspace.open({ paths: [folder] }))
  Assert.assertEquals(list.flatMap((item) => item.success ? [item.name] : []), ['child'])
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - follows a symlink to a folder', async () => {
  const folder = await Fixtures.root('open')
  await Deno.mkdir(`${folder}/notes`)
  await Deno.writeTextFile(`${folder}/notes/note.txt`, 'hello')
  await Deno.symlink(`${folder}/notes`, `${folder}/alias`)
  const list = await Fixtures.items(Workspace.open({ paths: [`${folder}/alias`] }))
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].name, 'note.txt')
    Assert.assertEquals(list[0].path, await Deno.realPath(`${folder}/notes/note.txt`))
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - follows a symlink to a text file', async () => {
  const folder = await Fixtures.root('open')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  await Deno.symlink(`${folder}/note.txt`, `${folder}/alias.txt`)
  const [item] = await Fixtures.items(Workspace.open({ paths: [`${folder}/alias.txt`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success && item.kind === 'file' && 'content' in item) {
    Assert.assertEquals(item.name, 'note.txt')
    Assert.assertEquals(item.size, 5)
    Assert.assertEquals(item.content, 'hello')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - lists one folder level', async () => {
  const folder = await Fixtures.root('open')
  await Deno.mkdir(`${folder}/child`)
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const list = await Fixtures.items(Workspace.open({ paths: [folder] }))
  Assert.assertEquals(
    list.flatMap((item) => item.success ? [item.name] : []).sort(),
    ['child', 'note.txt']
  )
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - opens a file and a folder in one call', async () => {
  const folder = await Fixtures.root('open')
  await Deno.mkdir(`${folder}/child`)
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const list = await Fixtures.items(
    Workspace.open({ paths: [`${folder}/note.txt`, `${folder}/child`] })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].name, 'note.txt')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - reports a binary file', async () => {
  const folder = await Fixtures.root('open')
  await Deno.writeFile(`${folder}/image.bin`, new Uint8Array([0xff, 0xfe, 0xfd]))
  const path = await Deno.realPath(`${folder}/image.bin`)
  const [item] = await Fixtures.items(Workspace.open({ paths: [path] }))
  Assert.assertEquals(item, { success: false, path, reason: 'binary' })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - reports a broken symlink', async () => {
  const folder = await Fixtures.root('open')
  await Deno.symlink(`${folder}/missing.txt`, `${folder}/broken`)
  const [item] = await Fixtures.items(Workspace.open({ paths: [`${folder}/broken`] }))
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'path' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - reports a missing path', async () => {
  const folder = await Fixtures.root('open')
  const [item] = await Fixtures.items(Workspace.open({ paths: [`${folder}/missing.txt`] }))
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'path' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace open - reports an empty path', async () => {
  const [item] = await Fixtures.items(Workspace.open({ paths: [''] }))
  Assert.assertEquals(item, { success: false, path: '', reason: 'missing' })
})

Deno.test('Workspace open - returns one text file', async () => {
  const folder = await Fixtures.root('open')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const [item] = await Fixtures.items(Workspace.open({ paths: [`${folder}/note.txt`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success && item.kind === 'file' && 'content' in item) {
    Assert.assertEquals(item.kind, 'file')
    Assert.assertEquals(item.name, 'note.txt')
    Assert.assertEquals(item.size, 5)
    Assert.assertEquals(item.content, 'hello')
  }
  await Deno.remove(folder, { recursive: true })
})
