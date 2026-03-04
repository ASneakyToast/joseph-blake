/**
 * Tile Viewer Types
 *
 * Defines the data structures for tile-based image viewing
 * supporting deep zoom on high-resolution artwork (400+ megapixels)
 */

/**
 * Tile manifest from the CMS API
 * Describes the tile pyramid for a single artwork
 */
export interface TileManifest {
  artworkId: number;
  fullWidth: number;        // Original image width (e.g., 25088)
  fullHeight: number;       // Original image height (e.g., 17283)
  tileSize: number;         // Tile dimensions in pixels (e.g., 256 or 512)
  maxLevel: number;         // Highest zoom level (0 = 1x1px, maxLevel = full res)
  format: 'jpg' | 'webp';   // Tile image format
  quality: number;          // JPEG/WebP quality (e.g., 85)
  tileUrlTemplate: string;  // URL template: "/tiles/{id}/{level}/{x}_{y}.{format}"
}

/**
 * Coordinates for a single tile
 */
export interface TileCoord {
  level: number;  // Zoom level (0 = smallest, maxLevel = full resolution)
  x: number;      // Column index (0-based from left)
  y: number;      // Row index (0-based from top)
}

/**
 * A tile with its image data loaded
 */
export interface LoadedTile extends TileCoord {
  image: HTMLImageElement;
  loaded: boolean;
  loading: boolean;
  error: boolean;
}

/**
 * Rectangle in pixel coordinates
 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Viewport state for tile calculations
 */
export interface Viewport {
  // Center point in full-resolution image coordinates
  centerX: number;
  centerY: number;
  // Current zoom level (1 = fit to screen, 16 = 16x magnification)
  zoom: number;
  // Screen dimensions
  screenWidth: number;
  screenHeight: number;
}

/**
 * Tile loading priority
 */
export type TilePriority = 'high' | 'medium' | 'low';

/**
 * Tile load request for the queue
 */
export interface TileLoadRequest {
  coord: TileCoord;
  url: string;
  priority: TilePriority;
  timestamp: number;
}

/**
 * Configuration for the tile engine
 */
export interface TileEngineConfig {
  /** Maximum tiles to keep in memory cache */
  maxCachedTiles: number;
  /** Maximum concurrent tile downloads */
  maxConcurrentLoads: number;
  /** Preload tiles beyond visible viewport (in tile units) */
  preloadMargin: number;
  /** Enable debug rendering (tile borders, level indicators) */
  debug: boolean;
}

export const DEFAULT_TILE_ENGINE_CONFIG: TileEngineConfig = {
  maxCachedTiles: 200,        // ~50MB at 256px JPEG tiles
  maxConcurrentLoads: 6,      // Browser limit per domain
  preloadMargin: 1,           // Preload 1 tile beyond viewport
  debug: false,
};

/**
 * Calculate the maximum level for an image
 * Level 0 = 1x1 pixel, each level doubles dimensions
 */
export function calculateMaxLevel(width: number, height: number): number {
  return Math.ceil(Math.log2(Math.max(width, height)));
}

/**
 * Calculate dimensions at a given level
 */
export function getLevelDimensions(
  fullWidth: number,
  fullHeight: number,
  level: number,
  maxLevel: number
): { width: number; height: number } {
  const scale = Math.pow(2, level - maxLevel);
  return {
    width: Math.ceil(fullWidth * scale),
    height: Math.ceil(fullHeight * scale),
  };
}

/**
 * Calculate number of tiles at a given level
 */
export function getTileCount(
  fullWidth: number,
  fullHeight: number,
  tileSize: number,
  level: number,
  maxLevel: number
): { cols: number; rows: number } {
  const { width, height } = getLevelDimensions(fullWidth, fullHeight, level, maxLevel);
  return {
    cols: Math.ceil(width / tileSize),
    rows: Math.ceil(height / tileSize),
  };
}

/**
 * Generate a unique key for a tile coordinate
 */
export function tileKey(coord: TileCoord): string {
  return `${coord.level}/${coord.x}_${coord.y}`;
}
