export async function root(name: string): Promise<string> {
  return await Deno.makeTempDir({ prefix: `workspace-${name}-` })
}

export async function items<Item>(result: AsyncIterable<Item>): Promise<Item[]> {
  const list: Item[] = []
  for await (const item of result) {
    list.push(item)
  }
  return list
}

export const search = {
  included: [],
  excluded: [],
  matchCase: false,
  wholeWord: false,
  regex: false
}

export const replace = {
  ...search,
  preserveCase: false
}
