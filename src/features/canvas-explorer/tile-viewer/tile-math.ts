/**
 * Tile Math Utilities
 *
 * Handles conversions between viewport coordinates, image coordinates,
 * and tile coordinates for the tile-based image viewer.
 */

import type { TileCoord, TileManifest, Viewport, Rect } from './types';
import { getLevelDimensions, getTileCount } from './types';

/**
 * Determine the optimal tile level for current zoom
 *
 * We want the level where tile pixels roughly match screen pixels.
 * At zoom 1x, we want tiles that cover the whole image in a few tiles.
 * At zoom 16x, we want near-original resolution tiles.
 *
 * @param zoom Current zoom level (1 = base view, 16 = max zoom)
 * @param manifest Tile manifest with image dimensions
 * @param screenWidth Viewport width in pixels
 * @param screenHeight Viewport height in pixels
 * @returns Optimal tile level (clamped to valid range)
 */
export function getOptimalLevel(
  zoom: number,
  manifest: TileManifest,
  screenWidth: number,
  screenHeight: number
): number {
  // Calculate the "base" level - where the whole image fits on screen
  // This is the level we show at zoom 1x
  const imageAspect = manifest.fullWidth / manifest.fullHeight;
  const screenAspect = screenWidth / screenHeight;

  // How many pixels does the image take on screen at zoom 1x?
  let baseScreenWidth: number;
  let baseScreenHeight: number;
  if (imageAspect > screenAspect) {
    // Image is wider - constrained by screen width
    baseScreenWidth = screenWidth * 0.9; // 90% of screen (like max-width: 90vw)
    baseScreenHeight = baseScreenWidth / imageAspect;
  } else {
    // Image is taller - constrained by screen height
    baseScreenHeight = screenHeight * 0.9;
    baseScreenWidth = baseScreenHeight * imageAspect;
  }

  // At zoom 1x, how many screen pixels per full-image pixel?
  const baseScale = baseScreenWidth / manifest.fullWidth;

  // At current zoom, we need this many image pixels to fill a screen pixel
  // We want tiles where tilePixels * scale ≈ screenPixels
  const effectiveScale = baseScale * zoom;

  // Which level gives us tiles at roughly 1:1 screen mapping?
  // At level L, image is scaled by 2^(L - maxLevel)
  // We want: tileSize * 2^(L - maxLevel) * effectiveScale ≈ tileSize
  // Solving: 2^(L - maxLevel) ≈ 1 / effectiveScale
  // L - maxLevel ≈ -log2(effectiveScale)
  // L ≈ maxLevel - log2(effectiveScale)
  const idealLevel = manifest.maxLevel + Math.log2(effectiveScale);

  // Clamp to valid range and round to nearest integer
  // We want to round up slightly to avoid blurry tiles
  const level = Math.min(
    Math.max(Math.ceil(idealLevel), 0),
    manifest.maxLevel
  );

  return level;
}

/**
 * Calculate the visible region in full-resolution image coordinates
 *
 * @param viewport Current viewport state
 * @param manifest Tile manifest
 * @returns Rectangle in full-resolution image coordinates
 */
export function getVisibleRegion(
  viewport: Viewport,
  manifest: TileManifest
): Rect {
  // Calculate the "base" dimensions (at zoom 1x)
  const imageAspect = manifest.fullWidth / manifest.fullHeight;
  const screenAspect = viewport.screenWidth / viewport.screenHeight;

  let baseImageWidth: number;
  let baseImageHeight: number;
  if (imageAspect > screenAspect) {
    baseImageWidth = viewport.screenWidth * 0.9;
    baseImageHeight = baseImageWidth / imageAspect;
  } else {
    baseImageHeight = viewport.screenHeight * 0.9;
    baseImageWidth = baseImageHeight * imageAspect;
  }

  // At current zoom, visible area in full-res image coordinates
  const visibleWidth = (manifest.fullWidth * baseImageWidth) / (baseImageWidth * viewport.zoom);
  const visibleHeight = (manifest.fullHeight * baseImageHeight) / (baseImageHeight * viewport.zoom);

  // Simplifies to:
  const viewWidth = manifest.fullWidth / viewport.zoom;
  const viewHeight = manifest.fullHeight / viewport.zoom;

  return {
    x: viewport.centerX - viewWidth / 2,
    y: viewport.centerY - viewHeight / 2,
    width: viewWidth,
    height: viewHeight,
  };
}

/**
 * Get the tiles needed to cover a region at a given level
 *
 * @param region Region in full-resolution image coordinates
 * @param level Tile level
 * @param manifest Tile manifest
 * @param margin Extra tiles to load beyond visible region
 * @returns Array of tile coordinates
 */
export function getTilesForRegion(
  region: Rect,
  level: number,
  manifest: TileManifest,
  margin: number = 0
): TileCoord[] {
  const { width: levelWidth, height: levelHeight } = getLevelDimensions(
    manifest.fullWidth,
    manifest.fullHeight,
    level,
    manifest.maxLevel
  );
  const { cols, rows } = getTileCount(
    manifest.fullWidth,
    manifest.fullHeight,
    manifest.tileSize,
    level,
    manifest.maxLevel
  );

  // Scale the region to this level's coordinate space
  const scale = levelWidth / manifest.fullWidth;
  const scaledRegion = {
    x: region.x * scale,
    y: region.y * scale,
    width: region.width * scale,
    height: region.height * scale,
  };

  // Calculate tile index ranges
  const startCol = Math.max(0, Math.floor(scaledRegion.x / manifest.tileSize) - margin);
  const endCol = Math.min(cols - 1, Math.floor((scaledRegion.x + scaledRegion.width) / manifest.tileSize) + margin);
  const startRow = Math.max(0, Math.floor(scaledRegion.y / manifest.tileSize) - margin);
  const endRow = Math.min(rows - 1, Math.floor((scaledRegion.y + scaledRegion.height) / manifest.tileSize) + margin);

  const tiles: TileCoord[] = [];
  for (let y = startRow; y <= endRow; y++) {
    for (let x = startCol; x <= endCol; x++) {
      tiles.push({ level, x, y });
    }
  }

  return tiles;
}

/**
 * Get visible tiles for current viewport state
 *
 * @param viewport Current viewport
 * @param manifest Tile manifest
 * @param margin Extra tiles beyond viewport
 * @returns Object with optimal level and tile coordinates
 */
export function getVisibleTiles(
  viewport: Viewport,
  manifest: TileManifest,
  margin: number = 0
): { level: number; tiles: TileCoord[] } {
  const level = getOptimalLevel(
    viewport.zoom,
    manifest,
    viewport.screenWidth,
    viewport.screenHeight
  );

  const region = getVisibleRegion(viewport, manifest);
  const tiles = getTilesForRegion(region, level, manifest, margin);

  return { level, tiles };
}

/**
 * Calculate where a tile should be drawn on the canvas
 *
 * @param coord Tile coordinate
 * @param viewport Current viewport
 * @param manifest Tile manifest
 * @returns Position and dimensions for canvas drawing
 */
export function getTileDrawRect(
  coord: TileCoord,
  viewport: Viewport,
  manifest: TileManifest
): Rect {
  const { width: levelWidth, height: levelHeight } = getLevelDimensions(
    manifest.fullWidth,
    manifest.fullHeight,
    coord.level,
    manifest.maxLevel
  );

  // Scale factor from this level to full resolution
  const levelScale = manifest.fullWidth / levelWidth;

  // Tile position in full-resolution coordinates
  const tileFullX = coord.x * manifest.tileSize * levelScale;
  const tileFullY = coord.y * manifest.tileSize * levelScale;
  const tileFullWidth = manifest.tileSize * levelScale;
  const tileFullHeight = manifest.tileSize * levelScale;

  // Handle edge tiles that may be smaller
  const { cols, rows } = getTileCount(
    manifest.fullWidth,
    manifest.fullHeight,
    manifest.tileSize,
    coord.level,
    manifest.maxLevel
  );

  // Actual tile dimensions at this level (edge tiles may be smaller)
  const actualTileWidth = coord.x === cols - 1
    ? levelWidth - coord.x * manifest.tileSize
    : manifest.tileSize;
  const actualTileHeight = coord.y === rows - 1
    ? levelHeight - coord.y * manifest.tileSize
    : manifest.tileSize;

  // Scale actual tile dimensions to full resolution
  const actualFullWidth = actualTileWidth * levelScale;
  const actualFullHeight = actualTileHeight * levelScale;

  // Calculate screen position
  // At zoom 1x, the image fits in 90% of the screen
  const imageAspect = manifest.fullWidth / manifest.fullHeight;
  const screenAspect = viewport.screenWidth / viewport.screenHeight;

  let baseScreenWidth: number;
  let baseScreenHeight: number;
  if (imageAspect > screenAspect) {
    baseScreenWidth = viewport.screenWidth * 0.9;
    baseScreenHeight = baseScreenWidth / imageAspect;
  } else {
    baseScreenHeight = viewport.screenHeight * 0.9;
    baseScreenWidth = baseScreenHeight * imageAspect;
  }

  // Pixels per full-resolution image pixel
  const pixelsPerUnit = (baseScreenWidth / manifest.fullWidth) * viewport.zoom;

  // Screen center
  const screenCenterX = viewport.screenWidth / 2;
  const screenCenterY = viewport.screenHeight / 2;

  // Tile position relative to image center
  const tileCenterX = tileFullX + actualFullWidth / 2;
  const tileCenterY = tileFullY + actualFullHeight / 2;
  const imageCenterX = manifest.fullWidth / 2;
  const imageCenterY = manifest.fullHeight / 2;

  // Offset from viewport center
  const offsetX = (tileCenterX - viewport.centerX) * pixelsPerUnit;
  const offsetY = (tileCenterY - viewport.centerY) * pixelsPerUnit;

  // Final screen position
  const screenX = screenCenterX + offsetX - (actualFullWidth * pixelsPerUnit) / 2;
  const screenY = screenCenterY + offsetY - (actualFullHeight * pixelsPerUnit) / 2;
  const screenWidth = actualFullWidth * pixelsPerUnit;
  const screenHeight = actualFullHeight * pixelsPerUnit;

  return {
    x: screenX,
    y: screenY,
    width: screenWidth,
    height: screenHeight,
  };
}

/**
 * Get the actual pixel dimensions of a tile (edge tiles may be smaller)
 */
export function getActualTileSize(
  coord: TileCoord,
  manifest: TileManifest
): { width: number; height: number } {
  const { width: levelWidth, height: levelHeight } = getLevelDimensions(
    manifest.fullWidth,
    manifest.fullHeight,
    coord.level,
    manifest.maxLevel
  );
  const { cols, rows } = getTileCount(
    manifest.fullWidth,
    manifest.fullHeight,
    manifest.tileSize,
    coord.level,
    manifest.maxLevel
  );

  const width = coord.x === cols - 1
    ? levelWidth - coord.x * manifest.tileSize
    : manifest.tileSize;
  const height = coord.y === rows - 1
    ? levelHeight - coord.y * manifest.tileSize
    : manifest.tileSize;

  return { width: Math.max(1, width), height: Math.max(1, height) };
}

/**
 * Generate the URL for a specific tile
 */
export function getTileUrl(coord: TileCoord, manifest: TileManifest): string {
  return manifest.tileUrlTemplate
    .replace('{id}', String(manifest.artworkId))
    .replace('{level}', String(coord.level))
    .replace('{x}', String(coord.x))
    .replace('{y}', String(coord.y))
    .replace('{format}', manifest.format);
}

/**
 * Find a fallback tile from a lower level that covers the same region
 */
export function getFallbackTile(
  coord: TileCoord,
  loadedLevels: Set<number>,
  manifest: TileManifest
): TileCoord | null {
  // Look for lower levels that we have tiles for
  for (let level = coord.level - 1; level >= 0; level--) {
    if (!loadedLevels.has(level)) continue;

    // Calculate which tile at this level covers our target tile's region
    const scale = Math.pow(2, coord.level - level);
    const fallbackX = Math.floor(coord.x / scale);
    const fallbackY = Math.floor(coord.y / scale);

    return { level, x: fallbackX, y: fallbackY };
  }

  return null;
}
