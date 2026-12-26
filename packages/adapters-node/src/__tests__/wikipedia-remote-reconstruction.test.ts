// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createWikipediaInputManifest } from "../wikipedia-input-manifest.js";
import { REMOTE_WIKIPEDIA_SOURCE_SCHEMA, type RemoteWikipediaSource } from "../wikipedia-remote-source.js";
import {
  listWikipediaBlockOffsets, readContentAddressedWikipediaArchiveBlob,
  type WikipediaArchiveDescriptor, type WikipediaArchiveReference
} from "../wikipedia.js";
import { WIKIPEDIA_SURFACE_TRANSFORM } from "../wikipedia-markup.js";

const python = process.platform === "win32" ? "python" : "python3";
const compress = (text: string) => execFileSync(python,
  ["-c", "import bz2,sys;sys.stdout.buffer.write(bz2.compress(sys.stdin.buffer.read()))"], { input: text });
const sha = (kind: string, bytes: Buffer | string) => createHash(kind).update(bytes).digest("hex");

describe("remote Wikipedia archive reconstruction (item 16)", () => {
  it("reconstructs a retained article by HTTP Range without a local dump", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "scce-remote-reconstruct-"));
    const raw = "Albedo is the fraction of sunlight diffusely reflected by a body.";
    const xml = `<mediawiki><page><title>Albedo</title><ns>0</ns><id>7</id><revision><id>13</id><text>${raw}</text></revision></page></mediawiki>`;
    const block = compress(xml);
    const dumpBytes = Buffer.concat([compress("<mediawiki></mediawiki>"), block]);
    const blockOffset = dumpBytes.length - block.length;
    const index = `${blockOffset}:7:Albedo\n`;
    const source: RemoteWikipediaSource = {
      schema: REMOTE_WIKIPEDIA_SOURCE_SCHEMA,
      url: "https://example.test/enwiki-20261201-pages-articles-multistream.xml.bz2",
      byteLength: dumpBytes.length,
      expectedSha1: sha("sha1", dumpBytes),
      indexSha256: sha("sha256", index),
      etag: '"pinned-v1"'
    };
    const dumpPath = path.join(root, "enwiki-20261201-pages-articles-multistream.xml.bz2.remote.json");
    const indexPath = path.join(root, "index.txt");
    await writeFile(dumpPath, JSON.stringify(source));
    await writeFile(indexPath, index);
    const manifest = await createWikipediaInputManifest({
      dumpPath, indexPath, cacheDir: path.join(root, "hashes"),
      normalizationIdentity: WIKIPEDIA_SURFACE_TRANSFORM, compilerIdentity: "fixture",
      semanticConfig: { maxArticleChars: 4096 }
    });
    expect(manifest.inputs.remoteDump).toEqual(source);
    const archive: WikipediaArchiveDescriptor = {
      schema: "scce.wikipedia_archive.v1", manifest, python, maxBlockBytes: 1024 * 1024, maxArticleChars: 4096
    };
    const reference: WikipediaArchiveReference = {
      schema: "scce.wikipedia_archive_page.v1", blockOffset, blockEnd: dumpBytes.length,
      pageId: "7", revisionId: "13", representation: "original",
      transformId: `${WIKIPEDIA_SURFACE_TRANSFORM}+redact-secrets`
    };
    const fetcher = vi.fn<typeof fetch>(async (_url, init) => {
      const range = /^bytes=(\d+)-(\d+)$/u.exec(new Headers(init?.headers).get("Range") ?? "")!;
      const start = Number(range[1]), end = Number(range[2]);
      // Only the indexed block may be fetched, never the whole dump.
      expect(start).toBe(blockOffset);
      expect(end).toBe(dumpBytes.length - 1);
      return new Response(new Uint8Array(dumpBytes.subarray(start, end + 1)).buffer, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${dumpBytes.length}`,
          ETag: source.etag, "Content-Length": String(end - start + 1)
        }
      });
    });
    const bytes = Buffer.from(raw);
    const identity = { contentHash: `sha256_${sha("sha256", bytes)}`, byteLength: bytes.length };
    const read = await readContentAddressedWikipediaArchiveBlob(archive, reference, identity, { fetchSource: fetcher });
    expect(read).toEqual(bytes);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("lists distinct block offsets from the index for stratified selection", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "scce-block-offsets-"));
    const indexPath = path.join(root, "index.txt");
    await writeFile(indexPath, "0:1:A\n0:2:B\n500:3:C\n900:4:D\n900:5:E\n");
    expect(await listWikipediaBlockOffsets(indexPath, python)).toEqual([0, 500, 900]);
  });
});
