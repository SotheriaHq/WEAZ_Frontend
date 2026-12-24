import qrEncoder from 'qrcode-generator';

type QrModules = {
  size: number;
  get(row: number, column: number): number;
  isReserved(row: number, column: number): boolean;
};

// Versions 1–6 have no version-information blocks and at most the one
// bottom-right alignment marker. The center guard rejects all later versions.
export function isProfileQrReservedCell(size: number, row: number, col: number) {
  const version = (size - 17) / 4;
  if (version < 1 || version > 6) return true;
  if ((row <= 8 && col <= 8) ||
      (row <= 8 && col >= size - 8) ||
      (row >= size - 8 && col <= 8) || row === 6 || col === 6) return true;
  return version >= 2 && Math.abs(row - (size - 7)) <= 2 && Math.abs(col - (size - 7)) <= 2;
}
export const PROFILE_QR_QUIET_MODULES = 4;
// ISO QR H Reed–Solomon block lengths for versions 1–6. The encoder is
// pinned and the test verifies these against its own ECC tables.
const H_BLOCKS: Record<number, { data: number[]; ec: number }> = {
  1: { data: [9], ec: 17 },
  2: { data: [16], ec: 28 },
  3: { data: [13, 13], ec: 22 },
  4: { data: [9, 9, 9, 9], ec: 16 },
  5: { data: [11, 11, 12, 12], ec: 22 },
  6: { data: [15, 15, 15, 15], ec: 28 },
};
const MAX_CENTER_VERSION = 6;

interface CenterLabel {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
  touchedCodewords: number;
  touchedPerBlock: number[];
}

export interface ProfileQrArtwork {
  modules: number;
  rendered: number[][];
  center: CenterLabel | null;
  correction: 'H' | 'M';
}

// QR payload placement zig-zags two columns at a time, skipping the reserved
// finder, alignment, timing, format and version modules. Count whole codewords
// in the exclusion even if some cells happen to be white; their block indexes
// are recovered from the interleave before applying the correction budget.
function getDataWordMap(matrix: QrModules) {
  const words = new Map<number, number>();
  let bit = 0;
  let row = matrix.size - 1;
  let direction = -1;
  for (let col = matrix.size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    while (true) {
      for (let lane = 0; lane < 2; lane += 1) {
        const column = col - lane;
        if (!matrix.isReserved(row, column)) {
          words.set(row * matrix.size + column, Math.floor(bit / 8));
          bit += 1;
        }
      }
      row += direction;
      if (row < 0 || row >= matrix.size) {
        row -= direction;
        direction = -direction;
        break;
      }
    }
  }
  return words;
}

function safeCenterLabel(matrix: QrModules, version: number, handle: string, size: number): CenterLabel | null {
  if (version > MAX_CENTER_VERSION || !/^@[A-Za-z0-9_.-]+$/.test(handle)) return null;
  const words = getDataWordMap(matrix);
  const blockSpec = H_BLOCKS[version];
  const wordBlocks: number[] = [];
  // Interleave data words, then ECC words, in exactly the QR stream order.
  for (let offset = 0; offset < Math.max(...blockSpec.data); offset += 1) {
    blockSpec.data.forEach((count, block) => { if (offset < count) wordBlocks.push(block); });
  }
  for (let offset = 0; offset < blockSpec.ec; offset += 1) {
    blockSpec.data.forEach((_length, block) => wordBlocks.push(block));
  }
  const height = 3;
  const top = (matrix.size - height) / 2;
  for (const width of [5, 7, 9, 11]) {
    if (width > matrix.size * 0.4) continue;
    const left = (matrix.size - width) / 2;
    const fontSize = Math.min(1.45, (width - 1) / (handle.length * 0.75));
    // Do not replace a working QR with an unreadably tiny username.
    if (fontSize * size / (matrix.size + PROFILE_QR_QUIET_MODULES * 2) < 8) continue;
    const touchedWords = new Set<number>();
    let safe = true;
    for (let row = top; row < top + height && safe; row += 1) {
      for (let col = left; col < left + width; col += 1) {
        const word = words.get(row * matrix.size + col);
        if (matrix.isReserved(row, col) || word === undefined || wordBlocks[word] === undefined) {
          safe = false;
          break;
        }
        touchedWords.add(word);
      }
    }
    // Each block can correct floor(ec/2) arbitrary symbol errors. Consume
    // at most half that capacity per block even if every touched cell is
    // inverted; leave the remaining budget for scanning/printing errors.
    const touchedPerBlock = blockSpec.data.map(() => 0);
    for (const word of touchedWords) touchedPerBlock[wordBlocks[word]] += 1;
    if (safe && touchedPerBlock.every(count => count <= Math.floor(blockSpec.ec / 4))) {
      return { text: handle, left, top, width, height, fontSize, touchedCodewords: touchedWords.size, touchedPerBlock };
    }
  }
  return null;
}

export function buildProfileQrArtwork(value: string, handle: string | null, size: number): ProfileQrArtwork {
  const correction = handle ? 'H' : 'M';
  const qr = qrEncoder(0, correction);
  // qrcode-generator Byte mode consumes byte-valued characters. Encode UTF-8
  // explicitly without changing its global converter or the canonical URL.
  const bytes = new TextEncoder().encode(value);
  qr.addData(Array.from(bytes, byte => String.fromCharCode(byte)).join(''), 'Byte');
  qr.make();
  const version = (qr.getModuleCount() - 17) / 4;
  const modules: QrModules = {
    size: qr.getModuleCount(),
    get: (row, col) => qr.isDark(row, col) ? 1 : 0,
    isReserved: (row, col) => isProfileQrReservedCell(qr.getModuleCount(), row, col),
  };
  const center = handle ? safeCenterLabel(modules, version, handle, size) : null;
  const excluded = (row: number, col: number) => center &&
    row >= center.top && row < center.top + center.height &&
    col >= center.left && col < center.left + center.width;

  const rendered = Array.from({ length: modules.size }, (_, row) =>
    Array.from({ length: modules.size }, (_empty, col) => modules.get(row, col) && !excluded(row, col) ? 1 : 0),
  );
  return { modules: modules.size, rendered, center, correction };
}

export function drawProfileQrArtwork(canvas: HTMLCanvasElement, artwork: ProfileQrArtwork, exportSize: number, fgColor = '#6d28d9') {
  const context = canvas.getContext('2d');
  if (!context) return;
  canvas.width = exportSize;
  canvas.height = exportSize;
  // Integer module boundaries at export resolution, with no anti-aliased
  // gaps and a four-module quiet zone built into the white canvas.
  const scale = exportSize / (artwork.modules + PROFILE_QR_QUIET_MODULES * 2);
  const edge = (cell: number) => Math.round((cell + PROFILE_QR_QUIET_MODULES) * scale);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, exportSize, exportSize);
  context.fillStyle = fgColor;
  artwork.rendered.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) context.fillRect(edge(x), edge(y), edge(x + 1) - edge(x), edge(y + 1) - edge(y));
  }));
  if (!artwork.center) return;
  const center = artwork.center;
  context.save();
  context.beginPath();
  context.rect(edge(center.left) + scale * .25, edge(center.top) + scale * .25,
    edge(center.left + center.width) - edge(center.left) - scale * .5,
    edge(center.top + center.height) - edge(center.top) - scale * .5);
  context.clip();
  context.font = `700 ${center.fontSize * scale}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(center.text, exportSize / 2, exportSize / 2, (center.width - 1) * scale);
  context.restore();
}
