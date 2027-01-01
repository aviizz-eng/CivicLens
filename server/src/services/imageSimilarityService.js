import sharp from 'sharp';

/**
 * Computes a 64-bit Difference Hash (dHash) from a 9x8 grayscale pixel buffer.
 * Comparing adjacent horizontal pixels captures structural gradients and makes
 * the fingerprint resilient to minor compression, resizing, or brightness shifts.
 */
export function computeDHashFromPixels(pixels) {
  if (!pixels || pixels.length < 72) {
    return null;
  }

  let bitString = '';
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const left = pixels[row * 9 + col];
      const right = pixels[row * 9 + col + 1];
      bitString += left > right ? '1' : '0';
    }
  }

  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += Number.parseInt(bitString.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

/**
 * Generates a 16-character hex dHash from an uploaded image buffer.
 */
export async function computeImageDHash(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return null;
  }

  try {
    const pixels = await sharp(buffer)
      .rotate()
      .grayscale()
      .resize(9, 8, { fit: 'fill' })
      .raw()
      .toBuffer();

    return computeDHashFromPixels(pixels);
  } catch {
    return null;
  }
}

/**
 * Computes normalized Hamming similarity (0.0 to 1.0) between two 64-bit hex dHashes.
 */
export function computeDHashSimilarity(hashA, hashB) {
  if (
    typeof hashA !== 'string' ||
    typeof hashB !== 'string' ||
    hashA.length !== 16 ||
    hashB.length !== 16
  ) {
    return null;
  }

  let matchingBits = 0;
  for (let i = 0; i < 16; i += 1) {
    const nibbleA = Number.parseInt(hashA[i], 16);
    const nibbleB = Number.parseInt(hashB[i], 16);
    if (Number.isNaN(nibbleA) || Number.isNaN(nibbleB)) {
      return null;
    }

    const xor = nibbleA ^ nibbleB;
    let diffBits = 0;
    for (let b = 0; b < 4; b += 1) {
      if ((xor >> b) & 1) diffBits += 1;
    }
    matchingBits += 4 - diffBits;
  }

  return Number((matchingBits / 64).toFixed(3));
}
