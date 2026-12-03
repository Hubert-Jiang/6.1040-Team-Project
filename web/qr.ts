// Self-contained ISO/IEC 18004 Byte-mode QR code generator (versions 1-10, ECC level M).

interface VersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  ecPerBlock: number;
  blocks: Array<{ count: number; dataCodewords: number }>;
  alignments: number[];
}

const VERSIONS: VersionSpec[] = [
  { version: 1, size: 21, totalCodewords: 26, ecPerBlock: 10, blocks: [{ count: 1, dataCodewords: 16 }], alignments: [] },
  { version: 2, size: 25, totalCodewords: 44, ecPerBlock: 16, blocks: [{ count: 1, dataCodewords: 28 }], alignments: [6, 18] },
  { version: 3, size: 29, totalCodewords: 70, ecPerBlock: 26, blocks: [{ count: 1, dataCodewords: 44 }], alignments: [6, 22] },
  { version: 4, size: 33, totalCodewords: 100, ecPerBlock: 18, blocks: [{ count: 2, dataCodewords: 32 }], alignments: [6, 26] },
  { version: 5, size: 37, totalCodewords: 134, ecPerBlock: 24, blocks: [{ count: 2, dataCodewords: 43 }], alignments: [6, 30] },
  { version: 6, size: 41, totalCodewords: 172, ecPerBlock: 16, blocks: [{ count: 4, dataCodewords: 27 }], alignments: [6, 34] },
  { version: 7, size: 45, totalCodewords: 196, ecPerBlock: 18, blocks: [{ count: 4, dataCodewords: 31 }], alignments: [6, 22, 38] },
  {
    version: 8,
    size: 49,
    totalCodewords: 242,
    ecPerBlock: 22,
    blocks: [
      { count: 2, dataCodewords: 38 },
      { count: 2, dataCodewords: 39 },
    ],
    alignments: [6, 24, 42],
  },
  {
    version: 9,
    size: 53,
    totalCodewords: 292,
    ecPerBlock: 22,
    blocks: [
      { count: 3, dataCodewords: 36 },
      { count: 2, dataCodewords: 37 },
    ],
    alignments: [6, 26, 46],
  },
  {
    version: 10,
    size: 57,
    totalCodewords: 346,
    ecPerBlock: 26,
    blocks: [
      { count: 4, dataCodewords: 43 },
      { count: 1, dataCodewords: 44 },
    ],
    alignments: [6, 28, 50],
  },
];

// GF(256) tables with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1).
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let val = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = val;
    GF_EXP[i + 255] = val;
    GF_LOG[val] = i;
    val <<= 1;
    if (val & 0x100) {
      val ^= 0x11d;
    }
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j]! ^= poly[j]!;
      next[j + 1]! ^= gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const work = new Uint8Array(data.length + ecCount);
  work.set(data, 0);
  for (let i = 0; i < data.length; i += 1) {
    const coef = work[i]!;
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j += 1) {
      work[i + j]! ^= gfMul(gen[j]!, coef);
    }
  }
  return work.slice(data.length);
}

function totalDataCodewords(spec: VersionSpec): number {
  return spec.blocks.reduce((sum, b) => sum + b.count * b.dataCodewords, 0);
}

function selectVersion(byteLength: number): VersionSpec {
  for (const spec of VERSIONS) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const headerBits = 4 + countBits;
    const dataBitsCapacity = totalDataCodewords(spec) * 8;
    if (headerBits + byteLength * 8 <= dataBitsCapacity) {
      return spec;
    }
  }
  throw new Error(`QR payload too long (${byteLength} bytes; max 213 bytes)`);
}

function buildDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const capacityCodewords = totalDataCodewords(spec);
  const capacityBits = capacityCodewords * 8;
  const bits: number[] = [];
  const pushBits = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) {
      bits.push((value >> i) & 1);
    }
  };

  // Byte mode indicator (0100) + character count.
  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  // Terminator (up to 4 zero bits) and byte alignment padding.
  const terminatorLen = Math.min(4, capacityBits - bits.length);
  pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const out = new Uint8Array(capacityCodewords);
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) {
      byte = (byte << 1) | bits[i + j]!;
    }
    out[i >> 3] = byte;
  }

  // Pad remaining capacity with alternating 0xEC, 0x11.
  let idx = bits.length >> 3;
  let padToggle = true;
  while (idx < capacityCodewords) {
    out[idx] = padToggle ? 0xec : 0x11;
    padToggle = !padToggle;
    idx += 1;
  }
  return out;
}

function interleaveCodewords(data: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const group of spec.blocks) {
    for (let i = 0; i < group.count; i += 1) {
      const slice = data.slice(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  const result = new Uint8Array(spec.totalCodewords);
  let pos = 0;
  for (let col = 0; col < maxDataLen; col += 1) {
    for (const block of dataBlocks) {
      if (col < block.length) {
        result[pos++] = block[col]!;
      }
    }
  }
  for (let col = 0; col < spec.ecPerBlock; col += 1) {
    for (const block of ecBlocks) {
      result[pos++] = block[col]!;
    }
  }
  return result;
}

function createMatrix(size: number): boolean[][] {
  return Array.from({ length: size }, () => Array<boolean>(size).fill(false));
}

function placeFinder(matrix: boolean[][], isFunc: boolean[][], top: number, left: number) {
  const size = matrix.length;
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = top + dr;
      const c = left + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      matrix[r]![c] = inOuter && (onBorder || inInner);
      isFunc[r]![c] = true;
    }
  }
}

function placeAlignment(matrix: boolean[][], isFunc: boolean[][], centerR: number, centerC: number) {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const r = centerR + dr;
      const c = centerC + dc;
      const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
      matrix[r]![c] = dark;
      isFunc[r]![c] = true;
    }
  }
}

function placeFunctionPatterns(spec: VersionSpec): { matrix: boolean[][]; isFunc: boolean[][] } {
  const size = spec.size;
  const matrix = createMatrix(size);
  const isFunc = createMatrix(size);

  // Finder patterns + separators.
  placeFinder(matrix, isFunc, 0, 0);
  placeFinder(matrix, isFunc, 0, size - 7);
  placeFinder(matrix, isFunc, size - 7, 0);

  // Alignment patterns.
  for (const r of spec.alignments) {
    for (const c of spec.alignments) {
      const overlapsTopLeft = r <= 8 && c <= 8;
      const overlapsTopRight = r <= 8 && c >= size - 9;
      const overlapsBottomLeft = r >= size - 9 && c <= 8;
      if (overlapsTopLeft || overlapsTopRight || overlapsBottomLeft) continue;
      placeAlignment(matrix, isFunc, r, c);
    }
  }

  // Timing patterns.
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    if (!isFunc[6]![i]) {
      matrix[6]![i] = dark;
      isFunc[6]![i] = true;
    }
    if (!isFunc[i]![6]) {
      matrix[i]![6] = dark;
      isFunc[i]![6] = true;
    }
  }

  // Dark module and format info placeholders.
  matrix[size - 8]![8] = true;
  isFunc[size - 8]![8] = true;
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      isFunc[8]![i] = true;
      isFunc[i]![8] = true;
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    isFunc[8]![i] = true;
  }
  for (let i = size - 7; i < size; i += 1) {
    isFunc[i]![8] = true;
  }

  // Version info (versions >= 7).
  if (spec.version >= 7) {
    let rem = spec.version;
    for (let i = 0; i < 12; i += 1) {
      rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    }
    const bits = (spec.version << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const bit = ((bits >> i) & 1) === 1;
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      matrix[r]![c] = bit;
      isFunc[r]![c] = true;
      matrix[c]![r] = bit;
      isFunc[c]![r] = true;
    }
  }

  return { matrix, isFunc };
}

function placeCodewords(matrix: boolean[][], isFunc: boolean[][], codewords: Uint8Array) {
  const size = matrix.length;
  const totalBits = codewords.length * 8;
  let bitIdx = 0;
  let up = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < size; i += 1) {
      const r = up ? size - 1 - i : i;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = col - dx;
        if (isFunc[r]![c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          bit = ((codewords[bitIdx >> 3]! >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        matrix[r]![c] = bit;
      }
    }
    up = !up;
  }
}

function shouldFlip(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function writeFormatInfo(matrix: boolean[][], mask: number) {
  const size = matrix.length;
  // ECC level M = 0b00, so 5-bit data equals mask (0..7).
  const data = mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  }
  const format = ((data << 10) | rem) ^ 0x5412;
  const bitAt = (i: number) => ((format >> i) & 1) === 1;

  for (let i = 0; i <= 5; i += 1) {
    matrix[8]![i] = bitAt(14 - i);
  }
  matrix[8]![7] = bitAt(8);
  matrix[8]![8] = bitAt(7);
  matrix[7]![8] = bitAt(6);
  for (let i = 0; i <= 5; i += 1) {
    matrix[5 - i]![8] = bitAt(5 - i);
  }

  for (let i = 0; i <= 6; i += 1) {
    matrix[size - 1 - i]![8] = bitAt(14 - i);
  }
  for (let i = 0; i <= 7; i += 1) {
    matrix[8]![size - 8 + i] = bitAt(7 - i);
  }
}

function applyMask(base: boolean[][], isFunc: boolean[][], mask: number): boolean[][] {
  const size = base.length;
  const out = base.map((row, r) => row.map((val, c) => (isFunc[r]![c] ? val : val !== shouldFlip(mask, r, c))));
  writeFormatInfo(out, mask);
  void size;
  return out;
}

function scoreLine(line: boolean[]): number {
  let score = 0;
  let runColor = line[0]!;
  let runLen = 1;
  for (let i = 1; i < line.length; i += 1) {
    if (line[i] === runColor) {
      runLen += 1;
    } else {
      if (runLen >= 5) score += 3 + (runLen - 5);
      runColor = line[i]!;
      runLen = 1;
    }
  }
  if (runLen >= 5) score += 3 + (runLen - 5);

  // Finder-like 1:1:3:1:1 pattern with 4 light modules on either side (11 modules).
  const patA = [true, false, true, true, true, false, true, false, false, false, false];
  const patB = [false, false, false, false, true, false, true, true, true, false, true];
  for (let i = 0; i <= line.length - 11; i += 1) {
    let matchA = true;
    let matchB = true;
    for (let k = 0; k < 11; k += 1) {
      if (line[i + k] !== patA[k]) matchA = false;
      if (line[i + k] !== patB[k]) matchB = false;
      if (!matchA && !matchB) break;
    }
    if (matchA) score += 40;
    if (matchB) score += 40;
  }
  return score;
}

function penaltyScore(matrix: boolean[][]): number {
  const size = matrix.length;
  let score = 0;
  let darkCount = 0;

  for (let r = 0; r < size; r += 1) {
    score += scoreLine(matrix[r]!);
    const col: boolean[] = [];
    for (let c = 0; c < size; c += 1) {
      if (matrix[r]![c]) darkCount += 1;
      col.push(matrix[c]![r]!);
    }
    score += scoreLine(col);
  }

  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const color = matrix[r]![c]!;
      if (matrix[r]![c + 1] === color && matrix[r + 1]![c] === color && matrix[r + 1]![c + 1] === color) {
        score += 3;
      }
    }
  }

  const darkPercent = (darkCount * 100) / (size * size);
  const prevMultiple = Math.floor(darkPercent / 5) * 5;
  const nextMultiple = prevMultiple + 5;
  score += Math.min(Math.abs(prevMultiple - 50), Math.abs(nextMultiple - 50)) * 2;
  return score;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersion(bytes.length);
  const dataCodewords = buildDataCodewords(bytes, spec);
  const allCodewords = interleaveCodewords(dataCodewords, spec);
  const { matrix: base, isFunc } = placeFunctionPatterns(spec);
  placeCodewords(base, isFunc, allCodewords);

  let bestMatrix = applyMask(base, isFunc, 0);
  let bestScore = penaltyScore(bestMatrix);
  for (let mask = 1; mask < 8; mask += 1) {
    const candidate = applyMask(base, isFunc, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMatrix = candidate;
    }
  }
  return bestMatrix;
}

export function qrMatrixToPath(matrix: boolean[][], quietZone = 4): string {
  const size = matrix.length;
  const segments: string[] = [];
  for (let r = 0; r < size; r += 1) {
    const row = matrix[r]!;
    let c = 0;
    while (c < size) {
      if (!row[c]) {
        c += 1;
        continue;
      }
      const start = c;
      while (c < size && row[c]) {
        c += 1;
      }
      const len = c - start;
      segments.push(`M${start + quietZone},${r + quietZone}h${len}v1h-${len}z`);
    }
  }
  return segments.join("");
}

export function renderQrSvgData(text: string): { size: number; path: string } {
  const matrix = encodeQrMatrix(text);
  return {
    size: matrix.length,
    path: qrMatrixToPath(matrix, 4),
  };
}
