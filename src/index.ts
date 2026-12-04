import type * as Types from '@app/types.ts'
import * as NodeFSP from 'node:fs/promises'
import * as NodePath from 'node:path'
import Action from '@app/action.ts'
import Helper from '@app/helper.ts'
import Scan from '@app/scan.ts'
import State from '@app/state.ts'
import Support from '@app/support.ts'
import Watch from '@app/watch.ts'

/**
 * Public workspace file API.
 * @description Streams filesystem operations with abort and timeout.
 */
export default class Workspace {
  /**
   * Copy files and folders.
   * @description Streams one result per path.
   * @param input - Source paths and destination
   * @returns Stream of pairs, rejects, and failures
   * @throws RangeError when timeout is invalid
   */
  static copy(
    input: Types.WorkspaceTransfer
  ): Types.WorkspaceResult<Types.WorkspacePair | Types.WorkspaceReject | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspacePair | Types.WorkspaceReject | Types.WorkspaceFail
    > {
      yield* Action.shift(
        input,
        signal,
        'copy',
        (source, destination) => Action.duplicate(source, destination)
      )
    })
  }

  /**
   * Create files and folders.
   * @description Creates parent folders and infers kind.
   * @param input - Paths to create
   * @returns Stream of entries, misses, and failures
   * @throws RangeError when timeout is invalid
   */
  static create(
    input: Types.WorkspacePath
  ): Types.WorkspaceResult<Types.WorkspaceEntry | Types.WorkspaceMiss | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspaceEntry | Types.WorkspaceMiss | Types.WorkspaceFail
    > {
      for (const inputPath of input.paths) {
        if (signal.aborted) {
          return
        }
        if (inputPath.length === 0) {
          yield { success: false, path: inputPath, reason: 'invalid' }
          continue
        }
        const filePath = await Support.canonical(inputPath).catch(() => '')
        if (filePath.length === 0) {
          yield { success: false, path: inputPath, reason: 'invalid' }
          continue
        }
        const fileName = NodePath.basename(filePath)
        if (!Support.named.test(fileName)) {
          yield { success: false, path: filePath, reason: 'invalid' }
          continue
        }
        try {
          await NodeFSP.mkdir(NodePath.dirname(filePath), { recursive: true })
          if (fileName.includes('.')) {
            const handle = await NodeFSP.open(filePath, 'wx')
            await handle.close()
          } else {
            await NodeFSP.mkdir(filePath)
          }
          yield { success: true, ...(await Support.meta(filePath)) }
        } catch (error) {
          yield { success: false, path: filePath, reason: Helper.reason(error) }
        }
      }
    })
  }

  /**
   * Delete files and folders.
   * @description Moves every path into the trash.
   * @param input - Paths to process
   * @returns Stream of removals, misses, and failures
   * @throws RangeError when timeout is invalid
   */
  static delete(
    input: Types.WorkspacePath
  ): Types.WorkspaceResult<Types.WorkspaceGone | Types.WorkspaceMiss | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspaceGone | Types.WorkspaceMiss | Types.WorkspaceFail
    > {
      for (const inputPath of input.paths) {
        if (signal.aborted) {
          return
        }
        if (inputPath.length === 0) {
          yield { success: false, path: inputPath, reason: 'missing' }
          continue
        }
        const linked = await Support.link(inputPath).catch(() => undefined)
        if (linked === undefined) {
          yield { success: false, path: inputPath, reason: 'invalid' }
          continue
        }
        if (linked.stats === undefined) {
          yield { success: false, path: linked.path, reason: 'missing' }
          continue
        }
        try {
          const filePath = linked.path
          const stats = linked.stats
          const trashName = `${NodePath.basename(filePath)}.${crypto.randomUUID()}`
          if (process.platform === 'darwin') {
            try {
              const script = `ObjC.import('Foundation');var url=$.NSURL.fileURLWithPath(${
                JSON.stringify(
                  filePath
                )
              });var err=Ref();if(!$.NSFileManager.defaultManager.trashItemAtURLResultingItemURLError(url,null,err)){throw new Error('macOS trash refused to move the item, so check that the path still exists and is not in use')}`
              await Support.shell('osascript', ['-l', 'JavaScript', '-e', script])
            } catch {
              const target = NodePath.join(Support.home(), '.Trash', trashName)
              await NodeFSP.mkdir(NodePath.dirname(target), { recursive: true })
              await Support.relocate(filePath, target)
            }
          } else if (process.platform === 'win32') {
            const folder = (stats.isSymbolicLink()
              ? await NodeFSP.stat(filePath).catch(() => stats)
              : stats).isDirectory()
            const quoted = `'${filePath.replaceAll("'", "''")}'`
            const method = folder ? 'DeleteDirectory' : 'DeleteFile'
            await Support.shell('powershell', [
              '-NoProfile',
              '-NonInteractive',
              '-Command',
              `Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::${method}(${quoted}, 'OnlyErrorDialogs', 'SendToRecycleBin')`
            ])
          } else {
            try {
              await Support.shell('gio', ['trash', filePath])
            } catch {
              const store = process.env['XDG_DATA_HOME'] ??
                NodePath.join(Support.home(), '.local', 'share')
              const files = NodePath.join(store, 'Trash', 'files')
              const records = NodePath.join(store, 'Trash', 'info')
              await NodeFSP.mkdir(files, { recursive: true })
              await NodeFSP.mkdir(records, { recursive: true })
              await Support.relocate(filePath, NodePath.join(files, trashName))
              const deleted = new Date()
              const pad = (value: number): string => String(value).padStart(2, '0')
              await NodeFSP.writeFile(
                NodePath.join(records, `${trashName}.trashinfo`),
                `[Trash Info]\nPath=${
                  encodeURI(filePath).replaceAll('#', '%23').replaceAll('?', '%3F')
                }\nDeletionDate=${deleted.getFullYear()}-${pad(deleted.getMonth() + 1)}-${
                  pad(deleted.getDate())
                }T${pad(deleted.getHours())}:${pad(deleted.getMinutes())}:${
                  pad(deleted.getSeconds())
                }\n`
              )
            }
          }
          yield { success: true, path: linked.path }
        } catch {
          yield { success: false, path: linked.path, reason: 'invalid' }
        }
      }
    })
  }

  /**
   * Find entries by name.
   * @description Walks folders and matches names.
   * @param input - Folder paths, query, excluded globs
   * @returns Stream of entries, misses, and failures
   * @throws RangeError when timeout is invalid
   */
  static find(
    input: Types.WorkspaceFind
  ): Types.WorkspaceResult<Types.WorkspaceEntry | Types.WorkspaceMiss | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspaceEntry | Types.WorkspaceMiss | Types.WorkspaceFail
    > {
      const visited = new Set<string>()
      for (const inputPath of input.paths) {
        if (signal.aborted) {
          return
        }
        if (inputPath.length === 0) {
          yield { success: false, path: inputPath, reason: 'missing' }
          continue
        }
        const filePath = await Support.canonical(inputPath).catch(() => '')
        if (filePath.length === 0) {
          yield { success: false, path: inputPath, reason: 'missing' }
          continue
        }
        try {
          if (!(await NodeFSP.stat(filePath)).isDirectory()) {
            yield { success: false, path: filePath, reason: 'invalid' }
            continue
          }
          if (Helper.visited(filePath, visited)) {
            continue
          }
          yield* Action.names(
            filePath,
            filePath,
            input.query,
            input.excluded.map(Helper.compile),
            signal,
            visited
          )
        } catch {
          yield { success: false, path: filePath, reason: 'missing' }
        }
      }
    })
  }

  /**
   * Move files and folders.
   * @description Streams one result per path.
   * @param input - Source paths and destination
   * @returns Stream of pairs, rejects, and failures
   * @throws RangeError when timeout is invalid
   */
  static move(
    input: Types.WorkspaceTransfer
  ): Types.WorkspaceResult<Types.WorkspacePair | Types.WorkspaceReject | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspacePair | Types.WorkspaceReject | Types.WorkspaceFail
    > {
      yield* Action.shift(input, signal, 'move', async (source, destination) => {
        try {
          await NodeFSP.rename(source.path, destination)
        } catch (error) {
          if (Helper.errno(error) !== 'EXDEV') {
            throw error
          }
          try {
            await NodeFSP.rmdir(destination).catch(() => undefined)
            await Action.duplicate(
              { path: source.path, stats: await NodeFSP.lstat(source.path) },
              destination
            )
            await NodeFSP.rm(source.path, { recursive: true })
          } catch (failure) {
            await NodeFSP.rm(destination, { recursive: true, force: true })
            throw failure
          }
        }
      })
    })
  }

  /**
   * Open files and folders.
   * @description Lists folder children or reads file text.
   * @param input - Paths to process
   * @returns Stream of files, entries, misses, failures
   * @throws RangeError when timeout is invalid
   */
  static open(
    input: Types.WorkspacePath
  ): Types.WorkspaceResult<
    Types.WorkspaceFile | Types.WorkspaceEntry | Types.WorkspaceMiss | Types.WorkspaceFail
  > {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspaceFile | Types.WorkspaceEntry | Types.WorkspaceMiss | Types.WorkspaceFail
    > {
      for (const inputPath of input.paths) {
        if (signal.aborted) {
          return
        }
        if (inputPath.length === 0) {
          yield { success: false, path: inputPath, reason: 'missing' }
          continue
        }
        const filePath = await Support.canonical(inputPath).catch(() => '')
        if (filePath.length === 0) {
          yield { success: false, path: inputPath, reason: 'missing' }
          continue
        }
        try {
          const entry = await Support.meta(filePath)
          if (entry.kind === 'folder') {
            for await (const child of await NodeFSP.opendir(filePath)) {
              if (signal.aborted) {
                return
              }
              const childPath = NodePath.join(filePath, child.name)
              try {
                yield { success: true, ...(await Support.meta(childPath)) }
              } catch (error) {
                yield { success: false, path: childPath, reason: Helper.reason(error) }
              }
            }
            continue
          }
          const handle = await NodeFSP.open(filePath, 'r')
          const parts: string[] = []
          try {
            await Support.read(handle, signal, (chunk) => {
              parts.push(chunk)
            })
          } finally {
            await handle.close()
          }
          const content = parts.join('')
          if (!signal.aborted) {
            yield { success: true, ...entry, content }
          }
        } catch (error) {
          if (!signal.aborted) {
            yield { success: false, path: filePath, reason: Helper.reason(error) }
          }
        }
      }
    })
  }

  /**
   * Rename one file or folder.
   * @description Keeps the entry in its folder.
   * @param input - Source path and new name
   * @returns Stream of pairs, rejects, and failures
   * @throws RangeError when timeout is invalid
   */
  static rename(
    input: Types.WorkspaceRename
  ): Types.WorkspaceResult<Types.WorkspacePair | Types.WorkspaceReject | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspacePair | Types.WorkspaceReject | Types.WorkspaceFail
    > {
      if (signal.aborted) {
        return
      }
      if (input.path.length === 0) {
        yield { success: false, source: input.path, reason: 'missing' }
        return
      }
      const linked = await Support.link(input.path).catch(() => undefined)
      if (linked === undefined) {
        yield { success: false, source: input.path, reason: 'invalid' }
        return
      }
      if (linked.stats === undefined) {
        yield { success: false, source: linked.path, reason: 'missing' }
        return
      }
      if (!Support.named.test(input.name)) {
        yield { success: false, source: linked.path, reason: 'invalid' }
        return
      }
      const folder = NodePath.dirname(linked.path)
      const target = NodePath.join(folder, input.name)
      if ((await Action.relation(linked, target, folder)) === 'exists') {
        yield { success: false, source: linked.path, reason: 'exists' }
        return
      }
      try {
        await NodeFSP.rename(linked.path, target)
        yield { success: true, source: linked.path, target }
      } catch (error) {
        yield { success: false, source: linked.path, reason: Helper.reason(error) }
      }
    })
  }

  /**
   * Replace matched text in files.
   * @description Writes a staging file then renames.
   * @param input - Paths, query, replacement text
   * @returns Stream of hits, misses, and failures
   * @throws RangeError when timeout is invalid
   */
  static replace(
    input: Types.WorkspaceEdit
  ): Types.WorkspaceResult<Types.WorkspaceHit | Types.WorkspaceMiss | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspaceHit | Types.WorkspaceMiss | Types.WorkspaceFail
    > {
      const matcher = Scan.matcher(input)
      if ('success' in matcher) {
        yield matcher
        return
      }
      for await (const filePath of Support.files(input, signal)) {
        if (typeof filePath !== 'string') {
          yield filePath
          continue
        }
        try {
          const patch: Types.WorkspacePatch = { ...input, ...matcher, path: filePath, signal }
          const previous = Scan.locks.get(patch.path) ?? Promise.resolve()
          let release = () => {}
          const current = new Promise<void>((resolve) => {
            release = resolve
          })
          const chained = previous.then(() => current)
          Scan.locks.set(patch.path, chained)
          const unlock = await previous.then(() => () => {
            release()
            if (Scan.locks.get(patch.path) === chained) {
              Scan.locks.delete(patch.path)
            }
          })
          const staging = `${patch.path}.${crypto.randomUUID()}`
          let committed = false
          let source: NodeFSP.FileHandle | undefined
          let output: NodeFSP.FileHandle | undefined
          try {
            const reader = await NodeFSP.open(patch.path, 'r')
            source = reader
            const writer = await NodeFSP.open(staging, 'wx')
            output = writer
            let ranges: Types.WorkspaceRange[] = []
            try {
              const collected: Types.WorkspaceRange[] = []
              await Support.read(reader, patch.signal, async (chunk, final, state) => {
                const parts: string[] = []
                Scan.sweep(chunk, final, state, patch, collected, parts)
                const encoded = Scan.encoder.encode(parts.join(''))
                if (encoded.byteLength > 0) {
                  await writer.write(encoded)
                }
              })
              ranges = collected
            } catch (error) {
              if (!Helper.bytes(error)) {
                throw error
              }
            }
            if (!patch.signal.aborted && ranges.length > 0) {
              await NodeFSP.chmod(staging, (await reader.stat()).mode)
              await writer.close()
              output = undefined
              await NodeFSP.rename(staging, patch.path)
              committed = true
              yield { success: true, path: patch.path, ranges }
            }
          } finally {
            await source?.close()
            await output?.close()
            if (!committed) {
              await NodeFSP.rm(staging, { force: true })
            }
            unlock()
          }
        } catch (error) {
          yield { success: false, path: filePath, reason: Helper.reason(error) }
        }
      }
    })
  }

  /**
   * Search text inside files.
   * @description Streams match ranges per file.
   * @param input - Paths, globs, and query
   * @returns Stream of hits, misses, and failures
   * @throws RangeError when timeout is invalid
   */
  static search(
    input: Types.WorkspaceSeek
  ): Types.WorkspaceResult<Types.WorkspaceHit | Types.WorkspaceMiss | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspaceHit | Types.WorkspaceMiss | Types.WorkspaceFail
    > {
      const matcher = Scan.matcher(input)
      if ('success' in matcher) {
        yield matcher
        return
      }
      for await (const filePath of Support.files(input, signal)) {
        if (typeof filePath !== 'string') {
          yield filePath
          continue
        }
        try {
          const scan: Types.WorkspaceScan = { ...input, ...matcher, path: filePath, signal }
          const source = await NodeFSP.open(scan.path, 'r')
          const ranges: Types.WorkspaceRange[] = []
          try {
            await Support.read(source, scan.signal, (chunk, final, state) => {
              Scan.sweep(chunk, final, state, scan, ranges, undefined)
            })
          } catch (error) {
            if (!Helper.bytes(error)) {
              throw error
            }
            ranges.length = 0
          } finally {
            await source.close()
          }
          if (ranges.length > 0 && !scan.signal.aborted) {
            yield { success: true, path: scan.path, ranges }
          }
        } catch (error) {
          yield { success: false, path: filePath, reason: Helper.reason(error) }
        }
      }
    })
  }

  /**
   * Watch folders for changes.
   * @description Returns controller with add, remove, list, dispose.
   * @param input - Folder paths and event callback
   * @returns Watch controller
   */
  static watch(input: Types.WorkspaceWatchInput): Types.WorkspaceWatch {
    const state = new State(input.callback)
    for (const target of input.paths) {
      Watch.listen(target, state)
    }
    return {
      /**
       * Start watching more folders.
       * @param paths - Folder paths to watch
       */
      add(paths: string[]): void {
        if (state.closed) {
          return
        }
        for (const target of paths) {
          if (!state.watchers.has(target) && !state.pending.has(target)) {
            Watch.listen(target, state)
          }
        }
      },
      /** Stop every watcher */
      dispose(): void {
        state.closed = true
        state.pending.clear()
        for (const watcher of state.watchers.values()) {
          watcher.close()
        }
        state.watchers.clear()
        state.recent.clear()
        state.vanished.clear()
        state.known.clear()
        state.roots.clear()
        state.generation.clear()
      },
      /** List watched folder paths */
      list(): string[] {
        return [...new Set([...state.watchers.keys(), ...state.pending])]
      },
      /**
       * Stop watching folders.
       * @param paths - Folder paths to stop
       */
      remove(paths: string[]): void {
        for (const target of paths) {
          state.pending.delete(target)
          state.generation.set(target, (state.generation.get(target) ?? 0) + 1)
          state.watchers.get(target)?.close()
          state.watchers.delete(target)
          const folder = state.roots.get(target)
          state.roots.delete(target)
          if (folder !== undefined) {
            const prefix = folder.endsWith(NodePath.sep) ? folder : `${folder}${NodePath.sep}`
            for (const known of state.known) {
              if (known.startsWith(prefix)) {
                state.known.delete(known)
              }
            }
            for (const recent of state.recent.keys()) {
              if (recent.startsWith(prefix)) {
                state.recent.delete(recent)
              }
            }
            for (const absent of state.vanished.keys()) {
              if (absent.startsWith(prefix)) {
                state.vanished.delete(absent)
              }
            }
          }
        }
      }
    }
  }

  /**
   * Write text into one file.
   * @description Creates missing parent folders.
   * @param input - File path and text content
   * @returns Stream of entries, misses, and failures
   * @throws RangeError when timeout is invalid
   */
  static write(
    input: Types.WorkspaceWrite
  ): Types.WorkspaceResult<Types.WorkspaceEntry | Types.WorkspaceMiss | Types.WorkspaceFail> {
    return Support.stream(input, async function* (signal): AsyncGenerator<
      Types.WorkspaceEntry | Types.WorkspaceMiss | Types.WorkspaceFail
    > {
      if (signal.aborted) {
        return
      }
      if (input.path.length === 0) {
        yield { success: false, path: input.path, reason: 'missing' }
        return
      }
      const filePath = await Support.canonical(input.path).catch(() => '')
      if (filePath.length === 0) {
        yield { success: false, path: input.path, reason: 'invalid' }
        return
      }
      try {
        const linked = await NodeFSP.lstat(filePath)
        if (!linked.isFile() && !linked.isSymbolicLink()) {
          yield { success: false, path: filePath, reason: 'invalid' }
          return
        }
      } catch (error) {
        if (Helper.errno(error) !== 'ENOENT') {
          yield { success: false, path: filePath, reason: Helper.reason(error) }
          return
        }
      }
      try {
        try {
          await NodeFSP.writeFile(filePath, input.content)
        } catch (error) {
          if (Helper.errno(error) !== 'ENOENT') {
            throw error
          }
          await NodeFSP.mkdir(NodePath.dirname(filePath), { recursive: true })
          if (signal.aborted) {
            return
          }
          await NodeFSP.writeFile(filePath, input.content)
        }
        if (!signal.aborted) {
          yield { success: true, ...(await Support.meta(filePath)) }
        }
      } catch (error) {
        if (!signal.aborted) {
          yield { success: false, path: filePath, reason: Helper.reason(error) }
        }
      }
    })
  }
}

/** Re-export every public workspace type */
export type * from '@app/types.ts'
