import type { ParsedSize } from './types';

/**
 * Parse artwork size string into normalized dimensions (cm)
 *
 * Handles formats like:
 * - "30 x 40 cm"
 * - "8.5 x 11 in"
 * - "24x36"
 * - "12 × 16 cm" (unicode multiply)
 * - "30cm x 40cm"
 */
export function parseArtworkSize(sizeString: string): ParsedSize | null {
  if (!sizeString || typeof sizeString !== 'string') {
    return null;
  }

  // Normalize unicode multiply sign and whitespace
  const normalized = sizeString.replace(/×/g, 'x').replace(/\s+/g, ' ').trim();

  // Match patterns: number x number (optional unit)
  // Captures: width, height, optional unit
  const match = normalized.match(
    /(\d+(?:[.,]\d+)?)\s*(?:cm|in|")?\s*x\s*(\d+(?:[.,]\d+)?)\s*(cm|in|"|inches|centimeters)?/i
  );

  if (!match) {
    return null;
  }

  // Parse dimensions (handle both . and , as decimal separator)
  let width = parseFloat(match[1].replace(',', '.'));
  let height = parseFloat(match[2].replace(',', '.'));
  const unit = match[3]?.toLowerCase();

  // Validate parsed values
  if (isNaN(width) || isNaN(height) || width <= 0 || height <= 0) {
    return null;
  }

  // Convert inches to cm if needed
  if (unit === 'in' || unit === '"' || unit === 'inches') {
    width *= 2.54;
    height *= 2.54;
  }

  return { width, height };
}

/**
 * Default size for artworks with unparseable dimensions
 */
export const DEFAULT_SIZE: ParsedSize = {
  width: 40,
  height: 50,
};

/**
 * Get size or fallback to default
 */
export function getSizeOrDefault(sizeString: string): ParsedSize {
  return parseArtworkSize(sizeString) ?? DEFAULT_SIZE;
}
