/**
 * Compact zero-dependency QR Code Matrix Generator (Byte mode, ECC Level L)
 * Supports standard ASCII/UTF-8 URLs and verification strings up to ~120 chars.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const factor = new Uint8Array([1, GF_EXP[i]]);
    const next = new Uint8Array(poly.length + 1);
    for (let j = 0; j < poly.length; j += 1) {
      for (let k = 0; k < factor.length; k += 1) {
        next[j + k] ^= gfMul(poly[j], factor[k]);
      }
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, eccCount: number): Uint8Array {
  const gen = rsGeneratorPoly(eccCount);
  const res = new Uint8Array(data.length + eccCount);
  res.set(data);
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// Version 1..6 ECC-L capacity table: [version, size, dataBytes, eccBytesPerBlock, numBlocks, alignmentCenters]
const VERSIONS: {
  ver: number;
  size: number;
  dataBytes: number;
  eccBytes: number;
  align: number[];
}[] = [
  { ver: 1, size: 21, dataBytes: 19, eccBytes: 7, align: [] },
  { ver: 2, size: 25, dataBytes: 34, eccBytes: 10, align: [6, 18] },
  { ver: 3, size: 29, dataBytes: 55, eccBytes: 15, align: [6, 22] },
  { ver: 4, size: 33, dataBytes: 80, eccBytes: 20, align: [6, 26] },
  { ver: 5, size: 37, dataBytes: 108, eccBytes: 26, align: [6, 30] },
  { ver: 6, size: 41, dataBytes: 136, eccBytes: 36, align: [6, 34] },
];

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec =
    VERSIONS.find((v) => bytes.length + 2 <= v.dataBytes) ||
    VERSIONS[VERSIONS.length - 1];
  const payload = bytes.slice(0, spec.dataBytes - 2);

  // Build bit stream: 0100 (Byte mode) + 8-bit length + bytes + 0000 terminator
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  payload.forEach((b) => pushBits(b, 8));
  pushBits(0, Math.min(4, spec.dataBytes * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataWords = new Uint8Array(spec.dataBytes);
  for (let i = 0; i < bits.length / 8; i += 1) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) {
      byte = (byte << 1) | bits[i * 8 + b];
    }
    dataWords[i] = byte;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataBytes; i += 1, p ^= 1) {
    dataWords[i] = padBytes[p];
  }

  let codewords: number[] = [];
  if (spec.ver < 6) {
    const ecc = rsComputeEcc(dataWords, spec.eccBytes);
    codewords = [...Array.from(dataWords), ...Array.from(ecc)];
  } else {
    // Version 6-L uses 2 blocks of 68 data bytes + 18 ecc bytes each
    const b1 = dataWords.slice(0, 68);
    const b2 = dataWords.slice(68, 136);
    const e1 = rsComputeEcc(b1, 18);
    const e2 = rsComputeEcc(b2, 18);
    for (let i = 0; i < 68; i += 1) {
      codewords.push(b1[i], b2[i]);
    }
    for (let i = 0; i < 18; i += 1) {
      codewords.push(e1[i], e2[i]);
    }
  }

  const N = spec.size;
  const grid: (boolean | null)[][] = Array.from({ length: N }, () =>
    Array(N).fill(null)
  );
  const isFunc: boolean[][] = Array.from({ length: N }, () =>
    Array(N).fill(false)
  );

  const setFunc = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < N && c >= 0 && c < N) {
      grid[r][c] = val;
      isFunc[r][c] = true;
    }
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= N || c < 0 || c >= N) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const val =
          inOuter &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, val);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);

  // Timing patterns
  for (let i = 8; i < N - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  if (spec.align.length >= 2) {
    for (const rCenter of spec.align) {
      for (const cCenter of spec.align) {
        if (
          (rCenter === 6 && cCenter === 6) ||
          (rCenter === 6 && cCenter === N - 7) ||
          (rCenter === N - 7 && cCenter === 6)
        ) {
          continue;
        }
        for (let dr = -2; dr <= 2; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            const val =
              Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(rCenter + dr, cCenter + dc, val);
          }
        }
      }
    }
  }

  // Reserve format info cells
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i += 1) {
    setFunc(8, N - 1 - i, false);
    setFunc(N - 1 - i, 8, false);
  }
  setFunc(N - 8, 8, true);

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const bitStream: number[] = [];
  codewords.forEach((cw) => {
    for (let b = 7; b >= 0; b -= 1) bitStream.push((cw >> b) & 1);
  });

  let bitIdx = 0;
  let upward = true;
  for (let col = N - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < N; i += 1) {
      const r = upward ? N - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (!isFunc[r][c]) {
          const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
          const masked = ((r + c) % 2 === 0 ? bit ^ 1 : bit) === 1;
          grid[r][c] = masked;
        }
      }
    }
    upward = !upward;
  }

  // Format info for ECC-L (01) + Mask 0 (000) -> 15-bit BCH: 0b111011111000100
  const fmt = 0b111011111000100;
  const fmtBit = (i: number) => ((fmt >> i) & 1) === 1;
  for (let i = 0; i <= 5; i += 1) setFunc(8, i, fmtBit(14 - i));
  setFunc(8, 7, fmtBit(8));
  setFunc(8, 8, fmtBit(7));
  setFunc(7, 8, fmtBit(6));
  for (let i = 0; i <= 5; i += 1) setFunc(5 - i, 8, fmtBit(5 - i));

  for (let i = 0; i < 8; i += 1) setFunc(8, N - 1 - i, fmtBit(i));
  for (let i = 0; i < 7; i += 1) setFunc(N - 1 - i, 8, fmtBit(14 - i));

  return grid.map((row) => row.map((cell) => Boolean(cell)));
}
