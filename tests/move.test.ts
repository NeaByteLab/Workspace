import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace move - moves a symlink itself', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source.txt`, 'text')
  await Deno.symlink(`${folder}/source.txt`, `${folder}/alias.txt`)
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [`${folder}/alias.txt`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/source.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - moves one file into a folder', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source.txt`, 'text')
  const source = await Deno.realPath(`${folder}/source.txt`)
  const target = await Deno.realPath(`${folder}/target`)
  const [item] = await Fixtures.items(Workspace.move({ paths: [source], target }))
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - moves one file to a new target path', async () => {
  const folder = await Fixtures.root('move')
  await Deno.writeTextFile(`${folder}/source.txt`, 'a')
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [`${folder}/source.txt`], target: `${folder}/deep/new.txt` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/deep/new.txt`), 'a')
  Assert.assertEquals(await Deno.stat(`${folder}/source.txt`).catch(() => undefined), undefined)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - moves one folder into a folder', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/source`)
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source/note.txt`, 'text')
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [`${folder}/source`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source/note.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - rejects a folder moved into itself', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/box`)
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [`${folder}/box`], target: `${folder}/box` })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'invalid')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - replaces an empty folder at the destination', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/source`)
  await Deno.mkdir(`${folder}/target/source`, { recursive: true })
  await Deno.writeTextFile(`${folder}/source/note.txt`, 'text')
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [`${folder}/source`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source/note.txt`), 'text')
  Assert.assertEquals(await Deno.stat(`${folder}/source`).catch(() => undefined), undefined)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - reports a destination folder that is not empty', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/source`)
  await Deno.mkdir(`${folder}/target/source`, { recursive: true })
  await Deno.writeTextFile(`${folder}/target/source/keep.txt`, 'keep')
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [`${folder}/source`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'exists')
  }
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source/keep.txt`), 'keep')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - reports a missing source', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/target`)
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [`${folder}/missing.txt`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - reports a missing target for two paths', async () => {
  const folder = await Fixtures.root('move')
  await Deno.writeTextFile(`${folder}/one.txt`, 'a')
  await Deno.writeTextFile(`${folder}/two.txt`, 'b')
  const list = await Fixtures.items(
    Workspace.move({
      paths: [`${folder}/one.txt`, `${folder}/two.txt`],
      target: `${folder}/missing`
    })
  )
  Assert.assertEquals(list.length, 2)
  Assert.assertEquals(
    list.every((item) => !item.success && 'source' in item && item.reason === 'missing'),
    true
  )
  Assert.assertEquals(await Deno.readTextFile(`${folder}/one.txt`), 'a')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - reports an existing destination name', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source.txt`, 'a')
  await Deno.writeTextFile(`${folder}/target/source.txt`, 'b')
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [`${folder}/source.txt`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'exists')
  }
  Assert.assertEquals(await Deno.readTextFile(`${folder}/source.txt`), 'a')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace move - treats a different letter case as the same path', async () => {
  const folder = await Fixtures.root('move')
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/Source.txt`, 'a')
  const source = await Deno.realPath(`${folder}/Source.txt`)
  const [item] = await Fixtures.items(
    Workspace.move({ paths: [source], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, true)
  await Deno.remove(folder, { recursive: true })
})
