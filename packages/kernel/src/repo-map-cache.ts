// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createHasher } from "./primitives.js";
import type { Hasher } from "./types.js";
import { extractFileSymbols, type SourceSymbol } from "./issue-symbol-localization.js";

/**
 * Repo map cache / incremental index (item 60).
 *
 * `repoCognitionForTurn` re-extracted every symbol from every supplied file
 * on every turn: a repo map is exactly the kind of structure that changes
 * one file at a time and is read whole. This index keys each file's symbols
 * by content hash, so an incremental update re-extracts only files whose
 * text actually changed, drops files that left the set, and reports what
 * it did -- a caller can tell a warm incremental hit from a cold build
 * instead of guessing from latency.
 *
 * Bounded LRU by file count; symbols are returned as copies of the array
 * (records shared, treated immutable) so a caller sorting its result does
 * not reorder the index.
 */

export interface RepoMapFileInput {
  readonly path: string;
  readonly text: string;
}

export interface RepoMapUpdateReport {
  readonly filesConsidered: number;
  /** Files whose content hash changed (or are new) and were re-extracted. */
  readonly reextractedPaths: readonly string[];
  /** Files served from the index unchanged. */
  readonly reusedPaths: readonly string[];
  /** Files present in the previous index but absent from this update. */
  readonly removedPaths: readonly string[];
  readonly symbolCount: number;
}

interface RepoMapEntry {
  contentHash: string;
  symbols: SourceSymbol[];
}

export class RepoMapCache {
  private readonly entries = new Map<string, RepoMapEntry>();
  private readonly hasher: Hasher;
  private readonly maxFiles: number;
  private updates = 0;
  private totalReextractions = 0;

  constructor(options: { maxFiles?: number; hasher?: Hasher } = {}) {
    this.maxFiles = options.maxFiles ?? 4096;
    if (!(this.maxFiles > 0)) throw new RangeError("repo map cache maxFiles must be positive");
    this.hasher = options.hasher ?? createHasher();
  }

  /**
   * Bring the index to exactly `files`: extract changed/new, reuse
   * unchanged, forget removed. Returns every symbol in path order so the
   * result is deterministic regardless of input order.
   */
  update(files: readonly RepoMapFileInput[]): { symbols: SourceSymbol[]; report: RepoMapUpdateReport } {
    this.updates++;
    const seen = new Set<string>();
    const reextractedPaths: string[] = [];
    const reusedPaths: string[] = [];
    for (const file of files) {
      if (seen.has(file.path)) continue;
      seen.add(file.path);
      const contentHash = this.hasher.digestHex(file.text);
      const existing = this.entries.get(file.path);
      if (existing && existing.contentHash === contentHash) {
        // LRU touch.
        this.entries.delete(file.path);
        this.entries.set(file.path, existing);
        reusedPaths.push(file.path);
        continue;
      }
      this.entries.delete(file.path);
      this.entries.set(file.path, { contentHash, symbols: extractFileSymbols(file.path, file.text) });
      reextractedPaths.push(file.path);
      this.totalReextractions++;
    }
    const removedPaths: string[] = [];
    for (const path of [...this.entries.keys()]) {
      if (!seen.has(path)) {
        this.entries.delete(path);
        removedPaths.push(path);
      }
    }
    while (this.entries.size > this.maxFiles) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
      removedPaths.push(oldest.value);
    }
    const symbols = [...seen].sort().flatMap(path => [...(this.entries.get(path)?.symbols ?? [])]);
    return {
      symbols,
      report: {
        filesConsidered: seen.size,
        reextractedPaths: reextractedPaths.sort(),
        reusedPaths: reusedPaths.sort(),
        removedPaths: removedPaths.sort(),
        symbolCount: symbols.length
      }
    };
  }

  stats(): { files: number; updates: number; totalReextractions: number } {
    return { files: this.entries.size, updates: this.updates, totalReextractions: this.totalReextractions };
  }

  clear(): void {
    this.entries.clear();
  }
}
