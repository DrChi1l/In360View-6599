// OS Code-Point Open is Great Britain postcode data, not an address directory.
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const url = "https://api.os.uk/downloads/v1/products/CodePointOpen/downloads?area=GB&format=CSV&redirect";

export async function buildCodePointIndex() {
  const temp = await mkdtemp(join(tmpdir(), "in360-codepoint-"));
  try {
    const fixture = process.env.IN360VIEW_CODEPOINT_ARCHIVE;
    const archive = fixture || join(temp, "codepo_gb.zip");
    if (!fixture) {
      execFileSync("curl", ["--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https", "--max-time", "40", "--retry", "2", "--max-filesize", "35000000", "--output", archive, url], {timeout: 130_000});
    }
    const size = (await stat(archive)).size;
    if (size < 8_000_000 || size > 35_000_000) throw new Error("Unexpected Code-Point Open archive size");
    const read = (pattern, maxBuffer) => execFileSync("unzip", ["-p", archive, pattern], {encoding:"utf8", maxBuffer, timeout:45_000});
    const metadata = read("Doc/metadata.txt", 64_000);
    const release = metadata.match(/^RM UPDATE DATE:\s*(\d{8})/m)?.[1];
    if (!release) throw new Error("Code-Point Open release date not found");
    const codes = new Set();
    for (const line of read("Data/CSV/*.csv", 250_000_000).split("\n")) {
      const code = line.match(/^"([A-Z0-9 ]{5,8})",/)?.[1]?.replace(/ /g, "");
      if (code && /^(?:GIR0AA|[A-Z]{1,2}\d[A-Z\d]?\d[ABD-HJLNP-UW-Z]{2})$/.test(code)) codes.add(code.padEnd(7, " "));
    }
    if (codes.size < 1_500_000 || codes.size > 2_250_000 || !codes.has("SW1A2AA")) throw new Error("Incomplete Code-Point Open postcode index");
    console.log(`Code-Point Open: ${codes.size} GB postcodes (Royal Mail update ${release})`);
    return {gzipBase64: gzipSync(Buffer.from([...codes].sort().join(""), "ascii")).toString("base64"), release};
  } finally {
    await rm(temp, {recursive:true, force:true});
  }
}
