import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace delete - continues after one missing path', async () => {
  const folder = await Fixtures.root('delete')
  await Deno.writeTextFile(`${folder}/present.txt`, '')
  const list = await Fixtures.items(
    Workspace.delete({ paths: [`${folder}/missing.txt`, `${folder}/present.txt`] })
  )
  Assert.assertEquals(list[0]?.success, false)
  Assert.assertEquals(list[1]?.success, true)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace delete - deletes a file and a folder in one call', async () => {
  const folder = await Fixtures.root('delete')
  await Deno.mkdir(`${folder}/box`)
  await Deno.writeTextFile(`${folder}/note.txt`, 'text')
  const list = await Fixtures.items(
    Workspace.delete({ paths: [`${folder}/note.txt`, `${folder}/box`] })
  )
  Assert.assertEquals(list.length, 2)
  Assert.assertEquals(list.every((item) => item.success), true)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace delete - deletes a folder recursively', async () => {
  const folder = await Fixtures.root('delete')
  await Deno.mkdir(`${folder}/box`)
  await Deno.writeTextFile(`${folder}/box/note.txt`, 'text')
  const [item] = await Fixtures.items(Workspace.delete({ paths: [`${folder}/box`] }))
  Assert.assertEquals(item?.success, true)
  await Assert.assertRejects(() => Deno.stat(`${folder}/box`))
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace delete - deletes a symlink itself', async () => {
  const folder = await Fixtures.root('delete')
  await Deno.writeTextFile(`${folder}/source.txt`, 'text')
  await Deno.symlink(`${folder}/source.txt`, `${folder}/alias.txt`)
  const [item] = await Fixtures.items(Workspace.delete({ paths: [`${folder}/alias.txt`] }))
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/source.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace delete - deletes one file', async () => {
  const folder = await Fixtures.root('delete')
  await Deno.writeTextFile(`${folder}/remove.txt`, 'text')
  const [item] = await Fixtures.items(Workspace.delete({ paths: [`${folder}/remove.txt`] }))
  Assert.assertEquals(item?.success, true)
  await Assert.assertRejects(() => Deno.stat(`${folder}/remove.txt`))
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace delete - reports a missing path', async () => {
  const folder = await Fixtures.root('delete')
  const [item] = await Fixtures.items(Workspace.delete({ paths: [`${folder}/missing.txt`] }))
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'path' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace delete - reports an empty path', async () => {
  const [item] = await Fixtures.items(Workspace.delete({ paths: [''] }))
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'path' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
})
