/**
 * Tile Viewer Module
 *
 * Provides high-resolution tiled image viewing for artwork detail view.
 * Supports images up to 400+ megapixels with efficient tile-based loading.
 */

// Types
export type {
  TileManifest,
  TileCoord,
  LoadedTile,
  Viewport,
  TileEngineConfig,
  TilePriority,
} from './types';

export {
  DEFAULT_TILE_ENGINE_CONFIG,
  calculateMaxLevel,
  getLevelDimensions,
  getTileCount,
  tileKey,
} from './types';

// Math utilities
export {
  getOptimalLevel,
  getVisibleRegion,
  getTilesForRegion,
  getVisibleTiles,
  getTileDrawRect,
  getActualTileSize,
  getTileUrl,
  getFallbackTile,
} from './tile-math';

// Cache
export { TileCache } from './tile-cache';
export type { TileCacheOptions } from './tile-cache';

// Loader
export { TileLoader } from './tile-loader';
export type { TileLoaderOptions } from './tile-loader';

// Engine
export { TileEngine } from './tile-engine';
export type { TileEngineOptions } from './tile-engine';
