import crypto from 'crypto';

/**
 * Generates a deterministic 14-digit Bhu-Aadhaar (ULPIN) from parcel centroid
 * coordinates and state/jurisdiction metadata.
 * Format: 2-digit state code + 6-digit scaled lat + 6-digit scaled lng = 14 digits.
 */
export function mintUlpinFromCentroid(
  latitude?: number | null,
  longitude?: number | null,
  state?: string | null,
  fallbackSeed?: string
): string {
  const normalizedState = (state || '').trim().toLowerCase();
  let stateCode = '27'; // Maharashtra LGD default
  if (normalizedState.includes('karnataka')) stateCode = '29';
  else if (normalizedState.includes('gujarat')) stateCode = '24';
  else if (normalizedState.includes('uttar pradesh')) stateCode = '09';
  else if (normalizedState.includes('madhya pradesh')) stateCode = '23';
  else if (normalizedState.includes('telangana')) stateCode = '36';
  else if (normalizedState.includes('rajasthan')) stateCode = '08';

  if (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude)
  ) {
    // Map lat (-90..90) and lng (-180..180) deterministically into 6-digit blocks
    const latDigits = String(
      Math.floor(Math.abs(latitude) * 10000) % 1000000
    ).padStart(6, '0');
    const lngDigits = String(
      Math.floor(Math.abs(longitude) * 10000) % 1000000
    ).padStart(6, '0');
    return `${stateCode}${latDigits}${lngDigits}`;
  }

  const digest = crypto
    .createHash('sha256')
    .update(fallbackSeed || String(Date.now()))
    .digest('hex');
  const numeric12 = String(BigInt(`0x${digest.slice(0, 14)}`) % 1000000000000n)
    .padStart(12, '0');
  return `${stateCode}${numeric12}`;
}
