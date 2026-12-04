import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace find - does not follow a symlink cycle', async () => {
  const folder = await Fixtures.root('find')
  await Deno.mkdir(`${folder}/box`)
  await Deno.symlink(`${folder}/box`, `${folder}/box/loop`)
  await Deno.writeTextFile(`${folder}/box/report.txt`, '')
  const list = await Fixtures.items(
    Workspace.find({ paths: [folder], excluded: [], query: 'report' })
  )
  Assert.assertEquals(list.length, 1)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - does not return the selected folder', async () => {
  const folder = await Fixtures.root('find')
  const real = await Deno.realPath(folder)
  const name = real.slice(real.lastIndexOf('/') + 1)
  const list = await Fixtures.items(Workspace.find({ paths: [folder], excluded: [], query: name }))
  Assert.assertEquals(list, [])
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - keeps a star glob inside one segment', async () => {
  const folder = await Fixtures.root('find')
  await Deno.mkdir(`${folder}/inner`)
  await Deno.writeTextFile(`${folder}/report.txt`, '')
  await Deno.writeTextFile(`${folder}/inner/report.txt`, '')
  const list = await Fixtures.items(
    Workspace.find({ paths: [folder], excluded: ['*/*'], query: 'report' })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].name, 'report.txt')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - matches a name as a substring', async () => {
  const folder = await Fixtures.root('find')
  await Deno.writeTextFile(`${folder}/report-final.txt`, '')
  const list = await Fixtures.items(
    Workspace.find({ paths: [folder], excluded: [], query: 'report' })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].name, 'report-final.txt')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - matches names inside a folder', async () => {
  const folder = await Fixtures.root('find')
  await Deno.mkdir(`${folder}/inner`)
  await Deno.writeTextFile(`${folder}/inner/report.txt`, '')
  await Deno.writeTextFile(`${folder}/note.txt`, '')
  const list = await Fixtures.items(
    Workspace.find({ paths: [folder], excluded: [], query: 'report' })
  )
  Assert.assertEquals(list.length, 1)
  Assert.assertEquals(list[0]?.success, true)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].name, 'report.txt')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - rejects a file path', async () => {
  const folder = await Fixtures.root('find')
  await Deno.writeTextFile(`${folder}/note.txt`, '')
  const [item] = await Fixtures.items(
    Workspace.find({ paths: [`${folder}/note.txt`], excluded: [], query: 'note' })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'path' in item) {
    Assert.assertEquals(item.reason, 'invalid')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - reports a missing path', async () => {
  const folder = await Fixtures.root('find')
  const [item] = await Fixtures.items(
    Workspace.find({ paths: [`${folder}/missing`], excluded: [], query: 'a' })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'path' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - reports an empty path', async () => {
  const [item] = await Fixtures.items(Workspace.find({ paths: [''], excluded: [], query: 'a' }))
  Assert.assertEquals(item, { success: false, path: '', reason: 'missing' })
})

Deno.test('Workspace find - skips an excluded glob', async () => {
  const folder = await Fixtures.root('find')
  await Deno.writeTextFile(`${folder}/report.txt`, '')
  await Deno.writeTextFile(`${folder}/report.md`, '')
  const list = await Fixtures.items(
    Workspace.find({ paths: [folder], excluded: ['*.md'], query: 'report' })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].name, 'report.txt')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - stops after timeout', async () => {
  const folder = await Fixtures.root('find')
  for (let index = 0; index < 200; index += 1) {
    await Deno.mkdir(`${folder}/box-${index}`, { recursive: true })
    await Deno.writeTextFile(`${folder}/box-${index}/report.txt`, '')
  }
  const list = await Fixtures.items(
    Workspace.find({ paths: [folder], excluded: [], query: 'report', timeout: 1 })
  )
  Assert.assertEquals(list.length < 201, true)
  if (list.length > 0) {
    Assert.assertEquals(list.at(-1), { success: false, reason: 'timeout' })
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace find - visits one real path once', async () => {
  const folder = await Fixtures.root('find')
  await Deno.mkdir(`${folder}/box`)
  await Deno.writeTextFile(`${folder}/box/report.txt`, '')
  await Deno.symlink(`${folder}/box`, `${folder}/alias`)
  const list = await Fixtures.items(
    Workspace.find({ paths: [folder, `${folder}/alias`], excluded: [], query: 'report' })
  )
  Assert.assertEquals(list.length, 1)
  await Deno.remove(folder, { recursive: true })
})
