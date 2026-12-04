import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace rename - rejects an invalid name', async () => {
  const folder = await Fixtures.root('rename')
  await Deno.writeTextFile(`${folder}/old.txt`, '')
  const [item] = await Fixtures.items(
    Workspace.rename({ path: `${folder}/old.txt`, name: 'bad name.txt' })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'invalid')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace rename - renames a symlink itself', async () => {
  const folder = await Fixtures.root('rename')
  await Deno.writeTextFile(`${folder}/source.txt`, 'text')
  await Deno.symlink(`${folder}/source.txt`, `${folder}/alias.txt`)
  const [item] = await Fixtures.items(
    Workspace.rename({ path: `${folder}/alias.txt`, name: 'link.txt' })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/source.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace rename - renames one file', async () => {
  const folder = await Fixtures.root('rename')
  await Deno.writeTextFile(`${folder}/old.txt`, 'text')
  const source = await Deno.realPath(`${folder}/old.txt`)
  const [item] = await Fixtures.items(Workspace.rename({ path: source, name: 'new.txt' }))
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.target.endsWith('/new.txt'), true)
  }
  Assert.assertEquals(await Deno.readTextFile(`${folder}/new.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace rename - renames one folder', async () => {
  const folder = await Fixtures.root('rename')
  await Deno.mkdir(`${folder}/old`)
  await Deno.writeTextFile(`${folder}/old/note.txt`, 'text')
  const [item] = await Fixtures.items(Workspace.rename({ path: `${folder}/old`, name: 'new' }))
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/new/note.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace rename - reports a missing source', async () => {
  const folder = await Fixtures.root('rename')
  const [item] = await Fixtures.items(
    Workspace.rename({ path: `${folder}/missing.txt`, name: 'new.txt' })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace rename - treats a different letter case as the same path', async () => {
  const folder = await Fixtures.root('rename')
  await Deno.writeTextFile(`${folder}/old.txt`, '')
  const [item] = await Fixtures.items(
    Workspace.rename({ path: `${folder}/old.txt`, name: 'Old.txt' })
  )
  Assert.assertEquals(item?.success, true)
  await Deno.remove(folder, { recursive: true })
})
