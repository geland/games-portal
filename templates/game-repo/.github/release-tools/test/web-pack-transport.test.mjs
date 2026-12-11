import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buffer } from "node:stream/consumers";
import test from "node:test";
import { withUploadRepresentation, decodedObject } from "../web-pack-transport.mjs";

test("the web pack round-trips and existing releases resume unchanged", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pack-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const bytes = Buffer.alloc(65536, 42);
  const file = { key: "releases/butts/v1.2.3/web/index.pck", filename: path.join(dir, "index.pck"), size: bytes.length };
  await writeFile(file.filename, bytes);
  let tmp;
  await withUploadRepresentation(file, async (rep) => {
    tmp = rep.filename;
    const encoded = await readFile(tmp);
    assert.ok(rep.size < file.size);
    assert.equal(rep.size, encoded.length);
    assert.equal(rep.md5, createHash("md5").update(encoded).digest("base64"));
    assert.deepEqual(await buffer(decodedObject(createReadStream(tmp), rep.encoding, file)), bytes);
  });
  await assert.rejects(stat(tmp), { code: "ENOENT" });
  assert.deepEqual(await buffer(decodedObject(createReadStream(file.filename), undefined, file)), bytes);
  await writeFile(file.filename, randomBytes(bytes.length));
  await withUploadRepresentation(file, (rep) => assert.equal(rep, file));
  for (const key of ["releases/other/v1.2.3/web/index.pck", "downloads/butts/mac.zip"]) {
    const other = { ...file, key };
    await withUploadRepresentation(other, (rep) => assert.equal(rep, other));
  }
});
