import type * as Types from '@app/types.ts'
import * as NodeCP from 'node:child_process'
import * as NodeFSP from 'node:fs/promises'
import * as NodePath from 'node:path'
import Helper from '@app/helper.ts'

/**
 * Filesystem support utilities.
 * @description Canonical paths, walking, metadata, reading, streams.
 */
export default class Support {
  /** Allowed file and folder name pattern */
  static readonly named = /^\.?[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/

  /**
   * Resolve a path to canonical form.
   * @description Returns resolved path when path missing.
   * @param input - Path to resolve
   * @returns Canonical absolute path
   */
  static async canonical(input: string): Promise<string> {
    const filePath = NodePath.resolve(input)
    try {
      return await NodeFSP.realpath(filePath)
    } catch (error) {
      const errno = Helper.errno(error)
      if (errno === 'ENOENT' || errno === 'ENOTDIR' || errno === 'ELOOP') {
        return filePath
      }
      throw error
    }
  }

  /**
   * Yield files under the given paths.
   * @description Applies globs and skips duplicate results.
   * @param input - Paths, globs, and query
   * @param signal - Signal that stops walking
   * @returns Generator of paths, misses, failures
   */
  static async *files(
    input: Types.WorkspaceSeek,
    signal: AbortSignal
  ): AsyncGenerator<string | Types.WorkspaceMiss | Types.WorkspaceFail> {
    const filter: Types.WorkspaceFilter = {
      accept: input.included.map(Helper.compile),
      reject: input.excluded.map(Helper.compile)
    }
    const visited = new Set<string>()
    const roots = new Set<string>()
    const scanned = input.paths.length > 1 ? new Set<string>() : undefined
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
        yield { success: false, path: inputPath, reason: 'invalid' }
        continue
      }
      if (Helper.visited(filePath, roots)) {
        continue
      }
      for await (const entry of Support.walk(filePath, filePath, filter, signal, visited)) {
        if (scanned !== undefined && typeof entry === 'string') {
          if (scanned.has(entry)) {
            continue
          }
          scanned.add(entry)
        }
        yield entry
      }
    }
  }

  /** Resolve home folder or throw */
  static home(): string {
    const folder = process.env['HOME'] ?? process.env['USERPROFILE'] ?? ''
    if (folder.length === 0) {
      throw new ReferenceError(
        'Home directory is not set, so set the HOME or USERPROFILE environment variable before calling this method'
      )
    }
    return folder
  }

  /**
   * Resolve a path without following links.
   * @description Keeps symlink stats and resolves parent.
   * @param input - Path to resolve
   * @returns Link with path and stats
   */
  static async link(input: string): Promise<Types.WorkspaceLink> {
    const filePath = NodePath.resolve(input)
    try {
      return { path: filePath, stats: await NodeFSP.lstat(filePath) }
    } catch (error) {
      if (Helper.errno(error) !== 'ENOENT') {
        return { path: filePath, stats: undefined }
      }
    }
    const parent = NodePath.dirname(filePath)
    if (parent === filePath) {
      return { path: filePath, stats: undefined }
    }
    try {
      return {
        path: NodePath.join(await NodeFSP.realpath(parent), NodePath.basename(filePath)),
        stats: undefined
      }
    } catch {
      return { path: filePath, stats: undefined }
    }
  }

  /**
   * Read metadata for one entry.
   * @description Rejects sockets, FIFOs, and devices.
   * @param filePath - Absolute path
   * @returns Entry metadata
   * @throws TypeError when path is special file
   */
  static async meta(filePath: string): Promise<Types.WorkspaceMeta> {
    const linked = await NodeFSP.lstat(filePath)
    const stats = linked.isSymbolicLink() ? await NodeFSP.stat(filePath) : linked
    const isFolder = stats.isDirectory()
    if (!isFolder && !stats.isFile()) {
      throw new TypeError(
        `Path at ${filePath} is ${
          stats.isSocket()
            ? 'a socket'
            : stats.isFIFO()
            ? 'a FIFO'
            : stats.isBlockDevice()
            ? 'a block device'
            : stats.isCharacterDevice()
            ? 'a character device'
            : 'a special file'
        }, so pass a file or folder path instead`
      )
    }
    return {
      kind: isFolder ? 'folder' : 'file',
      name: NodePath.basename(filePath),
      path: filePath,
      size: stats.size,
      time: {
        opened: stats.atimeMs,
        modified: stats.mtimeMs,
        created: stats.birthtimeMs
      }
    }
  }

  /**
   * Read a file handle in chunks.
   * @description Decodes UTF-8 and tracks cursor state.
   * @param input - Open file handle
   * @param signal - Signal that stops reading
   * @param visit - Callback receiving chunk text
   * @returns Promise resolving when reading ends
   */
  static async read(
    input: NodeFSP.FileHandle,
    signal: AbortSignal,
    visit: (content: string, final: boolean, state: Types.WorkspaceCursor) => void | Promise<void>
  ): Promise<void> {
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    const state = { line: 0, character: 0, pending: '', before: '' }
    const buffer = new Uint8Array(65536)
    while (!signal.aborted) {
      const piece = await input.read(buffer)
      const final = piece.bytesRead === 0
      const content = decoder.decode(final ? undefined : buffer.subarray(0, piece.bytesRead), {
        stream: !final
      })
      await visit(content, final, state)
      if (final) {
        return
      }
    }
  }

  /**
   * Build a forward-slash relative path.
   * @description Normalizes separators for glob matching.
   * @param rootPath - Root path
   * @param filePath - Path inside root
   * @returns Relative path string
   */
  static relative(rootPath: string, filePath: string): string {
    return NodePath.relative(rootPath, filePath).replaceAll('\\', '/')
  }

  /**
   * Move a path with rename fallback.
   * @description Copies then removes when rename fails.
   * @param source - Source path
   * @param target - Destination path
   * @returns Promise resolving when moved
   */
  static async relocate(source: string, target: string): Promise<void> {
    try {
      await NodeFSP.rename(source, target)
    } catch {
      await NodeFSP.cp(source, target, { recursive: true, verbatimSymlinks: true })
      await NodeFSP.rm(source, { recursive: true, force: true })
    }
  }

  /**
   * Run command and reject on failure.
   * @description Uses execFile without shell interpolation.
   * @param command - Executable name
   * @param params - Command arguments
   * @returns Promise resolving on success
   */
  static shell(command: string, params: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      NodeCP.execFile(command, params, (error) => (error ? reject(error) : resolve()))
    })
  }

  /**
   * Wrap a generator with timeout control.
   * @description Yields timeout item when time expires.
   * @param input - Timed input with timeout
   * @param produce - Factory creating generator
   * @returns Result with abort and iterator
   * @throws RangeError when timeout is invalid
   */
  static stream<Item>(
    input: Types.WorkspaceTimed,
    produce: (signal: AbortSignal) => AsyncGenerator<Item>
  ): Types.WorkspaceResult<Item> {
    const control = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    if (input.timeout !== undefined && input.timeout !== 0) {
      if (!Number.isSafeInteger(input.timeout) || input.timeout < 0) {
        throw new RangeError(
          `Timeout received ${input.timeout}, so pass 0 to disable the timeout or a positive whole number of milliseconds`
        )
      }
      timer = setTimeout(() => control.abort('timeout'), Math.min(input.timeout, 2147483647))
      timer.unref?.()
    }
    const signal = control.signal
    const source = produce(signal)
    let expired = false
    const watch = timer === undefined ? undefined : new Promise<undefined>((resolve) => {
      if (signal.aborted) {
        expired = signal.reason === 'timeout'
        resolve(undefined)
        return
      }
      signal.addEventListener(
        'abort',
        () => {
          expired = signal.reason === 'timeout'
          resolve(undefined)
        },
        { once: true }
      )
    })
    return {
      abort: () => control.abort('abort'),
      async *[Symbol.asyncIterator]() {
        try {
          if (watch === undefined) {
            yield* source
            return
          }
          while (!expired) {
            const result = await Promise.race([source.next(), watch])
            if (result === undefined || result.done) {
              break
            }
            yield result.value
          }
          if (expired) {
            yield { success: false, reason: 'timeout' } as Item
          }
        } finally {
          clearTimeout(timer)
          await source.return(undefined)
        }
      }
    }
  }

  /**
   * Walk one path recursively.
   * @description Applies globs and prevents cycles.
   * @param entryPath - Current path
   * @param rootPath - Root of walk
   * @param filter - Compiled include and exclude globs
   * @param signal - Signal that stops walking
   * @param visited - Set of visited folders
   * @param linked - True when reached through symlink
   * @returns Generator of paths and misses
   */
  private static async *walk(
    entryPath: string,
    rootPath: string,
    filter: Types.WorkspaceFilter,
    signal: AbortSignal,
    visited: Set<string>,
    linked = false
  ): AsyncGenerator<string | Types.WorkspaceMiss> {
    if (signal.aborted) {
      return
    }
    let stats
    try {
      stats = await NodeFSP.lstat(entryPath)
    } catch (error) {
      yield { success: false, path: entryPath, reason: Helper.reason(error) }
      return
    }
    if (stats.isSymbolicLink()) {
      linked = true
      try {
        stats = await NodeFSP.stat(entryPath)
      } catch (error) {
        yield { success: false, path: entryPath, reason: Helper.reason(error) }
        return
      }
    }
    if (stats.isDirectory()) {
      const canonical = linked ? await Support.canonical(entryPath) : entryPath
      const relative = Support.relative(rootPath, entryPath)
      if (relative.length > 0 && Helper.matches(relative, filter.reject)) {
        return
      }
      if (
        canonical !== entryPath &&
        Helper.matches(Support.relative(rootPath, canonical), filter.reject)
      ) {
        return
      }
      if (Helper.visited(canonical, visited)) {
        return
      }
      try {
        for await (const entry of await NodeFSP.opendir(entryPath)) {
          yield* Support.walk(
            NodePath.join(entryPath, entry.name),
            rootPath,
            filter,
            signal,
            visited,
            canonical !== entryPath
          )
        }
      } catch (error) {
        yield { success: false, path: entryPath, reason: Helper.reason(error) }
      }
      return
    }
    if (!stats.isFile()) {
      yield { success: false, path: entryPath, reason: 'invalid' }
      return
    }
    const relative = Support.relative(rootPath, entryPath)
    const label = relative.length === 0 ? NodePath.basename(entryPath) : relative
    const filtered = filter.reject.length > 0 || filter.accept.length > 0
    const canonical = linked && filtered ? await Support.canonical(entryPath) : entryPath
    const alias = canonical !== entryPath ? Support.relative(rootPath, canonical) : ''
    const other = alias.length === 0 ? label : alias
    if (
      !Helper.matches(label, filter.reject) && !Helper.matches(other, filter.reject) &&
      (filter.accept.length === 0 || Helper.matches(label, filter.accept) ||
        Helper.matches(other, filter.accept))
    ) {
      yield entryPath
    }
  }
}
