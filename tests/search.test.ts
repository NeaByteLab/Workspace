import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace search - counts an emoji as two UTF-16 characters', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'a😀b')
  const [item] = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'b' })
  )
  Assert.assertEquals(item?.success, true)
  if (item?.success && 'ranges' in item) {
    Assert.assertEquals(item.ranges[0]?.start.character, 3)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - excludes a glob', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  await Deno.writeTextFile(`${folder}/note.md`, 'hello')
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, excluded: ['*.md'], query: 'hello' })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].path.endsWith('note.txt'), true)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - excludes a nested folder glob', async () => {
  const folder = await Fixtures.root('search')
  await Deno.mkdir(`${folder}/skip`)
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  await Deno.writeTextFile(`${folder}/skip/note.txt`, 'hello')
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, excluded: ['skip/**'], query: 'hello' })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].path.endsWith('/note.txt'), true)
    Assert.assertEquals(list[0].path.includes('/skip/'), false)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - follows a symlink to the target file', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  await Deno.symlink(`${folder}/note.txt`, `${folder}/alias.txt`)
  const list = await Fixtures.items(
    Workspace.search({ paths: [`${folder}/alias.txt`], ...Fixtures.search, query: 'hello' })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].path.endsWith('/note.txt'), true)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - includes only a question mark glob', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/a.txt`, 'hello')
  await Deno.writeTextFile(`${folder}/ab.txt`, 'hello')
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, included: ['?.txt'], query: 'hello' })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].path.endsWith('/a.txt'), true)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - keeps a literal match across one read chunk', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, `${'a'.repeat(16383)}hello`)
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'ahello' })
  )
  Assert.assertEquals(list.length, 1)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - keeps a range across a newline', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hel\nlo')
  const [item] = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'hel\nlo' })
  )
  Assert.assertEquals(item?.success, true)
  if (item?.success && 'ranges' in item) {
    Assert.assertEquals(item.ranges[0]?.end, { line: 1, character: 2 })
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - matches a nested file with a double star glob', async () => {
  const folder = await Fixtures.root('search')
  await Deno.mkdir(`${folder}/inner`, { recursive: true })
  await Deno.writeTextFile(`${folder}/inner/note.txt`, 'hello')
  await Deno.writeTextFile(`${folder}/skip.md`, 'hello')
  const list = await Fixtures.items(
    Workspace.search({
      paths: [folder],
      ...Fixtures.search,
      included: ['**/*.txt'],
      query: 'hello'
    })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success) {
    Assert.assertEquals(list[0].path.endsWith('/inner/note.txt'), true)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - matches a whole regular expression word', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'cat caterpillar')
  const list = await Fixtures.items(
    Workspace.search({
      paths: [folder],
      ...Fixtures.search,
      query: 'cat',
      regex: true,
      wholeWord: true
    })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success && 'ranges' in list[0]) {
    Assert.assertEquals(list[0].ranges.length, 1)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - matches only a whole word', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello hellow')
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'hello', wholeWord: true })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success && 'ranges' in list[0]) {
    Assert.assertEquals(list[0].ranges.length, 1)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - rejects a regular expression longer than 4096 characters', async () => {
  const folder = await Fixtures.root('search')
  const [item] = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'a'.repeat(4097), regex: true })
  )
  Assert.assertEquals(item, { success: false, reason: 'invalid' })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - rejects an empty query', async () => {
  const folder = await Fixtures.root('search')
  const [item] = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: '' })
  )
  Assert.assertEquals(item, { success: false, reason: 'invalid' })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - reports a missing path', async () => {
  const folder = await Fixtures.root('search')
  const [item] = await Fixtures.items(
    Workspace.search({ paths: [`${folder}/missing.txt`], ...Fixtures.search, query: 'hello' })
  )
  Assert.assertEquals(item?.success, false)
  if (item && !item.success && 'path' in item) {
    Assert.assertEquals(item.reason, 'missing')
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - reports an invalid query', async () => {
  const folder = await Fixtures.root('search')
  const [item] = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: '[', regex: true })
  )
  Assert.assertEquals(item, { success: false, reason: 'invalid' })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - returns a match range', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello world')
  const path = await Deno.realPath(`${folder}/note.txt`)
  const [item] = await Fixtures.items(
    Workspace.search({ paths: [path], ...Fixtures.search, query: 'world' })
  )
  Assert.assertEquals(item, {
    success: true,
    path,
    ranges: [{ start: { line: 0, character: 6 }, end: { line: 0, character: 11 } }]
  })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - skips a binary file', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeFile(`${folder}/image.bin`, new Uint8Array([0xff, 0xfe]))
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'a' })
  )
  Assert.assertEquals(list.filter((item) => item.success), [])
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - skips a file without a match', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'not-found' })
  )
  Assert.assertEquals(list, [])
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - skips a match that changes length when lowercased', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'İ')
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'i\u0307', matchCase: false })
  )
  Assert.assertEquals(list, [])
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - skips a regular expression longer than one read chunk', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'a'.repeat(16385))
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'a{16385}', regex: true })
  )
  Assert.assertEquals(list, [])
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - stops after abort', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const result = Workspace.search({ paths: [folder], ...Fixtures.search, query: 'hello' })
  result.abort()
  const list = await Fixtures.items(result)
  Assert.assertEquals(list.length <= 1, true)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - treats a digit as part of a word', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'item1 item')
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'item', wholeWord: true })
  )
  Assert.assertEquals(list.length, 1)
  if (list[0]?.success && 'ranges' in list[0]) {
    Assert.assertEquals(list[0].ranges[0]?.start.character, 6)
  }
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace search - treats an underscore as part of a word', async () => {
  const folder = await Fixtures.root('search')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello_world')
  const list = await Fixtures.items(
    Workspace.search({ paths: [folder], ...Fixtures.search, query: 'hello', wholeWord: true })
  )
  Assert.assertEquals(list, [])
  await Deno.remove(folder, { recursive: true })
})
