export function hasPdfEnvelope(bytes: Uint8Array) {
  // Cheap envelope check only. Neither the website nor the server renders/executes customer PDF content.
  const header = Buffer.from(bytes.subarray(0, 16)).toString("latin1");
  const tail = Buffer.from(bytes.subarray(Math.max(0, bytes.length - 1024))).toString("latin1");
  return /^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n)/.test(header) && /%%EOF[\u0000\t\n\f\r ]*$/.test(tail);
}
