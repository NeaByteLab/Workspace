import type { Stats } from 'node:fs'

/**
 * Read cursor state across chunks.
 * @description Tracks pending text and previous character.
 */
export interface WorkspaceCursor extends WorkspacePosition {
  /** Text carried to next chunk */
  pending: string
  /** Last character of previous chunk */
  before: string
}

/**
 * Replace request input.
 * @description Extends seek input with replacement text.
 */
export interface WorkspaceEdit extends WorkspaceSeek {
  /** Replacement text for each match */
  text: string
  /** Keep match letter case in replacement */
  preserveCase: boolean
}

/**
 * Successful entry result.
 * @description Metadata with success flag.
 */
export interface WorkspaceEntry extends WorkspaceMeta {
  /** Always true for entries */
  success: true
}

/**
 * Stream-level failure result.
 * @description Reports timeout or invalid input.
 */
export interface WorkspaceFail {
  /** Always false for failures */
  success: false
  /** Failure reason */
  reason: 'timeout' | 'invalid'
}

/**
 * File result with text content.
 * @description Entry metadata plus decoded content.
 */
export interface WorkspaceFile extends WorkspaceEntry {
  /** Always file */
  kind: 'file'
  /** Decoded file text */
  content: string
}

/**
 * Compiled include and exclude globs.
 * @description Holds accepted and rejected patterns.
 */
export interface WorkspaceFilter {
  /** Globs that must match */
  accept: WorkspaceGlob[]
  /** Globs that must not match */
  reject: WorkspaceGlob[]
}

/**
 * Find request input.
 * @description Folder paths with name query.
 */
export interface WorkspaceFind extends WorkspacePath {
  /** Globs skipped during walk */
  excluded: string[]
  /** Name substring query */
  query: string
}

/**
 * Compiled glob pattern.
 * @description Regex with root matching flag.
 */
export interface WorkspaceGlob {
  /** Compiled regular expression */
  expression: RegExp
  /** Match full path instead of basename */
  rooted: boolean
}

/**
 * Successful delete result.
 * @description Path moved to trash.
 */
export interface WorkspaceGone {
  /** Always true for removals */
  success: true
  /** Absolute path removed */
  path: string
}

/**
 * Search or replace result.
 * @description File path with match ranges.
 */
export interface WorkspaceHit {
  /** Always true for hits */
  success: true
  /** Absolute file path */
  path: string
  /** Match ranges inside file */
  ranges: WorkspaceRange[]
}

/**
 * Resolved path with optional stats.
 * @description Stats stay undefined when path missing.
 */
export interface WorkspaceLink {
  /** Resolved absolute path */
  path: string
  /** Stats of path or undefined */
  stats: Stats | undefined
}

/**
 * Compiled query matcher.
 * @description Probe with chunk boundary limit.
 */
export interface WorkspaceMatcher {
  /** Maximum match length across chunks */
  limit: number
  /** Probe used to locate matches */
  probe: WorkspaceProbe
}

/**
 * File or folder metadata.
 * @description Kind, name, path, size, timestamps.
 */
export interface WorkspaceMeta {
  /** File or folder kind */
  kind: WorkspaceKind
  /** Base name of path */
  name: string
  /** Absolute path */
  path: string
  /** Size in bytes */
  size: number
  /** Access, modify, and create times */
  time: WorkspaceTime
}

/**
 * Failed path result.
 * @description Path with failure reason.
 */
export interface WorkspaceMiss {
  /** Always false for misses */
  success: false
  /** Absolute path that failed */
  path: string
  /** Failure reason */
  reason: WorkspaceReason
}

/**
 * Copy, move, or rename result.
 * @description Source and destination paths.
 */
export interface WorkspacePair {
  /** Always true for pairs */
  success: true
  /** Absolute source path */
  source: string
  /** Absolute destination path */
  target: string
}

/**
 * Replace task for one file.
 * @description Scan state plus replacement settings.
 */
export interface WorkspacePatch extends WorkspaceScan {
  /** Replacement text for each match */
  text: string
  /** Keep match letter case in replacement */
  preserveCase: boolean
}

/**
 * Path list input.
 * @description Paths with optional timeout.
 */
export interface WorkspacePath extends WorkspaceTimed {
  /** Absolute paths to process */
  paths: string[]
}

/**
 * Zero-based line and character position.
 * @description Used by match ranges.
 */
export interface WorkspacePosition {
  /** Zero-based line index */
  line: number
  /** Zero-based character index */
  character: number
}

/**
 * Match probe for one query.
 * @description Finds next match inside chunk limit.
 */
export interface WorkspaceProbe {
  /** Index of last located match */
  found: number
  /** Length of last located match */
  width: number
  /** Query can use lowered content */
  lowered: boolean
  /** Locate next match within limit */
  locate: (content: string, lower: string | undefined, cursor: number, limit: number) => boolean
}

/**
 * Query input.
 * @description Text query with matching options.
 */
export interface WorkspaceQuery {
  /** Query text or pattern */
  query: string
  /** Match letter case exactly */
  matchCase: boolean
  /** Require whole word matches */
  wholeWord: boolean
  /** Treat query as regular expression */
  regex: boolean
}

/**
 * Match range inside a file.
 * @description Start and end positions.
 */
export interface WorkspaceRange {
  /** Range start position */
  start: WorkspacePosition
  /** Range end position */
  end: WorkspacePosition
}

/**
 * Failed transfer result.
 * @description Source path with failure reason.
 */
export interface WorkspaceReject {
  /** Always false for rejects */
  success: false
  /** Absolute source path */
  source: string
  /** Failure reason */
  reason: WorkspaceReason
}

/**
 * Rename request input.
 * @description Source path with new base name.
 */
export interface WorkspaceRename extends WorkspaceTimed {
  /** Absolute path to rename */
  path: string
  /** New base name */
  name: string
}

/**
 * Stream result with abort control.
 * @description Async iterable that can be aborted.
 * @template Item - Item type yielded by stream
 */
export interface WorkspaceResult<Item> extends AsyncIterable<Item> {
  /** Abort the running stream */
  abort: () => void
}

/**
 * Scan task for one file.
 * @description Matcher plus path and abort signal.
 */
export interface WorkspaceScan extends WorkspaceMatcher {
  /** Absolute file path */
  path: string
  /** Signal that stops scanning */
  signal: AbortSignal
}

/**
 * Search request input.
 * @description Paths, globs, and query options.
 */
export interface WorkspaceSeek extends WorkspacePath, WorkspaceQuery {
  /** Globs that must match */
  included: string[]
  /** Globs that must not match */
  excluded: string[]
}

/**
 * File timestamps in milliseconds.
 * @description Access, modify, and create times.
 */
export interface WorkspaceTime {
  /** Last access time */
  opened: number
  /** Last modify time */
  modified: number
  /** Creation time */
  created: number
}

/**
 * Optional timeout input.
 * @description Zero means no timeout.
 */
export interface WorkspaceTimed {
  /** Milliseconds before timeout */
  timeout?: number
}

/**
 * Copy or move request input.
 * @description Paths with destination target.
 */
export interface WorkspaceTransfer extends WorkspacePath {
  /** Destination folder or new path */
  target: string
}

/**
 * Watch controller.
 * @description Adds, removes, lists, and disposes watchers.
 */
export interface WorkspaceWatch {
  /** Start watching more folders */
  add: (paths: string[]) => void
  /** Stop every watcher */
  dispose: () => void
  /** List watched folder paths */
  list: () => string[]
  /** Stop watching folders */
  remove: (paths: string[]) => void
}

/**
 * Watch event result.
 * @description Kind and path of change.
 */
export interface WorkspaceWatchEvent {
  /** Always true for events */
  success: true
  /** Change kind */
  kind: WorkspaceWatchKind
  /** Absolute path that changed */
  path: string
}

/**
 * Watch failure result.
 * @description Path with invalid or missing reason.
 */
export interface WorkspaceWatchFail extends WorkspaceMiss {
  /** Failure reason */
  reason: 'invalid' | 'missing'
}

/**
 * Watch request input.
 * @description Folder paths with event callback.
 */
export interface WorkspaceWatchInput {
  /** Folder paths to watch */
  paths: string[]
  /** Called for every event or failure */
  callback: (event: WorkspaceWatchEvent | WorkspaceWatchFail) => void
}

/**
 * Write request input.
 * @description File path with text content.
 */
export interface WorkspaceWrite extends WorkspaceTimed {
  /** Absolute file path */
  path: string
  /** Text written into file */
  content: string
}

/** Relation between source and destination. */
export type WorkspaceFileLink = 'same' | 'nested' | 'empty' | 'exists' | 'clear'

/** Entry kind, file or folder. */
export type WorkspaceKind = 'file' | 'folder'

/** Failure reason values. */
export type WorkspaceReason = 'binary' | 'exists' | 'invalid' | 'missing' | 'timeout'

/** Watch change kinds. */
export type WorkspaceWatchKind = 'created' | 'changed' | 'deleted' | 'renamed'
