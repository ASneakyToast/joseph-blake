/**
 * Tile Cache
 *
 * LRU (Least Recently Used) cache for loaded tile images.
 * Manages memory by evicting old tiles when limit is reached.
 */

import type { TileCoord, LoadedTile } from './types';
import { tileKey } from './types';

export interface TileCacheOptions {
  /** Maximum number of tiles to keep in cache */
  maxTiles: number;
  /** Callback when a tile is evicted */
  onEvict?: (tile: LoadedTile) => void;
}

/**
 * LRU cache entry with access timestamp
 */
interface CacheEntry {
  tile: LoadedTile;
  lastAccess: number;
}

/**
 * LRU Tile Cache
 *
 * Stores loaded tile images and evicts least-recently-used tiles
 * when the cache exceeds capacity.
 */
export class TileCache {
  private cache: Map<string, CacheEntry> = new Map();
  private maxTiles: number;
  private onEvict?: (tile: LoadedTile) => void;

  constructor(options: TileCacheOptions) {
    this.maxTiles = options.maxTiles;
    this.onEvict = options.onEvict;
  }

  /**
   * Check if a tile is in the cache
   */
  has(coord: TileCoord): boolean {
    const key = tileKey(coord);
    const entry = this.cache.get(key);
    return entry?.tile.loaded ?? false;
  }

  /**
   * Check if a tile is currently loading
   */
  isLoading(coord: TileCoord): boolean {
    const key = tileKey(coord);
    const entry = this.cache.get(key);
    return entry?.tile.loading ?? false;
  }

  /**
   * Get a tile from the cache (updates access time)
   */
  get(coord: TileCoord): LoadedTile | null {
    const key = tileKey(coord);
    const entry = this.cache.get(key);

    if (!entry) return null;

    // Update access time
    entry.lastAccess = Date.now();
    return entry.tile;
  }

  /**
   * Add or update a tile in the cache
   */
  set(tile: LoadedTile): void {
    const key = tileKey(tile);

    // Check if we need to evict before adding
    if (!this.cache.has(key) && this.cache.size >= this.maxTiles) {
      this.evictLRU();
    }

    this.cache.set(key, {
      tile,
      lastAccess: Date.now(),
    });
  }

  /**
   * Mark a tile as loading (reserves spot in cache)
   */
  markLoading(coord: TileCoord): void {
    const key = tileKey(coord);

    if (this.cache.has(key)) return;

    // Check if we need to evict
    if (this.cache.size >= this.maxTiles) {
      this.evictLRU();
    }

    const placeholder: LoadedTile = {
      ...coord,
      image: new Image(),
      loaded: false,
      loading: true,
      error: false,
    };

    this.cache.set(key, {
      tile: placeholder,
      lastAccess: Date.now(),
    });
  }

  /**
   * Mark a tile as failed to load
   */
  markError(coord: TileCoord): void {
    const key = tileKey(coord);
    const entry = this.cache.get(key);

    if (entry) {
      entry.tile.loading = false;
      entry.tile.error = true;
    }
  }

  /**
   * Remove a tile from the cache
   */
  remove(coord: TileCoord): void {
    const key = tileKey(coord);
    const entry = this.cache.get(key);

    if (entry) {
      this.onEvict?.(entry.tile);
      this.cache.delete(key);
    }
  }

  /**
   * Clear all tiles from the cache
   */
  clear(): void {
    if (this.onEvict) {
      for (const entry of this.cache.values()) {
        this.onEvict(entry.tile);
      }
    }
    this.cache.clear();
  }

  /**
   * Clear tiles for a specific level
   */
  clearLevel(level: number): void {
    const toRemove: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      if (entry.tile.level === level) {
        toRemove.push(key);
        this.onEvict?.(entry.tile);
      }
    }

    for (const key of toRemove) {
      this.cache.delete(key);
    }
  }

  /**
   * Get all loaded tiles for a specific level
   */
  getLoadedTilesForLevel(level: number): LoadedTile[] {
    const tiles: LoadedTile[] = [];

    for (const entry of this.cache.values()) {
      if (entry.tile.level === level && entry.tile.loaded) {
        tiles.push(entry.tile);
      }
    }

    return tiles;
  }

  /**
   * Get all levels that have at least one loaded tile
   */
  getLoadedLevels(): Set<number> {
    const levels = new Set<number>();

    for (const entry of this.cache.values()) {
      if (entry.tile.loaded) {
        levels.add(entry.tile.level);
      }
    }

    return levels;
  }

  /**
   * Get current cache size
   */
  get size(): number {
    return this.cache.size;
  }

  /**
   * Get number of loaded (not loading) tiles
   */
  get loadedCount(): number {
    let count = 0;
    for (const entry of this.cache.values()) {
      if (entry.tile.loaded) count++;
    }
    return count;
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    total: number;
    loaded: number;
    loading: number;
    errors: number;
    maxTiles: number;
  } {
    let loaded = 0;
    let loading = 0;
    let errors = 0;

    for (const entry of this.cache.values()) {
      if (entry.tile.loaded) loaded++;
      if (entry.tile.loading) loading++;
      if (entry.tile.error) errors++;
    }

    return {
      total: this.cache.size,
      loaded,
      loading,
      errors,
      maxTiles: this.maxTiles,
    };
  }

  /**
   * Evict the least recently used tile
   */
  private evictLRU(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, entry] of this.cache.entries()) {
      // Don't evict tiles that are currently loading
      if (entry.tile.loading) continue;

      if (entry.lastAccess < oldestTime) {
        oldestTime = entry.lastAccess;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      const entry = this.cache.get(oldestKey);
      if (entry) {
        this.onEvict?.(entry.tile);
      }
      this.cache.delete(oldestKey);
    }
  }

  /**
   * Evict tiles that haven't been accessed recently
   * Useful for aggressive memory management
   */
  evictOlderThan(maxAge: number): number {
    const cutoff = Date.now() - maxAge;
    const toRemove: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      if (entry.lastAccess < cutoff && !entry.tile.loading) {
        toRemove.push(key);
        this.onEvict?.(entry.tile);
      }
    }

    for (const key of toRemove) {
      this.cache.delete(key);
    }

    return toRemove.length;
  }
}
