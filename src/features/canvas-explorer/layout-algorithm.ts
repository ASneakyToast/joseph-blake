import type { Artwork } from '../artworks';
import type {
  PositionedArtwork,
  BoundingBox,
  CanvasConfig,
  ParsedSize,
} from './types';
import { DEFAULT_CONFIG } from './types';

/**
 * Convert physical dimensions (inches) to canvas pixels
 */
function dimensionsToPixels(
  widthInches: number,
  heightInches: number,
  pixelsPerInch: number
): { width: number; height: number } {
  return {
    width: widthInches * pixelsPerInch,
    height: heightInches * pixelsPerInch,
  };
}

/**
 * Check if two bounding boxes overlap
 */
function boxesOverlap(a: BoundingBox, b: BoundingBox, padding: number): boolean {
  return !(
    a.x + a.width + padding < b.x ||
    b.x + b.width + padding < a.x ||
    a.y + a.height + padding < b.y ||
    b.y + b.height + padding < a.y
  );
}

/**
 * Get bounding box for a positioned artwork
 */
function getArtworkBounds(artwork: PositionedArtwork): BoundingBox {
  return {
    x: artwork.position.x,
    y: artwork.position.y,
    width: artwork.canvasWidth,
    height: artwork.canvasHeight,
  };
}

/**
 * Archimedean spiral position generator
 * Returns points along a spiral from center outward
 */
function* spiralPositions(
  centerX: number,
  centerY: number,
  spacing: number = 20,
  angleStep: number = 0.3
): Generator<{ x: number; y: number }> {
  let angle = 0;
  let radius = 0;

  while (true) {
    const x = centerX + radius * Math.cos(angle);
    const y = centerY + radius * Math.sin(angle);
    yield { x, y };

    angle += angleStep;
    radius += spacing * (angleStep / (2 * Math.PI));
  }
}

/**
 * Position artworks on canvas using spiral layout with collision detection
 */
export function computeCanvasLayout(
  artworks: Artwork[],
  config: CanvasConfig = DEFAULT_CONFIG
): PositionedArtwork[] {
  if (artworks.length === 0) {
    return [];
  }

  // Use physical dimensions from CMS (inches) and convert to pixels
  const artworksWithSizes = artworks.map((artwork) => {
    const { widthInches, heightInches } = artwork.Dimensions;
    const { width, height } = dimensionsToPixels(widthInches, heightInches, config.pixelsPerInch);
    const area = width * height;

    // Convert to cm for physicalSize (for backwards compatibility)
    const physicalSize: ParsedSize = {
      width: widthInches * 2.54,
      height: heightInches * 2.54,
    };

    return { artwork, physicalSize, width, height, area };
  });

  artworksWithSizes.sort((a, b) => b.area - a.area);

  const positioned: PositionedArtwork[] = [];
  const centerX = 0;
  const centerY = 0;

  for (const { artwork, physicalSize, width, height } of artworksWithSizes) {
    // Find a position along the spiral that doesn't overlap
    const spiral = spiralPositions(centerX, centerY, Math.max(width, height) * 0.3);
    let attempts = 0;
    const maxAttempts = 1000;

    let position = { x: 0, y: 0 };
    let foundPosition = false;

    while (!foundPosition && attempts < maxAttempts) {
      const candidate = spiral.next().value;
      // Center the artwork on the spiral point
      const candidateBox: BoundingBox = {
        x: candidate.x - width / 2,
        y: candidate.y - height / 2,
        width,
        height,
      };

      // Check for overlap with already placed artworks
      const overlaps = positioned.some((placed) =>
        boxesOverlap(candidateBox, getArtworkBounds(placed), config.padding)
      );

      if (!overlaps) {
        position = { x: candidateBox.x, y: candidateBox.y };
        foundPosition = true;
      }

      attempts++;
    }

    positioned.push({
      ...artwork,
      position,
      canvasWidth: width,
      canvasHeight: height,
      physicalSize,
    });
  }

  return positioned;
}

/**
 * Calculate the bounding box that contains all artworks
 */
export function getCanvasBounds(artworks: PositionedArtwork[]): BoundingBox {
  if (artworks.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const artwork of artworks) {
    minX = Math.min(minX, artwork.position.x);
    minY = Math.min(minY, artwork.position.y);
    maxX = Math.max(maxX, artwork.position.x + artwork.canvasWidth);
    maxY = Math.max(maxY, artwork.position.y + artwork.canvasHeight);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Get the center point of all artworks
 */
export function getCanvasCenter(artworks: PositionedArtwork[]): { x: number; y: number } {
  const bounds = getCanvasBounds(artworks);
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };
}
