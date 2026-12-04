import type * as Types from '@app/types.ts'
import Helper from '@app/helper.ts'

/**
 * Text scanning helpers.
 * @description Builds match probes and collects ranges per chunk.
 */
export default class Scan {
  /** Encoder used for staging output */
  static readonly encoder = new TextEncoder()
  /** Per-path replace locks */
  static readonly locks = new Map<string, Promise<void>>()

  /**
   * Build a probe for a query.
   * @description Rejects empty and invalid patterns.
   * @param input - Query with matching options
   * @returns Matcher or failure result
   */
  static matcher(input: Types.WorkspaceQuery): Types.WorkspaceMatcher | Types.WorkspaceFail {
    if (input.query.length === 0 || (input.regex && input.query.length > 4096)) {
      return { success: false, reason: 'invalid' }
    }
    if (input.regex) {
      try {
        const pattern = new RegExp(input.query, input.matchCase ? 'gmu' : 'gimu')
        const limit = 16384
        const probe: Types.WorkspaceProbe = {
          found: 0,
          width: 0,
          lowered: false,
          locate: () => false
        }
        probe.locate = (content, _lower, cursor, bound) => {
          while (cursor < bound) {
            pattern.lastIndex = cursor
            const match = pattern.exec(content)
            if (match === null || match.index >= bound) {
              return false
            }
            const width = match[0].length
            if (
              width > 0 && width <= limit &&
              Scan.token(content, match.index, width, input.wholeWord)
            ) {
              probe.found = match.index
              probe.width = width
              return true
            }
            cursor = match.index + Helper.width(content, match.index)
          }
          return false
        }
        return { limit, probe }
      } catch {
        return { success: false, reason: 'invalid' }
      }
    }
    let plain = true
    for (let index = 0; index < input.query.length; index++) {
      if (input.query.charCodeAt(index) > 127) {
        plain = false
        break
      }
    }
    const probe: Types.WorkspaceProbe = {
      found: 0,
      width: 0,
      lowered: !input.matchCase && plain,
      locate: () => false
    }
    if (input.matchCase) {
      probe.locate = (content, _lower, cursor, bound) => {
        let found = content.indexOf(input.query, cursor)
        while (found >= 0 && found < bound) {
          if (Scan.token(content, found, input.query.length, input.wholeWord)) {
            probe.found = found
            probe.width = input.query.length
            return true
          }
          found = content.indexOf(input.query, found + 1)
        }
        return false
      }
    } else {
      const lowered = input.query.toLowerCase()
      const folded = new Int32Array(input.query.length)
      for (let index = 0; index < input.query.length; index++) {
        const charCode = input.query.charCodeAt(index)
        folded[index] = charCode >= 65 && charCode <= 90 ? charCode + 32 : charCode
      }
      probe.locate = (content, lower, cursor, bound) => {
        if (lower !== undefined) {
          let found = lower.indexOf(lowered, cursor)
          while (found >= 0 && found < bound) {
            if (Scan.token(content, found, input.query.length, input.wholeWord)) {
              probe.found = found
              probe.width = input.query.length
              return true
            }
            found = lower.indexOf(lowered, found + 1)
          }
          return false
        }
        while (cursor < bound) {
          const width = (() => {
            if (plain) {
              if (cursor + folded.length > content.length) {
                return 0
              }
              for (let offset = 0; offset < folded.length; offset++) {
                const charCode = content.charCodeAt(cursor + offset)
                if (charCode > 127) {
                  if (
                    String.fromCharCode(charCode).toLowerCase() !==
                      String.fromCharCode(folded[offset]!)
                  ) {
                    return 0
                  }
                  continue
                }
                const unit = charCode >= 65 && charCode <= 90 ? charCode + 32 : charCode
                if (unit !== folded[offset]) {
                  return 0
                }
              }
              return folded.length
            }
            let position = cursor
            let queryCursor = 0
            while (queryCursor < input.query.length) {
              const queryWidth = Helper.width(input.query, queryCursor)
              const piece = input.query.slice(queryCursor, queryCursor + queryWidth)
              queryCursor += queryWidth
              const point = content.codePointAt(position)
              if (point === undefined) {
                return 0
              }
              const pointWidth = point > 0xffff ? 2 : 1
              if (
                content.slice(position, position + pointWidth).toLowerCase() !==
                  piece.toLowerCase()
              ) {
                return 0
              }
              position += pointWidth
            }
            return position - cursor
          })()
          if (width > 0 && Scan.token(content, cursor, width, input.wholeWord)) {
            probe.found = cursor
            probe.width = width
            return true
          }
          cursor += Helper.width(content, cursor)
        }
        return false
      }
    }
    return { limit: input.query.length, probe }
  }

  /**
   * Scan a chunk and collect ranges.
   * @description Handles chunk boundaries and pending text.
   * @param chunk - Decoded chunk text
   * @param final - True when last chunk
   * @param state - Cursor state
   * @param props - Scan or patch settings
   * @param ranges - Collected match ranges
   * @param parts - Replacement output parts
   */
  static sweep(
    chunk: string,
    final: boolean,
    state: Types.WorkspaceCursor,
    props: Types.WorkspaceScan | Types.WorkspacePatch,
    ranges: Types.WorkspaceRange[],
    parts: string[] | undefined
  ): void {
    const joined = `${state.before}${state.pending}${chunk}`
    const start = state.before.length
    let limit = Math.max(start, final ? joined.length : joined.length - props.limit)
    const ahead = joined.charCodeAt(limit - 1)
    if (limit > start && limit < joined.length && ahead >= 0xd800 && ahead <= 0xdbff) {
      limit--
    }
    const lower = props.probe.lowered && !/\P{ASCII}/u.test(joined)
      ? joined.toLowerCase()
      : undefined
    let cursor = start
    while (cursor < limit && props.probe.locate(joined, lower, cursor, limit)) {
      const found = props.probe.found
      if (found > cursor) {
        parts?.push(joined.slice(cursor, found))
        Scan.place(joined, cursor, found - cursor, state)
        cursor = found
      }
      const length = props.probe.width
      const begin = { line: state.line, character: state.character }
      Scan.place(joined, cursor, length, state)
      ranges.push({ start: begin, end: { line: state.line, character: state.character } })
      if (parts !== undefined && 'text' in props) {
        const matched = joined.slice(cursor, cursor + length)
        let replacement = props.text
        if (props.preserveCase && matched.length > 0 && replacement.length > 0) {
          const lower = matched.toLowerCase()
          const upper = matched.toUpperCase()
          if (matched === lower && matched !== upper) {
            replacement = replacement.toLowerCase()
          } else if (matched === upper && matched !== lower) {
            replacement = replacement.toUpperCase()
          } else {
            const head = matched.charAt(0)
            if (
              head !== head.toLowerCase() && matched.slice(1) === matched.slice(1).toLowerCase()
            ) {
              replacement = `${replacement.charAt(0).toUpperCase()}${
                replacement.slice(1).toLowerCase()
              }`
            }
          }
        }
        parts.push(replacement)
      }
      cursor += length
    }
    if (cursor < limit) {
      parts?.push(joined.slice(cursor, limit))
      Scan.place(joined, cursor, limit - cursor, state)
      cursor = limit
    }
    if (cursor > start) {
      state.before = joined.charAt(cursor - 1)
    }
    state.pending = joined.slice(cursor)
  }

  /**
   * Advance the cursor state by text.
   * @description Counts lines and characters.
   * @param content - Text being scanned
   * @param cursor - Start index
   * @param length - Length to advance
   * @param state - Cursor state to update
   */
  private static place(
    content: string,
    cursor: number,
    length: number,
    state: Types.WorkspaceCursor
  ): void {
    for (let index = cursor; index < cursor + length; index++) {
      if (content.charCodeAt(index) === 10) {
        state.line++
        state.character = 0
      } else {
        state.character++
      }
    }
  }

  /**
   * Check the whole word boundaries.
   * @description Rejects matches touching word characters.
   * @param content - Text being scanned
   * @param cursor - Match start index
   * @param length - Match length
   * @param wholeWord - Require whole word matches
   * @returns True when boundaries are valid
   */
  private static token(
    content: string,
    cursor: number,
    length: number,
    wholeWord: boolean
  ): boolean {
    return !wholeWord ||
      (!Helper.isWord(content.charCodeAt(cursor - 1)) &&
        !Helper.isWord(content.charCodeAt(cursor + length)))
  }
}
