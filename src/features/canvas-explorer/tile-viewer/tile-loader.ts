/**
 * Tile Loader
 *
 * Async queue for loading tile images with priority support.
 * Manages concurrent requests and handles load/error callbacks.
 */

import type { TileCoord, TileManifest, LoadedTile, TilePriority } from './types';
import { tileKey } from './types';
import { getTileUrl } from './tile-math';
import type { TileCache } from './tile-cache';

export interface TileLoaderOptions {
  /** Maximum concurrent tile downloads */
  maxConcurrent: number;
  /** Tile cache to store loaded tiles */
  cache: TileCache;
  /** Callback when a tile finishes loading */
  onTileLoad?: (tile: LoadedTile) => void;
  /** Callback when a tile fails to load */
  onTileError?: (coord: TileCoord, error: Error) => void;
}

interface QueuedRequest {
  coord: TileCoord;
  url: string;
  priority: TilePriority;
  timestamp: number;
}

/**
 * Priority values for sorting (higher = more important)
 */
const PRIORITY_VALUES: Record<TilePriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Tile Loader with Priority Queue
 *
 * Loads tiles asynchronously with priority-based scheduling.
 * High priority tiles (visible on screen) load before
 * lower priority tiles (preloading).
 */
export class TileLoader {
  private queue: QueuedRequest[] = [];
  private activeLoads = 0;
  private maxConcurrent: number;
  private cache: TileCache;
  private manifest: TileManifest | null = null;
  private onTileLoad?: (tile: LoadedTile) => void;
  private onTileError?: (coord: TileCoord, error: Error) => void;
  private abortControllers: Map<string, AbortController> = new Map();

  constructor(options: TileLoaderOptions) {
    this.maxConcurrent = options.maxConcurrent;
    this.cache = options.cache;
    this.onTileLoad = options.onTileLoad;
    this.onTileError = options.onTileError;
  }

  /**
   * Set the tile manifest (call when opening a new artwork)
   */
  setManifest(manifest: TileManifest): void {
    this.manifest = manifest;
    this.clearQueue();
  }

  /**
   * Queue a tile for loading
   */
  queueTile(coord: TileCoord, priority: TilePriority = 'medium'): void {
    if (!this.manifest) return;

    const key = tileKey(coord);

    // Skip if already loaded or loading
    if (this.cache.has(coord) || this.cache.isLoading(coord)) {
      return;
    }

    // Skip if already in queue
    if (this.queue.some((req) => tileKey(req.coord) === key)) {
      // Update priority if higher
      const existing = this.queue.find((req) => tileKey(req.coord) === key);
      if (existing && PRIORITY_VALUES[priority] > PRIORITY_VALUES[existing.priority]) {
        existing.priority = priority;
        this.sortQueue();
      }
      return;
    }

    const url = getTileUrl(coord, this.manifest);

    this.queue.push({
      coord,
      url,
      priority,
      timestamp: Date.now(),
    });

    this.sortQueue();
    this.processQueue();
  }

  /**
   * Queue multiple tiles at once
   */
  queueTiles(coords: TileCoord[], priority: TilePriority = 'medium'): void {
    for (const coord of coords) {
      this.queueTile(coord, priority);
    }
  }

  /**
   * Update priorities for visible tiles (call on viewport change)
   * Tiles not in the new visible set get demoted
   */
  updatePriorities(visibleCoords: TileCoord[]): void {
    const visibleKeys = new Set(visibleCoords.map(tileKey));

    for (const request of this.queue) {
      const key = tileKey(request.coord);
      if (visibleKeys.has(key)) {
        request.priority = 'high';
      } else if (request.priority === 'high') {
        request.priority = 'medium';
      }
    }

    this.sortQueue();
  }

  /**
   * Cancel all pending loads for a specific level
   */
  cancelLevel(level: number): void {
    // Remove from queue
    this.queue = this.queue.filter((req) => req.coord.level !== level);

    // Abort active loads for this level
    for (const [key, controller] of this.abortControllers.entries()) {
      if (key.startsWith(`${level}/`)) {
        controller.abort();
        this.abortControllers.delete(key);
      }
    }
  }

  /**
   * Clear the entire queue and abort all active loads
   */
  clearQueue(): void {
    this.queue = [];

    // Abort all active loads
    for (const controller of this.abortControllers.values()) {
      controller.abort();
    }
    this.abortControllers.clear();
    this.activeLoads = 0;
  }

  /**
   * Get queue statistics
   */
  getStats(): {
    queued: number;
    active: number;
    maxConcurrent: number;
  } {
    return {
      queued: this.queue.length,
      active: this.activeLoads,
      maxConcurrent: this.maxConcurrent,
    };
  }

  /**
   * Check if the loader is idle (no pending or active loads)
   */
  get isIdle(): boolean {
    return this.queue.length === 0 && this.activeLoads === 0;
  }

  /**
   * Sort queue by priority (high first) then by timestamp (oldest first)
   */
  private sortQueue(): void {
    this.queue.sort((a, b) => {
      const priorityDiff = PRIORITY_VALUES[b.priority] - PRIORITY_VALUES[a.priority];
      if (priorityDiff !== 0) return priorityDiff;
      return a.timestamp - b.timestamp;
    });
  }

  /**
   * Process the queue - start loading tiles up to max concurrent
   */
  private processQueue(): void {
    while (this.activeLoads < this.maxConcurrent && this.queue.length > 0) {
      const request = this.queue.shift();
      if (request) {
        this.loadTile(request);
      }
    }
  }

  /**
   * Load a single tile
   */
  private async loadTile(request: QueuedRequest): Promise<void> {
    const { coord, url } = request;
    const key = tileKey(coord);

    // Double-check it's not already loaded
    if (this.cache.has(coord)) {
      this.processQueue();
      return;
    }

    // Mark as loading in cache
    this.cache.markLoading(coord);

    // Create abort controller for this load
    const abortController = new AbortController();
    this.abortControllers.set(key, abortController);

    this.activeLoads++;

    try {
      const image = await this.loadImage(url, abortController.signal);

      // Create loaded tile
      const loadedTile: LoadedTile = {
        ...coord,
        image,
        loaded: true,
        loading: false,
        error: false,
      };

      // Store in cache
      this.cache.set(loadedTile);

      // Notify listener
      this.onTileLoad?.(loadedTile);
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        // Load was cancelled, remove from cache
        this.cache.remove(coord);
      } else {
        // Mark as error in cache
        this.cache.markError(coord);
        this.onTileError?.(coord, error as Error);
      }
    } finally {
      this.abortControllers.delete(key);
      this.activeLoads--;
      this.processQueue();
    }
  }

  /**
   * Load an image with abort support
   */
  private loadImage(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();

      const cleanup = () => {
        img.onload = null;
        img.onerror = null;
        signal.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        cleanup();
        img.src = ''; // Cancel the load
        reject(new DOMException('Load aborted', 'AbortError'));
      };

      signal.addEventListener('abort', onAbort);

      img.onload = () => {
        cleanup();
        resolve(img);
      };

      img.onerror = () => {
        cleanup();
        reject(new Error(`Failed to load tile: ${url}`));
      };

      // Enable CORS for cross-origin tiles
      img.crossOrigin = 'anonymous';
      img.src = url;
    });
  }
}
