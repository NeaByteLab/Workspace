import type * as Types from '@app/types.ts'
import type * as NodeFS from 'node:fs'

/**
 * Watch state for one controller.
 * @description Tracks watchers, known paths, recent events.
 */
export default class State {
  /** Maximum recent paths before pruning */
  static readonly capacity = 256
  /** Debounce window in milliseconds */
  static readonly window = 50
  /** Callback receiving events and failures */
  readonly callback: Types.WorkspaceWatchInput['callback']
  /** Generation counter per target */
  readonly generation = new Map<string, number>()
  /** Known child paths per folder */
  readonly known = new Set<string>()
  /** Targets waiting for listener */
  readonly pending = new Set<string>()
  /** Recent event timestamps per path */
  readonly recent = new Map<string, number>()
  /** Resolved folder per target */
  readonly roots = new Map<string, string>()
  /** Vanished paths with timestamps */
  readonly vanished = new Map<string, number>()
  /** Active watcher per target */
  readonly watchers = new Map<string, NodeFS.FSWatcher>()
  /** True after dispose */
  closed = false

  /**
   * Create watch state.
   * @description Stores callback for later events.
   * @param callback - Event and failure callback
   */
  constructor(callback: Types.WorkspaceWatchInput['callback']) {
    this.callback = callback
  }

  /**
   * Emit event with debounce.
   * @description Drops repeated change events inside window.
   * @param event - Event kind
   * @param filePath - Absolute path that changed
   */
  emit(event: Types.WorkspaceWatchKind, filePath: string): void {
    const stamp = Date.now()
    if (this.recent.size >= State.capacity) {
      for (const [recent, marked] of this.recent) {
        if (stamp - marked >= State.window) {
          this.recent.delete(recent)
        }
      }
    }
    const previous = this.recent.get(filePath)
    if (previous !== undefined && stamp - previous < State.window && event === 'changed') {
      return
    }
    this.recent.set(filePath, stamp)
    this.callback({ success: true, kind: event, path: filePath })
  }
}
