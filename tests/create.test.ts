import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace create - accepts a folder name with a hyphen', async () => {
  const folder = await Fixtures.root('create')
  const [item] = await Fixtures.items(Workspace.create({ paths: [`${folder}/laporan-keuangan`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.kind, 'folder')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - accepts a name that starts with a dot', async () => {
  const folder = await Fixtures.root('create')
  const [item] = await Fixtures.items(Workspace.create({ paths: [`${folder}/.env`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.kind, 'file')
    Assert.assertEquals(item.name, '.env')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - accepts a name with more than one dot', async () => {
  const folder = await Fixtures.root('create')
  const [item] = await Fixtures.items(Workspace.create({ paths: [`${folder}/report.final.pdf`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.kind, 'file')
    Assert.assertEquals(item.name, 'report.final.pdf')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - accepts one dot before the extension', async () => {
  const folder = await Fixtures.root('create')
  const [item] = await Fixtures.items(
    Workspace.create({ paths: [`${folder}/2026-12-02_report.pdf`] })
  )
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.name, '2026-12-02_report.pdf')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - continues after one invalid path', async () => {
  const folder = await Fixtures.root('create')
  const list = await Fixtures.items(
    Workspace.create({ paths: [`${folder}/bad name.txt`, `${folder}/report.txt`] })
  )
  Assert.assertEquals(list[0]?.success, false)
  Assert.assertEquals(list[1]?.success, true)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - creates a file and a folder in one call', async () => {
  const folder = await Fixtures.root('create')
  const list = await Fixtures.items(
    Workspace.create({ paths: [`${folder}/report.txt`, `${folder}/archive`] })
  )
  Assert.assertEquals(list.length, 2)
  if (list[0]?.success && list[1]?.success) {
    Assert.assertEquals([list[0].kind, list[1].kind], ['file', 'folder'])
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - creates missing parent folders', async () => {
  const folder = await Fixtures.root('create')
  const [item] = await Fixtures.items(Workspace.create({ paths: [`${folder}/missing/file.txt`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.kind, 'file')
    Assert.assertEquals(item.name, 'file.txt')
  }
  Assert.assertEquals(await Deno.stat(`${folder}/missing`).then((s) => s.isDirectory), true)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - creates one file', async () => {
  const folder = await Fixtures.root('create')
  const [item] = await Fixtures.items(Workspace.create({ paths: [`${folder}/report.txt`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.kind, 'file')
    Assert.assertEquals(item.name, 'report.txt')
    Assert.assertEquals(item.size, 0)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - creates one folder', async () => {
  const folder = await Fixtures.root('create')
  const [item] = await Fixtures.items(Workspace.create({ paths: [`${folder}/archive`] }))
  Assert.assertEquals(item?.success, true)
  if (item?.success) {
    Assert.assertEquals(item.kind, 'folder')
    Assert.assertEquals(item.name, 'archive')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - rejects a timeout that is not a safe integer', () => {
  Assert.assertThrows(
    () => Workspace.create({ paths: ['/tmp/workspace-invalid.txt'], timeout: 1.5 }),
    RangeError
  )
})

Deno.test('Workspace create - rejects an empty path', async () => {
  const [item] = await Fixtures.items(Workspace.create({ paths: [''] }))
  Assert.assertEquals(item, { success: false, path: '', reason: 'invalid' })
})

Deno.test('Workspace create - rejects an invalid name', async () => {
  const folder = await Fixtures.root('create')
  const [item] = await Fixtures.items(Workspace.create({ paths: [`${folder}/bad name.txt`] }))
  Assert.assertEquals(item, {
    success: false,
    path: `${folder}/bad name.txt`,
    reason: 'invalid'
  })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace create - reports an existing path', async () => {
  const folder = await Fixtures.root('create')
  await Deno.writeTextFile(`${folder}/present.txt`, '')
  const [item] = await Fixtures.items(Workspace.create({ paths: [`${folder}/present.txt`] }))
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'path' in item) {
    Assert.assertEquals(item.reason, 'exists')
  }
  await Deno.remove(folder, { recursive: true })
})
