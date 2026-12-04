import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace copy - copies a file and a folder in one call', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/source`)
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source/note.txt`, 'text')
  await Deno.writeTextFile(`${folder}/report.txt`, 'text')
  const list = await Fixtures.items(
    Workspace.copy({
      paths: [`${folder}/report.txt`, `${folder}/source`],
      target: `${folder}/target`
    })
  )
  Assert.assertEquals(list.length, 2)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/report.txt`), 'text')
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source/note.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - copies a file and its symlink alias', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source.txt`, 'text')
  await Deno.symlink(`${folder}/source.txt`, `${folder}/alias.txt`)
  const list = await Fixtures.items(
    Workspace.copy({
      paths: [`${folder}/source.txt`, `${folder}/alias.txt`],
      target: `${folder}/target`
    })
  )
  Assert.assertEquals(list.length, 2)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source.txt`), 'text')
  Assert.assertEquals((await Deno.lstat(`${folder}/target/alias.txt`)).isSymlink, true)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - copies a folder and its child', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/source`)
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source/note.txt`, 'text')
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/source`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source/note.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - copies a folder into itself once', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/box`)
  await Deno.writeTextFile(`${folder}/box/note.txt`, 'text')
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/box`], target: `${folder}/box` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/box/box/note.txt`), 'text')
  Assert.assertEquals(await Deno.stat(`${folder}/box/box/box`).catch(() => undefined), undefined)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - copies into itself through a symlinked ancestor once', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/real/sub`, { recursive: true })
  await Deno.writeTextFile(`${folder}/real/sub/note.txt`, 'text')
  await Deno.symlink(`${folder}/real`, `${folder}/alias`)
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/alias/sub`], target: `${folder}/real/sub` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/real/sub/sub/note.txt`), 'text')
  Assert.assertEquals(
    await Deno.stat(`${folder}/real/sub/sub/sub`).catch(() => undefined),
    undefined
  )
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - copies one file into a folder', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source.txt`, 'text')
  const source = await Deno.realPath(`${folder}/source.txt`)
  const target = await Deno.realPath(`${folder}/target`)
  const [item] = await Fixtures.items(Workspace.copy({ paths: [source], target }))
  Assert.assertEquals(item, { success: true, source, target: `${target}/source.txt` })
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - copies one file to a new target path', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.writeTextFile(`${folder}/source.txt`, 'a')
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/source.txt`], target: `${folder}/deep/new.txt` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/deep/new.txt`), 'a')
  Assert.assertEquals(await Deno.readTextFile(`${folder}/source.txt`), 'a')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - follows a symlink and keeps its name', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source.txt`, 'text')
  await Deno.symlink(`${folder}/source.txt`, `${folder}/alias.txt`)
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/alias.txt`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/alias.txt`), 'text')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - keeps a symlink inside a copied folder', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/source`)
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source/note.txt`, 'text')
  await Deno.symlink('note.txt', `${folder}/source/alias.txt`)
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/source`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, true)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/target/source/alias.txt`), 'text')
  Assert.assertEquals((await Deno.lstat(`${folder}/target/source/alias.txt`)).isSymlink, true)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - reports a file copied onto itself', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.writeTextFile(`${folder}/source.txt`, 'text')
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/source.txt`], target: folder })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'exists')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - reports a file used as the target', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.writeTextFile(`${folder}/source.txt`, 'a')
  await Deno.writeTextFile(`${folder}/target.txt`, 'b')
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/source.txt`], target: `${folder}/target.txt` })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - reports a missing source', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/target`)
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/missing.txt`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - reports a missing target for two paths', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.writeTextFile(`${folder}/one.txt`, 'a')
  await Deno.writeTextFile(`${folder}/two.txt`, 'b')
  const list = await Fixtures.items(
    Workspace.copy({
      paths: [`${folder}/one.txt`, `${folder}/two.txt`],
      target: `${folder}/missing`
    })
  )
  Assert.assertEquals(list.length, 2)
  Assert.assertEquals(
    list.every((item) => !item.success && 'source' in item && item.reason === 'missing'),
    true
  )
  Assert.assertEquals(await Deno.stat(`${folder}/missing`).catch(() => undefined), undefined)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace copy - reports an existing destination', async () => {
  const folder = await Fixtures.root('copy')
  await Deno.mkdir(`${folder}/target`)
  await Deno.writeTextFile(`${folder}/source.txt`, 'a')
  await Deno.writeTextFile(`${folder}/target/source.txt`, 'b')
  const [item] = await Fixtures.items(
    Workspace.copy({ paths: [`${folder}/source.txt`], target: `${folder}/target` })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'source' in item) {
    Assert.assertEquals(item.reason, 'exists')
  }
  await Deno.remove(folder, { recursive: true })
})
