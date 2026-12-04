<div align='center'>

# Workspace

Workspace engine for file and directory management

[![Deno](https://img.shields.io/badge/deno-compatible-ffcb00?logo=deno&logoColor=000000)](https://deno.com) [![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

</div>

## What is Workspace?

Workspace is a file and folder API for Deno. It bundles `search`, `replace`, `open`, `create`, `write`, `find`, `rename`, `copy`, `move`, `delete`, and `watch` into a single import.

## Installation

Clone the repo, then import it.

```bash
git clone https://github.com/NeaByteLab/Workspace
cd Workspace/
```

## Usage

```ts
import Workspace from '@neabyte/workspace'

// Streams one result per path
const result = Workspace.search({
  paths: ['/project/src'],
  included: ['**/*.ts'],
  excluded: ['**/*.d.ts'],
  query: 'Workspace',
  matchCase: false,
  wholeWord: false,
  regex: false,
  timeout: 0
})

for await (const item of result) {
  console.log(item)
  // { success: true, path: '/project/src/index.ts', ranges: [...] }
}

// Stops the stream
result.abort()

// Writes text into one file
const written = Workspace.write({
  path: '/project/out/nested/notes.txt',
  content: 'hello',
  timeout: 0
})

// Returns a controller instead of a stream
const watch = Workspace.watch({
  paths: ['/project/src'],
  callback(event) {
    console.log(event)
  }
})

// Stops every watcher
watch.dispose()
```

## API

Every method except `watch` returns a `WorkspaceResult` stream with `abort()`, and `watch` returns a `WorkspaceWatch` controller. A `timeout` that is not `0` or a positive safe integer throws `RangeError`. Result items are exported as `WorkspaceHit`, `WorkspaceEntry`, `WorkspaceFile`, `WorkspacePair`, `WorkspaceGone`, `WorkspaceMiss`, `WorkspaceReject`, `WorkspaceFail`, `WorkspaceWatchEvent`, and `WorkspaceWatchFail`.

### search

```js
Workspace.search(request)
```

- `request` `<Object>`: The request object containing search parameters.
  - `paths` `<string[]>`: Absolute file or folder paths to search.
  - `included` `<string[]>`: Globs that must match.
  - `excluded` `<string[]>`: Globs that must not match.
  - `query` `<string>`: Text or pattern to find.
  - `matchCase` `<boolean>`: Match letter case exactly.
  - `wholeWord` `<boolean>`: Require whole word matches.
  - `regex` `<boolean>`: Treat the query as a regular expression.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspaceHit | WorkspaceMiss | WorkspaceFail>>`

### replace

```js
Workspace.replace(request)
```

- `request` `<Object>`: The request object containing replace parameters.
  - `paths` `<string[]>`: Absolute file or folder paths to update.
  - `included` `<string[]>`: Globs that must match.
  - `excluded` `<string[]>`: Globs that must not match.
  - `query` `<string>`: Text or pattern to find.
  - `text` `<string>`: Replacement text for every match.
  - `matchCase` `<boolean>`: Match letter case exactly.
  - `wholeWord` `<boolean>`: Require whole word matches.
  - `regex` `<boolean>`: Treat the query as a regular expression.
  - `preserveCase` `<boolean>`: Keep the letter case of every match.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspaceHit | WorkspaceMiss | WorkspaceFail>>`

### open

```js
Workspace.open(request)
```

- `request` `<Object>`: The request object containing open parameters.
  - `paths` `<string[]>`: Absolute file or folder paths to open.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspaceFile | WorkspaceEntry | WorkspaceMiss | WorkspaceFail>>`

### create

```js
Workspace.create(request)
```

- `request` `<Object>`: The request object containing create parameters.
  - `paths` `<string[]>`: Absolute paths to create, where a path with a file extension creates a file and a path without one creates a folder.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspaceEntry | WorkspaceMiss | WorkspaceFail>>`

### write

```js
Workspace.write(request)
```

- `request` `<Object>`: The request object containing write parameters.
  - `path` `<string>`: Absolute file path to write.
  - `content` `<string>`: Text written into the file.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspaceEntry | WorkspaceMiss | WorkspaceFail>>`

### find

```js
Workspace.find(request)
```

- `request` `<Object>`: The request object containing find parameters.
  - `paths` `<string[]>`: Absolute folder paths to walk.
  - `excluded` `<string[]>`: Globs skipped during the walk.
  - `query` `<string>`: Name substring to match.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspaceEntry | WorkspaceMiss | WorkspaceFail>>`

### rename

```js
Workspace.rename(request)
```

- `request` `<Object>`: The request object containing rename parameters.
  - `path` `<string>`: Absolute path of the file or folder to rename.
  - `name` `<string>`: New base name.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspacePair | WorkspaceReject | WorkspaceFail>>`

### copy

```js
Workspace.copy(request)
```

- `request` `<Object>`: The request object containing copy parameters.
  - `paths` `<string[]>`: Absolute source paths.
  - `target` `<string>`: Destination folder or new path.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspacePair | WorkspaceReject | WorkspaceFail>>`

### move

```js
Workspace.move(request)
```

- `request` `<Object>`: The request object containing move parameters.
  - `paths` `<string[]>`: Absolute source paths.
  - `target` `<string>`: Destination folder or new path.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspacePair | WorkspaceReject | WorkspaceFail>>`

### delete

```js
Workspace.delete(request)
```

- `request` `<Object>`: The request object containing delete parameters.
  - `paths` `<string[]>`: Absolute file or folder paths to delete.
  - `timeout` `<number>`: (Optional) Milliseconds before timeout, where `0` disables it.
- Returns: `<WorkspaceResult<WorkspaceGone | WorkspaceMiss | WorkspaceFail>>`

### watch

```js
Workspace.watch(request)
```

- `request` `<Object>`: The request object containing watch parameters.
  - `paths` `<string[]>`: Absolute folder paths to watch.
  - `callback` `<(event: WorkspaceWatchEvent | WorkspaceWatchFail) => void>`: Called for every change and every failure.
- Returns: `<WorkspaceWatch>`
  - `add` `<(paths: string[]) => void>`: Start watching more folders.
  - `remove` `<(paths: string[]) => void>`: Stop watching folders.
  - `list` `<() => string[]>`: List watched folder paths.
  - `dispose` `<() => void>`: Stop every watcher.

## Testing

```bash
deno task check
```

```bash
deno task test
```

## License

This project is licensed under the [MIT License](./LICENSE).
