import type * as Types from '@app/types.ts'
import * as NodeFSP from 'node:fs/promises'
import * as NodePath from 'node:path'
import Helper from '@app/helper.ts'
import Support from '@app/support.ts'

/**
 * Shared filesystem transfer helpers.
 * @description Copies entries, lists names, and resolves relations.
 */
export default class Action {
  /**
   * Copy an entry recursively.
   * @description Skips the destination folder inside source.
   * @param source - Source link with stats
   * @param destination - Destination path
   * @returns Promise resolving when copied
   */
  static async duplicate(
    source: Types.WorkspaceLink,
    destination: string
  ): Promise<void> {
    const stats = source.stats!
    if (stats.isSymbolicLink()) {
      await NodeFSP.symlink(await NodeFSP.readlink(source.path), destination)
      return
    }
    if (stats.isDirectory()) {
      await NodeFSP.mkdir(destination, { mode: stats.mode })
      const created = await NodeFSP.lstat(destination)
      for await (const entry of await NodeFSP.opendir(source.path)) {
        const child = NodePath.join(source.path, entry.name)
        const detail = await NodeFSP.lstat(child)
        if (detail.dev === created.dev && detail.ino === created.ino) {
          continue
        }
        await Action.duplicate(
          { path: child, stats: detail },
          NodePath.join(destination, entry.name)
        )
      }
      return
    }
    if (!stats.isFile()) {
      throw new TypeError(
        `Path at ${source.path} is ${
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
    await NodeFSP.copyFile(source.path, destination, NodeFSP.constants.COPYFILE_EXCL)
    await NodeFSP.chmod(destination, stats.mode)
  }

  /**
   * Yield matching names under a folder.
   * @description Recurses folders and applies globs.
   * @param filePath - Folder being listed
   * @param rootPath - Root of search
   * @param query - Name substring query
   * @param excluded - Compiled exclude globs
   * @param signal - Signal that stops listing
   * @param visited - Set of visited folders
   * @param linked - True when reached through symlink
   * @returns Generator of entries and misses
   */
  static async *names(
    filePath: string,
    rootPath: string,
    query: string,
    excluded: Types.WorkspaceGlob[],
    signal: AbortSignal,
    visited: Set<string>,
    linked = false
  ): AsyncGenerator<Types.WorkspaceEntry | Types.WorkspaceMiss> {
    let folder
    try {
      folder = await NodeFSP.opendir(filePath)
    } catch {
      yield { success: false, path: filePath, reason: 'missing' }
      return
    }
    for await (const entry of folder) {
      if (signal.aborted) {
        return
      }
      const child = NodePath.join(filePath, entry.name)
      if (Helper.matches(Support.relative(rootPath, child), excluded)) {
        continue
      }
      let detail
      try {
        detail = await Support.meta(child)
      } catch (error) {
        yield { success: false, path: child, reason: Helper.reason(error) }
        continue
      }
      const canonical = linked || detail.kind === 'folder' || entry.isSymbolicLink()
        ? await Support.canonical(child)
        : child
      if (
        canonical !== child &&
        Helper.matches(Support.relative(rootPath, canonical), excluded)
      ) {
        continue
      }
      if (query.length === 0 || entry.name.includes(query)) {
        yield { success: true, ...detail }
      }
      if (detail.kind === 'folder' && !Helper.visited(canonical, visited)) {
        yield* Action.names(
          child,
          rootPath,
          query,
          excluded,
          signal,
          visited,
          canonical !== child
        )
      }
    }
  }

  /**
   * Compare a source with a destination.
   * @description Reports nested, same, empty, exists, or clear.
   * @param source - Source link with stats
   * @param target - Destination path
   * @param folder - Folder holding destination
   * @returns Relation value
   */
  static async relation(
    source: Types.WorkspaceLink,
    target: string,
    folder: string
  ): Promise<Types.WorkspaceFileLink> {
    if (folder !== source.path) {
      const relative = NodePath.relative(source.path, folder)
      if (
        relative.length > 0 && !relative.startsWith(`..${NodePath.sep}`) &&
        relative !== '..' && !NodePath.isAbsolute(relative)
      ) {
        return 'nested'
      }
    } else {
      return 'nested'
    }
    try {
      const targetInfo = await NodeFSP.lstat(target)
      if (source.stats!.dev === targetInfo.dev && source.stats!.ino === targetInfo.ino) {
        return 'same'
      }
      if (!targetInfo.isDirectory()) {
        return 'exists'
      }
      try {
        return (await NodeFSP.readdir(target)).length === 0 ? 'empty' : 'exists'
      } catch {
        return 'exists'
      }
    } catch {
      return 'clear'
    }
  }

  /**
   * Run the shared transfer flow.
   * @description Resolves the target and checks relation.
   * @param input - Source paths and destination
   * @param signal - Signal that stops transfer
   * @param kind - Transfer kind, copy or move
   * @param carry - Function performing transfer
   * @returns Generator of pairs, rejects, failures
   */
  static async *shift(
    input: Types.WorkspaceTransfer,
    signal: AbortSignal,
    kind: 'copy' | 'move',
    carry: (source: Types.WorkspaceLink, destination: string) => Promise<void>
  ): AsyncGenerator<Types.WorkspacePair | Types.WorkspaceReject | Types.WorkspaceFail> {
    const linked = input.target.length === 0
      ? undefined
      : await Support.link(input.target).catch(() => undefined)
    const stats = linked === undefined || linked.stats === undefined
      ? undefined
      : linked.stats.isSymbolicLink()
      ? await NodeFSP.stat(linked.path).catch(() => undefined)
      : linked.stats
    const into = stats?.isDirectory() === true
    if (linked === undefined || (!into && (stats !== undefined || input.paths.length !== 1))) {
      for (const source of input.paths) {
        yield { success: false, source, reason: 'missing' }
      }
      return
    }
    const visited = new Set<string>()
    for (const inputPath of input.paths) {
      if (signal.aborted) {
        return
      }
      if (inputPath.length === 0) {
        yield { success: false, source: inputPath, reason: 'missing' }
        continue
      }
      const resolved = await Support.link(inputPath).catch(() => undefined)
      if (resolved === undefined) {
        yield { success: false, source: inputPath, reason: 'invalid' }
        continue
      }
      if (resolved.stats === undefined) {
        yield { success: false, source: resolved.path, reason: 'missing' }
        continue
      }
      const source = resolved
      if (Helper.visited(source.path, visited)) {
        continue
      }
      const destination = into
        ? NodePath.join(linked.path, NodePath.basename(source.path))
        : linked.path
      const relation = await Action.relation(
        source,
        destination,
        into ? linked.path : NodePath.dirname(linked.path)
      )
      const allowed = kind === 'copy'
        ? relation === 'clear' || relation === 'nested'
        : relation === 'clear' || relation === 'empty'
      if (!allowed) {
        yield {
          success: false,
          source: source.path,
          reason: relation === 'nested' ? 'invalid' : 'exists'
        }
        continue
      }
      try {
        if (!into) {
          await NodeFSP.mkdir(NodePath.dirname(destination), { recursive: true })
        }
        await carry(source, destination)
        yield { success: true, source: source.path, target: destination }
      } catch (error) {
        yield { success: false, source: source.path, reason: Helper.reason(error) }
      }
    }
  }
}
