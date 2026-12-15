import type { SongMetadata } from '../types/visualizer';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

// Standard Adobe / ISO BMFF XMP UUID (be7acfcb-97a9-42e8-9c71-999491e3afac)
// Read by Windows Explorer Details, Premiere Pro, CapCut, DaVinci Resolve, macOS Spotlight, ExifTool
const XMP_UUID = new Uint8Array([
  0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8,
  0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac,
]);

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  dv.setUint32(offset, val >>> 0, false);
}

function readU32BE(buf: Uint8Array, offset: number): number {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return dv.getUint32(offset, false);
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function readBoxType(buf: Uint8Array, offset: number): string {
  return String.fromCharCode(
    buf[offset],
    buf[offset + 1],
    buf[offset + 2],
    buf[offset + 3]
  );
}

function readBoxHeader(
  buf: Uint8Array,
  pos: number,
  limit: number
): { size: number; headerLen: number; type: string } | null {
  if (pos + 8 > limit) return null;
  let size = readU32BE(buf, pos);
  const type = readBoxType(buf, pos + 4);
  let headerLen = 8;

  if (size === 0) {
    size = limit - pos;
  } else if (size === 1) {
    if (pos + 16 > limit) return null;
    const hi = readU32BE(buf, pos + 8);
    const lo = readU32BE(buf, pos + 12);
    size = hi * 0x100000000 + lo;
    headerLen = 16;
  }

  if (size < headerLen || pos + size > limit) return null;
  return { size, headerLen, type };
}

function makeBox(typeBytes: Uint8Array, payloadParts: Uint8Array[]): Uint8Array {
  const payload = concatBytes(payloadParts);
  const box = new Uint8Array(8 + payload.length);
  writeU32BE(box, 0, box.length);
  box.set(typeBytes.subarray(0, 4), 4);
  box.set(payload, 8);
  return box;
}

function makeIlstTextAtom(fourccBytes: Uint8Array, value: string): Uint8Array | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const utf8 = textEncoder.encode(trimmed);
  // data atom: size(4) + 'data'(4) + type=1(UTF-8)(4) + locale=0(4) + utf8
  const dataPayload = new Uint8Array(8 + utf8.length);
  writeU32BE(dataPayload, 0, 1); // UTF-8 string indicator
  writeU32BE(dataPayload, 4, 0); // default locale
  dataPayload.set(utf8, 8);
  const dataBox = makeBox(asciiBytes('data'), [dataPayload]);
  return makeBox(fourccBytes, [dataBox]);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function hasAnySongMetadata(metadata: SongMetadata): boolean {
  return Boolean(
    metadata.title.trim() ||
      metadata.artist.trim() ||
      metadata.album.trim() ||
      metadata.year.trim() ||
      metadata.genre.trim() ||
      metadata.comment.trim()
  );
}

/**
 * Builds the standard ISO BMFF / iTunes `udta > meta > ilst` atom block.
 * Populates all widely recognized tags read by Windows Explorer, macOS Finder,
 * VLC, QuickTime, FFmpeg/FFprobe, MediaInfo, iOS, and Android:
 *   ©nam (Title), ©ART (Artist), aART (Album Artist), ©alb (Album),
 *   ©day (Year/Date), ©gen (Genre), ©cmt (Comment), cprt (Copyright),
 *   desc (Description), ©too (Clean Encoding Tool).
 */
function buildUdtaBox(metadata: SongMetadata): Uint8Array | null {
  if (!hasAnySongMetadata(metadata)) return null;

  const items: Uint8Array[] = [];
  const push = (bytes: Uint8Array, value: string) => {
    const atom = makeIlstTextAtom(bytes, value);
    if (atom) items.push(atom);
  };

  const title = metadata.title.trim();
  const artist = metadata.artist.trim();
  const album = metadata.album.trim();
  const year = metadata.year.trim();
  const genre = metadata.genre.trim();
  const comment = metadata.comment.trim();

  push(new Uint8Array([0xa9, 0x6e, 0x61, 0x6d]), title); // ©nam — Title
  push(new Uint8Array([0xa9, 0x41, 0x52, 0x54]), artist); // ©ART — Artist / Contributing Artists
  push(asciiBytes('aART'), artist); // aART — Album Artist (Windows Explorer & Apple)
  push(new Uint8Array([0xa9, 0x61, 0x6c, 0x62]), album); // ©alb — Album
  push(new Uint8Array([0xa9, 0x64, 0x61, 0x79]), year); // ©day — Year / Release Date
  push(new Uint8Array([0xa9, 0x67, 0x65, 0x6e]), genre); // ©gen — Genre
  push(new Uint8Array([0xa9, 0x63, 0x6d, 0x74]), comment); // ©cmt — Comment
  push(asciiBytes('cprt'), comment); // cprt — Copyright (Windows Explorer Details)
  push(asciiBytes('desc'), comment); // desc — Description
  push(
    new Uint8Array([0xa9, 0x74, 0x6f, 0x6f]),
    artist ? `${artist} Studio` : 'Photo Audio Spectrum Visualizer'
  ); // ©too — Clean encoder tag (zero AI traces)

  if (items.length === 0) return null;

  const ilst = makeBox(asciiBytes('ilst'), items);

  // hdlr box inside meta: version+flags(4) + pre_defined(4) + 'mdir'(4) + 'appl'(4) + reserved(12) + name('\0')
  const hdlrPayload = new Uint8Array(25);
  hdlrPayload.set(asciiBytes('mdir'), 8);
  hdlrPayload.set(asciiBytes('appl'), 12);
  const hdlr = makeBox(asciiBytes('hdlr'), [hdlrPayload]);

  // meta is a FullBox: version+flags(4 zero bytes) + children
  const meta = makeBox(asciiBytes('meta'), [new Uint8Array(4), hdlr, ilst]);
  return makeBox(asciiBytes('udta'), [meta]);
}

/**
 * Builds a standards-compliant top-level XMP `uuid` box (placed after `mdat`, so it never
 * shifts sample offsets). Recognized by Windows File Explorer Properties, Adobe Premiere,
 * CapCut, DaVinci Resolve, ExifTool, and macOS Spotlight.
 */
function buildXmpUuidBox(metadata: SongMetadata): Uint8Array | null {
  if (!hasAnySongMetadata(metadata)) return null;

  const title = escapeXml(metadata.title.trim());
  const artist = escapeXml(metadata.artist.trim());
  const album = escapeXml(metadata.album.trim());
  const year = escapeXml(metadata.year.trim());
  const genre = escapeXml(metadata.genre.trim());
  const comment = escapeXml(metadata.comment.trim());

  const parts: string[] = [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpDM="http://ns.adobe.com/xmp/1.0/DynamicMedia/">',
  ];

  if (title) {
    parts.push(`<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${title}</rdf:li></rdf:Alt></dc:title>`);
  }
  if (artist) {
    parts.push(`<dc:creator><rdf:Seq><rdf:li>${artist}</rdf:li></rdf:Seq></dc:creator>`);
    parts.push(`<xmpDM:artist>${artist}</xmpDM:artist>`);
  }
  if (album) {
    parts.push(`<xmpDM:album>${album}</xmpDM:album>`);
  }
  if (year) {
    parts.push(`<xmpDM:releaseDate>${year}</xmpDM:releaseDate>`);
  }
  if (genre) {
    parts.push(`<xmpDM:genre>${genre}</xmpDM:genre>`);
  }
  if (comment) {
    parts.push(`<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${comment}</rdf:li></rdf:Alt></dc:description>`);
    parts.push(`<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${comment}</rdf:li></rdf:Alt></dc:rights>`);
    parts.push(`<xmpDM:logComment>${comment}</xmpDM:logComment>`);
  }
  parts.push(
    `<xmp:CreatorTool>${escapeXml(artist ? `${artist} Studio` : 'Photo Audio Spectrum Visualizer')}</xmp:CreatorTool>`
  );
  parts.push('</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>');

  const xmlBytes = textEncoder.encode(parts.join(''));
  return makeBox(asciiBytes('uuid'), [XMP_UUID, xmlBytes]);
}

const CONTAINER_BOXES = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts']);

/**
 * Recursively updates every stco (32-bit) and co64 (64-bit) chunk offset inside moov
 * after changing moov size by deltaBytes when moov precedes mdat (fastStart MP4).
 */
function shiftChunkOffsetsInContainer(
  buf: Uint8Array,
  start: number,
  end: number,
  deltaBytes: number
): void {
  if (deltaBytes === 0) return;
  let pos = start;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

  while (pos + 8 <= end) {
    const hdr = readBoxHeader(buf, pos, end);
    if (!hdr) break;
    const { size, headerLen, type } = hdr;

    if (type === 'stco') {
      const entryCount = readU32BE(buf, pos + headerLen + 4);
      let entryPos = pos + headerLen + 8;
      for (let i = 0; i < entryCount && entryPos + 4 <= pos + size; i++) {
        const oldOffset = dv.getUint32(entryPos, false);
        dv.setUint32(entryPos, (oldOffset + deltaBytes) >>> 0, false);
        entryPos += 4;
      }
    } else if (type === 'co64') {
      const entryCount = readU32BE(buf, pos + headerLen + 4);
      let entryPos = pos + headerLen + 8;
      for (let i = 0; i < entryCount && entryPos + 8 <= pos + size; i++) {
        const hi = dv.getUint32(entryPos, false);
        const lo = dv.getUint32(entryPos + 4, false);
        const updated = BigInt(hi) * 0x100000000n + BigInt(lo) + BigInt(deltaBytes);
        dv.setUint32(entryPos, Number(updated >> 32n) >>> 0, false);
        dv.setUint32(entryPos + 4, Number(updated & 0xffffffffn) >>> 0, false);
        entryPos += 8;
      }
    } else if (CONTAINER_BOXES.has(type)) {
      shiftChunkOffsetsInContainer(buf, pos + headerLen, pos + size, deltaBytes);
    }

    pos += size;
  }
}

/**
 * Strips any existing `udta` box inside `moov` so no stale/duplicate metadata boxes ever exist.
 */
function extractMoovChildrenWithoutUdta(
  src: Uint8Array,
  moovStart: number,
  moovEnd: number
): Uint8Array[] {
  const kept: Uint8Array[] = [];
  let pos = moovStart + 8;
  while (pos + 8 <= moovEnd) {
    const hdr = readBoxHeader(src, pos, moovEnd);
    if (!hdr) break;
    if (hdr.type !== 'udta') {
      kept.push(src.subarray(pos, pos + hdr.size));
    }
    pos += hdr.size;
  }
  return kept;
}

/**
 * Injects clean user-authored MP4 metadata (Title, Artist, Album, Year, Genre, Comment)
 * into a fresh WebCodecs/mp4-muxer MP4 buffer (which already has zero AI source tags).
 * Writes BOTH:
 *  1) Standard ISO BMFF / iTunes `moov > udta > meta > ilst` atoms (shifting stco/co64 cleanly)
 *  2) Top-level Adobe/ISO XMP `uuid` metadata box (appended after mdat)
 */
export function injectMp4Metadata(
  mp4Buffer: ArrayBuffer,
  metadata: SongMetadata
): ArrayBuffer {
  const udtaBox = buildUdtaBox(metadata);
  const xmpBox = buildXmpUuidBox(metadata);
  if (!udtaBox && !xmpBox) return mp4Buffer;

  const src = new Uint8Array(mp4Buffer);
  let pos = 0;
  let moovStart = -1;
  let moovEnd = -1;
  let mdatStart = -1;

  while (pos + 8 <= src.length) {
    const hdr = readBoxHeader(src, pos, src.length);
    if (!hdr) break;

    if (hdr.type === 'moov') {
      moovStart = pos;
      moovEnd = pos + hdr.size;
    } else if (hdr.type === 'mdat') {
      mdatStart = pos;
    }
    pos += hdr.size;
  }

  if (moovStart < 0 || moovEnd < 0) return mp4Buffer;

  const oldMoovLen = moovEnd - moovStart;
  const keptChildren = extractMoovChildrenWithoutUdta(src, moovStart, moovEnd);
  const newMoovParts = udtaBox ? [...keptChildren, udtaBox] : keptChildren;
  const newMoov = makeBox(asciiBytes('moov'), newMoovParts);
  const delta = newMoov.length - oldMoovLen;

  // Shift every stco/co64 chunk offset inside moov if moov sits BEFORE mdat (fastStart)
  if (mdatStart >= 0 && moovStart < mdatStart && delta !== 0) {
    shiftChunkOffsetsInContainer(newMoov, 8, newMoov.length, delta);
  }

  const tail = src.subarray(moovEnd);
  const outParts: Uint8Array[] = [src.subarray(0, moovStart), newMoov, tail];
  if (xmpBox) {
    outParts.push(xmpBox);
  }

  const combined = concatBytes(outParts);
  return combined.buffer as ArrayBuffer;
}

/**
 * Reads back embedded iTunes `ilst` metadata tags directly from an MP4 ArrayBuffer
 * to verify metadata presence in the exported file.
 */
export function readMp4Metadata(mp4Buffer: ArrayBuffer): Partial<SongMetadata> {
  const src = new Uint8Array(mp4Buffer);
  const result: Partial<SongMetadata> = {};

  function parseIlst(start: number, end: number) {
    let pos = start;
    while (pos + 8 <= end) {
      const atomHdr = readBoxHeader(src, pos, end);
      if (!atomHdr) break;
      const atomEnd = pos + atomHdr.size;
      const atomKeyBytes = src.subarray(pos + 4, pos + 8);
      const atomKeyHex = Array.from(atomKeyBytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      // Find child 'data' box
      let innerPos = pos + atomHdr.headerLen;
      while (innerPos + 8 <= atomEnd) {
        const dataHdr = readBoxHeader(src, innerPos, atomEnd);
        if (!dataHdr) break;
        if (dataHdr.type === 'data' && dataHdr.size > 16) {
          const textBytes = src.subarray(innerPos + 16, innerPos + dataHdr.size);
          const value = textDecoder.decode(textBytes).trim();
          if (value) {
            if (atomKeyHex === 'a96e616d') result.title = value; // ©nam
            else if (atomKeyHex === 'a9415254') result.artist = value; // ©ART
            else if (atomKeyHex === 'a9616c62') result.album = value; // ©alb
            else if (atomKeyHex === 'a9646179') result.year = value; // ©day
            else if (atomKeyHex === 'a967656e') result.genre = value; // ©gen
            else if (atomKeyHex === 'a9636d74') result.comment = value; // ©cmt
          }
        }
        innerPos += dataHdr.size;
      }

      pos = atomEnd;
    }
  }

  function walk(start: number, end: number) {
    let pos = start;
    while (pos + 8 <= end) {
      const hdr = readBoxHeader(src, pos, end);
      if (!hdr) break;
      if (hdr.type === 'moov' || hdr.type === 'udta') {
        walk(pos + hdr.headerLen, pos + hdr.size);
      } else if (hdr.type === 'meta') {
        // FullBox: skip 4 bytes version/flags
        walk(pos + hdr.headerLen + 4, pos + hdr.size);
      } else if (hdr.type === 'ilst') {
        parseIlst(pos + hdr.headerLen, pos + hdr.size);
      }
      pos += hdr.size;
    }
  }

  walk(0, src.length);
  return result;
}

/**
 * Builds a clean RIFF LIST/INFO metadata chunk for WAV files so users can also export
 * a completely clean audio track with their own tags and zero AI-generated source metadata.
 */
export function appendWavInfoMetadata(wavBlob: Blob, metadata: SongMetadata): Promise<Blob> {
  return wavBlob.arrayBuffer().then((arr) => {
    const entries: [string, string][] = [
      ['INAM', metadata.title.trim()],
      ['IART', metadata.artist.trim()],
      ['IPRD', metadata.album.trim()],
      ['ICRD', metadata.year.trim()],
      ['IGNR', metadata.genre.trim()],
      ['ICMT', metadata.comment.trim()],
      ['ICOP', metadata.comment.trim()],
    ].filter((pair): pair is [string, string] => pair[1].length > 0);

    if (entries.length === 0) return wavBlob;

    const subChunks: Uint8Array[] = [];
    for (const [tag, val] of entries) {
      const encoded = textEncoder.encode(val);
      // Null-terminated, padded to even byte boundary per RIFF spec
      const dataLen = encoded.length + 1;
      const paddedLen = dataLen % 2 === 1 ? dataLen + 1 : dataLen;
      const chunk = new Uint8Array(8 + paddedLen);
      chunk.set(asciiBytes(tag), 0);
      const dv = new DataView(chunk.buffer);
      dv.setUint32(4, dataLen, true);
      chunk.set(encoded, 8);
      subChunks.push(chunk);
    }

    const infoPayload = concatBytes([asciiBytes('INFO'), ...subChunks]);
    const listChunk = new Uint8Array(8 + infoPayload.length);
    listChunk.set(asciiBytes('LIST'), 0);
    new DataView(listChunk.buffer).setUint32(4, infoPayload.length, true);
    listChunk.set(infoPayload, 8);

    const src = new Uint8Array(arr);
    const combined = concatBytes([src, listChunk]);
    // Update RIFF total chunk size at bytes 4..7 (little-endian)
    new DataView(combined.buffer).setUint32(4, combined.length - 8, true);
    return new Blob([combined.buffer as ArrayBuffer], { type: 'audio/wav' });
  });
}

function encodeUtf16LeWithBom(str: string): Uint8Array {
  const out = new Uint8Array(2 + str.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out[2 + i * 2] = code & 0xff;
    out[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }
  return out;
}

function makeId3v2TextFrame(frameId: string, value: string): Uint8Array | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const textBytes = encodeUtf16LeWithBom(trimmed);
  const payloadLen = 1 + textBytes.length;
  const frame = new Uint8Array(10 + payloadLen);
  frame.set(asciiBytes(frameId), 0);
  writeU32BE(frame, 4, payloadLen);
  // Flags = 0x00, 0x00; encoding = 0x01 (UTF-16 with BOM)
  frame[10] = 0x01;
  frame.set(textBytes, 11);
  return frame;
}

function makeId3v2CommentFrame(comment: string): Uint8Array | null {
  const trimmed = comment.trim();
  if (!trimmed) return null;
  const textBytes = encodeUtf16LeWithBom(trimmed);
  // encoding(1) + lang('eng', 3) + empty short desc (BOM + UTF-16 null = 4) + textBytes
  const payloadLen = 1 + 3 + 4 + textBytes.length;
  const frame = new Uint8Array(10 + payloadLen);
  frame.set(asciiBytes('COMM'), 0);
  writeU32BE(frame, 4, payloadLen);
  frame[10] = 0x01; // UTF-16 with BOM
  frame.set(asciiBytes('eng'), 11);
  frame[14] = 0xff;
  frame[15] = 0xfe;
  frame[16] = 0x00;
  frame[17] = 0x00;
  frame.set(textBytes, 18);
  return frame;
}

/**
 * Prepends a clean ID3v2.3 metadata header to freshly encoded MP3 audio chunks,
 * carrying user-authored Title/Artist/Album/Year/Genre/Comment with zero AI source tags.
 */
export function prependMp3Id3Metadata(mp3Chunks: Uint8Array[], metadata: SongMetadata): Blob {
  const frames: Uint8Array[] = [];
  const pushText = (id: string, val: string) => {
    const f = makeId3v2TextFrame(id, val);
    if (f) frames.push(f);
  };

  const title = metadata.title.trim();
  const artist = metadata.artist.trim();
  const album = metadata.album.trim();
  const year = metadata.year.trim();
  const genre = metadata.genre.trim();
  const comment = metadata.comment.trim();

  pushText('TIT2', title);
  pushText('TPE1', artist);
  pushText('TPE2', artist);
  pushText('TALB', album);
  pushText('TYER', year);
  pushText('TCON', genre);
  pushText('TCOP', comment);
  const commFrame = makeId3v2CommentFrame(comment);
  if (commFrame) frames.push(commFrame);

  if (frames.length > 0) {
    pushText('TSSE', artist ? `${artist} Studio` : 'Photo Audio Spectrum Visualizer');
  }

  if (frames.length === 0) {
    return new Blob(mp3Chunks as BlobPart[], { type: 'audio/mpeg' });
  }

  const body = concatBytes(frames);
  const size = body.length;
  const header = new Uint8Array(10);
  header.set(asciiBytes('ID3'), 0);
  header[3] = 0x03; // ID3v2.3
  header[4] = 0x00;
  header[5] = 0x00;
  // Synchsafe 28-bit integer size
  header[6] = (size >> 21) & 0x7f;
  header[7] = (size >> 14) & 0x7f;
  header[8] = (size >> 7) & 0x7f;
  header[9] = size & 0x7f;

  return new Blob([header as BlobPart, body as BlobPart, ...(mp3Chunks as BlobPart[])], {
    type: 'audio/mpeg',
  });
}

