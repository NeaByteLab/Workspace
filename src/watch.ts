import type * as Types from '@app/types.ts'
import * as NodeFS from 'node:fs'
import * as NodeFSP from 'node:fs/promises'
import * as NodePath from 'node:path'
import State from '@app/state.ts'
import Support from '@app/support.ts'

/**
 * Folder watcher helpers.
 * @description Listens to folders and reports change events.
 */
export default class Watch {
  /**
   * Listen to one folder.
   * @description Scans children then starts watcher.
   * @param target - Requested folder path
   * @param state - Shared watch state
   * @returns Promise resolving when setup ends
   */
  static async listen(target: string, state: State): Promise<void> {
    state.pending.add(target)
    const generation = (state.generation.get(target) ?? 0) + 1
    state.generation.set(target, generation)
    try {
      if (target.length === 0) {
        Watch.reject(target, 'missing', state)
        return
      }
      const linked = await Support.link(target)
      const folder = linked.path
      if (state.generation.get(target) !== generation) {
        return
      }
      if (linked.stats === undefined) {
        Watch.reject(target, 'missing', state, folder)
        return
      }
      const stats = linked.stats.isSymbolicLink()
        ? await NodeFSP.stat(folder).catch(() => undefined)
        : linked.stats
      if (stats === undefined) {
        Watch.reject(target, 'missing', state, folder)
        return
      }
      if (!stats.isDirectory()) {
        Watch.reject(target, 'invalid', state, folder)
        return
      }
      if (state.closed) {
        state.pending.delete(target)
        return
      }
      for await (const entry of await NodeFSP.opendir(folder)) {
        state.known.add(NodePath.join(folder, entry.name))
      }
      if (state.closed) {
        state.pending.delete(target)
        return
      }
      state.roots.set(target, folder)
      const watcher = NodeFS.watch(folder, { recursive: false }, (eventType, filename) => {
        if (filename === null) {
          return
        }
        const child = filename.toString()
        if (child.length === 0 || child === '.' || child === '..') {
          return
        }
        const filePath = NodePath.join(folder, child)
        if (eventType === 'change') {
          if (state.known.has(filePath)) {
            state.emit('changed', filePath)
          }
          return
        }
        void (async () => {
          if (state.closed) {
            return
          }
          const exists = await NodeFSP.lstat(filePath).then(() => true, () => false)
          if (exists) {
            if (state.known.has(filePath)) {
              state.emit('changed', filePath)
              return
            }
            let source: string | undefined
            const stamp = Date.now()
            for (const [absent, marked] of state.vanished) {
              if (stamp - marked > 1000) {
                state.vanished.delete(absent)
                continue
              }
              if (NodePath.dirname(absent) !== folder || absent === filePath) {
                continue
              }
              state.vanished.delete(absent)
              source = absent
              break
            }
            state.known.add(filePath)
            if (state.closed) {
              return
            }
            state.emit(source === undefined ? 'created' : 'renamed', filePath)
            return
          }
          if (!state.known.has(filePath)) {
            return
          }
          state.known.delete(filePath)
          state.vanished.set(filePath, Date.now())
          await new Promise((resolve) => setTimeout(resolve, State.window))
          if (!state.vanished.has(filePath)) {
            return
          }
          state.vanished.delete(filePath)
          if (state.closed) {
            return
          }
          state.emit('deleted', filePath)
        })()
      })
      if (state.generation.get(target) !== generation) {
        watcher.close()
        return
      }
      state.watchers.set(target, watcher)
      state.pending.delete(target)
    } catch {
      Watch.reject(target, 'missing', state)
    }
  }

  /**
   * Report a watch failure.
   * @description Removes pending target before callback.
   * @param target - Requested folder path
   * @param reason - Failure reason
   * @param state - Shared watch state
   * @param reported - Path reported to callback
   */
  static reject(
    target: string,
    reason: Types.WorkspaceWatchFail['reason'],
    state: State,
    reported = target
  ): void {
    state.pending.delete(target)
    if (!state.closed) {
      state.callback({ success: false, path: reported, reason })
    }
  }
}
