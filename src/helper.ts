import type * as Types from '@app/types.ts'

/**
 * Shared pattern and error helpers.
 * @description Compiles globs, maps errors, tracks visited paths.
 */
export default class Helper {
  /**
   * Detect invalid UTF-8 decoding errors.
   * @description Checks TextDecoder failure messages.
   * @param error - Caught error value
   * @returns True when error is a decoding failure
   */
  static bytes(error: unknown): boolean {
    return error instanceof TypeError && error.message.startsWith('The encoded data')
  }

  /**
   * Compile a glob pattern into regex.
   * @description Supports star, double star, question mark.
   * @param pattern - Glob pattern text
   * @returns Compiled glob with expression and root flag
   */
  static compile(pattern: string): Types.WorkspaceGlob {
    const normalized = pattern.replaceAll('\\', '/')
    let source = ''
    for (let index = 0; index < normalized.length; index++) {
      const charCode = normalized.charCodeAt(index)
      if (charCode === 42 && normalized.charCodeAt(index + 1) === 42) {
        const ahead = index + 2
        const hasSlash = ahead < normalized.length && normalized.charCodeAt(ahead) === 47
        source += hasSlash ? '(?:[^/]+/)*' : '[\\s\\S]*'
        index = hasSlash ? ahead : ahead - 1
        continue
      }
      if (charCode === 42) {
        source += '[^/]*'
      } else if (charCode === 63) {
        source += '[^/]'
      } else if (
        charCode === 46 || charCode === 43 || charCode === 94 || charCode === 36 ||
        charCode === 123 || charCode === 125 || charCode === 40 || charCode === 41 ||
        charCode === 124 || charCode === 91 || charCode === 93
      ) {
        source += `\\${normalized[index]}`
      } else {
        source += normalized[index]!
      }
    }
    return { expression: new RegExp(`^${source}$`), rooted: normalized.includes('/') }
  }

  /**
   * Read an error code value.
   * @description Returns empty string when code missing.
   * @param error - Caught error value
   * @returns Error code string
   */
  static errno(error: unknown): string {
    return typeof error === 'object' && error !== null && 'code' in error
      ? String((error as Record<string, unknown>)['code'])
      : ''
  }

  /**
   * Test a code unit for words.
   * @description Treats digits, letters, underscore, non ASCII.
   * @param point - UTF-16 code unit
   * @returns True when code unit is a word character
   */
  static isWord(point: number): boolean {
    return (point >= 48 && point <= 57) || (point >= 65 && point <= 90) || point === 95 ||
      (point >= 97 && point <= 122) || point > 127
  }

  /**
   * Test a path against compiled globs.
   * @description Rooted globs match full path, others basename.
   * @param filePath - Path to test
   * @param patterns - Compiled glob list
   * @returns True when any glob matches
   */
  static matches(filePath: string, patterns: Types.WorkspaceGlob[]): boolean {
    const basename = filePath.slice(filePath.lastIndexOf('/') + 1)
    for (let index = 0; index < patterns.length; index++) {
      const pattern = patterns[index]!
      if (pattern.expression.test(pattern.rooted ? filePath : basename)) {
        return true
      }
    }
    return false
  }

  /**
   * Map error to a workspace reason.
   * @description Maps errno codes and decoding failures.
   * @param error - Caught error value
   * @returns Workspace reason value
   */
  static reason(error: unknown): Types.WorkspaceReason {
    const errno = Helper.errno(error)
    if (errno === 'ENOENT' || errno === 'ENOTDIR' || errno === 'ELOOP') {
      return 'missing'
    }
    if (errno === 'EEXIST' || errno === 'ERR_FS_CP_EEXIST' || errno === 'EISDIR') {
      return 'exists'
    }
    if (errno === 'ERR_ENCODING_INVALID_ENCODED_DATA' || Helper.bytes(error)) {
      return 'binary'
    }
    return 'invalid'
  }

  /**
   * Track paths inside a visited set.
   * @description Adds path when not present.
   * @param filePath - Path to record
   * @param visited - Set of visited paths
   * @returns True when path was already visited
   */
  static visited(filePath: string, visited: Set<string>): boolean {
    return visited.has(filePath) || (visited.add(filePath), false)
  }

  /**
   * Measure code point width at cursor.
   * @description Returns two for surrogate pairs.
   * @param content - Text being measured
   * @param cursor - Index of code point
   * @returns Width in UTF-16 units
   */
  static width(content: string, cursor: number): number {
    return (content.codePointAt(cursor) ?? 0) > 0xffff ? 2 : 1
  }
}
