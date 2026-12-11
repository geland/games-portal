import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

export function isButtsPack(key) {
  return /^releases\/butts\/v\d+\.\d+\.\d+\/web\/[^/]+\.pck$/.test(key);
}

// The manifest identifies downloaded, decoded game content. Only the HTTP
// representation changes. Keep old, unencoded releases readable on resume.
export function decodedObject(body, encoding, file) {
  if (!encoding || encoding === "identity") return body;
  if (encoding === "gzip" && isButtsPack(file.key)) return Readable.from(body).compose(createGunzip());
  throw new Error(`Unexpected object content encoding for ${file.key}`);
}

export async function withUploadRepresentation(file, upload) {
  if (!isButtsPack(file.key)) return upload(file);
  const directory = await mkdtemp(path.join(tmpdir(), "butts-pack-"));
  try {
    const filename = path.join(directory, "data.gz");
    await pipeline(createReadStream(file.filename), createGzip({ level: 6 }), createWriteStream(filename));
    const { size } = await stat(filename);
    if (size >= file.size) return await upload(file);
    const hash = createHash("md5");
    for await (const chunk of createReadStream(filename)) hash.update(chunk);
    return await upload({ filename, size, md5: hash.digest("base64"), encoding: "gzip" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
