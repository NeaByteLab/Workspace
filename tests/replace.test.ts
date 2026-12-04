import * as Assert from '@std/assert'
import * as Fixtures from '@tests/fixtures.ts'
import Workspace from '@app/index.ts'

Deno.test('Workspace replace - does not change the file after abort', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const result = Workspace.replace({
    paths: [folder],
    ...Fixtures.replace,
    query: 'hello',
    text: 'world'
  })
  result.abort()
  await Fixtures.items(result)
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'hello')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - does not create a file after abort', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const result = Workspace.replace({
    paths: [folder],
    ...Fixtures.replace,
    query: 'hello',
    text: 'world'
  })
  result.abort()
  await Fixtures.items(result)
  const names = []
  for await (const entry of Deno.readDir(folder)) {
    names.push(entry.name)
  }
  Assert.assertEquals(names, ['note.txt'])
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - does not replace a regular expression longer than one read chunk', async () => {
  const folder = await Fixtures.root('replace')
  const text = 'a'.repeat(16385)
  await Deno.writeTextFile(`${folder}/note.txt`, text)
  await Fixtures.items(
    Workspace.replace({
      paths: [folder],
      ...Fixtures.replace,
      query: 'a{16385}',
      text: 'short',
      regex: true
    })
  )
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), text)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - keeps the original file mode', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  await Deno.chmod(`${folder}/note.txt`, 0o640)
  await Fixtures.items(
    Workspace.replace({ paths: [folder], ...Fixtures.replace, query: 'hello', text: 'world' })
  )
  const info = await Deno.stat(`${folder}/note.txt`)
  Assert.assertEquals(info.mode === null ? null : info.mode & 0o777, 0o640)
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - leaves mixed case unchanged', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'HeLLo')
  await Fixtures.items(
    Workspace.replace({
      paths: [folder],
      ...Fixtures.replace,
      query: 'hello',
      text: 'world',
      preserveCase: true
    })
  )
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'world')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - preserves a capital first match', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'Hello')
  await Fixtures.items(
    Workspace.replace({
      paths: [folder],
      ...Fixtures.replace,
      query: 'hello',
      text: 'world',
      preserveCase: true
    })
  )
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'World')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - preserves lowercase case', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  await Fixtures.items(
    Workspace.replace({
      paths: [folder],
      ...Fixtures.replace,
      query: 'hello',
      text: 'world',
      preserveCase: true
    })
  )
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'world')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - preserves uppercase case', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'HELLO')
  await Fixtures.items(
    Workspace.replace({
      paths: [folder],
      ...Fixtures.replace,
      query: 'hello',
      text: 'world',
      preserveCase: true
    })
  )
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'WORLD')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - rejects an empty query', async () => {
  const folder = await Fixtures.root('replace')
  const [item] = await Fixtures.items(
    Workspace.replace({ paths: [folder], ...Fixtures.replace, query: '', text: 'x' })
  )
  Assert.assertEquals(item, { success: false, reason: 'invalid' })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - rejects an empty regular expression query', async () => {
  const folder = await Fixtures.root('replace')
  const [item] = await Fixtures.items(
    Workspace.replace({ paths: [folder], ...Fixtures.replace, query: '', text: 'x', regex: true })
  )
  Assert.assertEquals(item, { success: false, reason: 'invalid' })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - replaces matched text', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello world')
  const path = await Deno.realPath(`${folder}/note.txt`)
  const [item] = await Fixtures.items(
    Workspace.replace({ paths: [path], ...Fixtures.replace, query: 'world', text: 'everyone' })
  )
  Assert.assertEquals(item?.success, true)
  if (item?.success && 'ranges' in item) {
    Assert.assertEquals(item.ranges, [{
      start: { line: 0, character: 6 },
      end: { line: 0, character: 11 }
    }])
  }
  Assert.assertEquals(await Deno.readTextFile(path), 'hello everyone')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - replaces text in one selected file', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  await Deno.writeTextFile(`${folder}/other.txt`, 'hello')
  await Fixtures.items(
    Workspace.replace({
      paths: [`${folder}/note.txt`],
      ...Fixtures.replace,
      query: 'hello',
      text: 'world'
    })
  )
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'world')
  Assert.assertEquals(await Deno.readTextFile(`${folder}/other.txt`), 'hello')
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - reports an invalid query', async () => {
  const folder = await Fixtures.root('replace')
  const [item] = await Fixtures.items(
    Workspace.replace({ paths: [folder], ...Fixtures.replace, query: '[', text: 'x', regex: true })
  )
  Assert.assertEquals(item, { success: false, reason: 'invalid' })
  await Deno.remove(folder, { recursive: true })
})

Deno.test('Workspace replace - skips a file without a match', async () => {
  const folder = await Fixtures.root('replace')
  await Deno.writeTextFile(`${folder}/note.txt`, 'hello')
  const list = await Fixtures.items(
    Workspace.replace({ paths: [folder], ...Fixtures.replace, query: 'not-found', text: 'x' })
  )
  Assert.assertEquals(list, [])
  Assert.assertEquals(await Deno.readTextFile(`${folder}/note.txt`), 'hello')
  await Deno.remove(folder, { recursive: true })
})
