import { normalizeVirtualPaths, posixBasename, shouldScanText, shouldSkipPath } from '../src/core.mjs';

const EOCD_SIG = 0x06054b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;

const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

async function inflateRaw(compressedBytes) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('Your browser does not support DecompressionStream. Please use Select Export Folder instead.');
  }
  const stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

function findEocdOffset(bytes, view) {
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen === bytes.length) {
        return i;
      }
    }
  }
  return -1;
}

export async function readZipArchive(input) {
  const bytes =
    input instanceof Uint8Array
      ? input
      : input instanceof ArrayBuffer
        ? new Uint8Array(input)
        : null;

  if (!bytes || bytes.length < 22) {
    throw new Error('Invalid or empty .zip file. Please drop a valid Anything / Create.xyz export ZIP or use Select Export Folder.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = findEocdOffset(bytes, view);
  if (eocdOffset === -1) {
    throw new Error('Could not find ZIP directory header. Make sure this is an uncorrupted .zip archive, or use Select Export Folder.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new Error('ZIP64 archives are not supported directly in-browser. Unzip locally and click Select Export Folder instead.');
  }

  let cursor = cdOffset;
  const cdEnd = Math.min(bytes.length, cdOffset + cdSize);
  const rawEntries = [];

  while (cursor + 46 <= cdEnd) {
    if (view.getUint32(cursor, true) !== CEN_SIG) {
      break;
    }

    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const fileName = utf8Decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    if (!fileName || fileName.endsWith('/') || shouldSkipPath(fileName)) {
      continue;
    }

    const needsText = shouldScanText(fileName) || posixBasename(fileName) === 'app.json';
    if (!needsText) {
      rawEntries.push({ relPath: fileName, content: null });
      continue;
    }

    if ((flags & 0x0001) !== 0) {
      throw new Error(`Encrypted ZIP entries are not supported (${fileName}). Unzip locally and use Select Export Folder.`);
    }

    if (localHeaderOffset + 30 > bytes.length || view.getUint32(localHeaderOffset, true) !== LOC_SIG) {
      continue;
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) {
      continue;
    }

    const payload = bytes.subarray(dataStart, dataEnd);
    let plainBytes;
    if (method === 0) {
      plainBytes = payload;
    } else if (method === 8) {
      plainBytes = await inflateRaw(payload);
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) for ${fileName}. Unzip locally and use Select Export Folder.`);
    }

    rawEntries.push({
      relPath: fileName,
      content: utf8Decoder.decode(plainBytes),
    });
  }

  const normalized = normalizeVirtualPaths(rawEntries);
  if (normalized.length === 0) {
    throw new Error('No readable project files found inside this ZIP archive.');
  }
  return normalized;
}
