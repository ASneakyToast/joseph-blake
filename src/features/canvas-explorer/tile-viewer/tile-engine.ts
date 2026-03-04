/**
 * Tile Engine
 *
 * Canvas-based renderer for tiled high-resolution images.
 * Handles viewport management, tile rendering, and LOD transitions.
 */

import type {
  TileManifest,
  TileCoord,
  Viewport,
  TileEngineConfig,
  LoadedTile,
} from './types';
import { DEFAULT_TILE_ENGINE_CONFIG, tileKey } from './types';
import {
  getVisibleTiles,
  getTileDrawRect,
  getFallbackTile,
  getOptimalLevel,
} from './tile-math';
import { TileCache } from './tile-cache';
import { TileLoader } from './tile-loader';

export interface TileEngineOptions {
  /** Canvas element to render to */
  canvas: HTMLCanvasElement;
  /** Tile manifest describing the image */
  manifest: TileManifest;
  /** Configuration options */
  config?: Partial<TileEngineConfig>;
  /** Callback when all visible tiles are loaded */
  onReady?: () => void;
  /** Callback when loading state changes */
  onLoadingChange?: (isLoading: boolean) => void;
  /** Callback with current level info */
  onLevelChange?: (level: number, maxLevel: number) => void;
}

/**
 * Tile Engine
 *
 * Renders a tiled image pyramid to a canvas element.
 * Automatically loads tiles based on viewport and manages LOD.
 */
export class TileEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private manifest: TileManifest;
  private config: TileEngineConfig;
  private cache: TileCache;
  private loader: TileLoader;

  private viewport: Viewport;
  private currentLevel: number = 0;
  private isLoading = false;
  private renderScheduled = false;
  private destroyed = false;

  private onReady?: () => void;
  private onLoadingChange?: (isLoading: boolean) => void;
  private onLevelChange?: (level: number, maxLevel: number) => void;

  constructor(options: TileEngineOptions) {
    this.canvas = options.canvas;
    this.manifest = options.manifest;
    this.config = { ...DEFAULT_TILE_ENGINE_CONFIG, ...options.config };
    this.onReady = options.onReady;
    this.onLoadingChange = options.onLoadingChange;
    this.onLevelChange = options.onLevelChange;

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D context');
    }
    this.ctx = ctx;

    // Initialize cache
    this.cache = new TileCache({
      maxTiles: this.config.maxCachedTiles,
    });

    // Initialize loader
    this.loader = new TileLoader({
      maxConcurrent: this.config.maxConcurrentLoads,
      cache: this.cache,
      onTileLoad: this.handleTileLoad.bind(this),
      onTileError: this.handleTileError.bind(this),
    });
    this.loader.setManifest(this.manifest);

    // Initialize viewport centered on image
    this.viewport = {
      centerX: this.manifest.fullWidth / 2,
      centerY: this.manifest.fullHeight / 2,
      zoom: 1,
      screenWidth: this.canvas.width,
      screenHeight: this.canvas.height,
    };

    // Initial render
    this.updateCanvasSize();
    this.scheduleRender();
  }

  /**
   * Update the canvas size (call on resize)
   */
  updateCanvasSize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;

    this.ctx.scale(dpr, dpr);

    this.viewport.screenWidth = rect.width;
    this.viewport.screenHeight = rect.height;

    this.scheduleRender();
  }

  /**
   * Set the zoom level
   */
  setZoom(zoom: number): void {
    this.viewport.zoom = Math.max(0.5, Math.min(zoom, 32));
    this.scheduleRender();
  }

  /**
   * Get current zoom level
   */
  getZoom(): number {
    return this.viewport.zoom;
  }

  /**
   * Pan the viewport by screen pixels
   */
  pan(dx: number, dy: number): void {
    // Convert screen pixels to image pixels
    const scale = this.getScreenToImageScale();
    this.viewport.centerX -= dx * scale;
    this.viewport.centerY -= dy * scale;

    // Clamp to image bounds (with some margin)
    const margin = 0.1; // Allow 10% overscroll
    const minX = -this.manifest.fullWidth * margin;
    const maxX = this.manifest.fullWidth * (1 + margin);
    const minY = -this.manifest.fullHeight * margin;
    const maxY = this.manifest.fullHeight * (1 + margin);

    this.viewport.centerX = Math.max(minX, Math.min(maxX, this.viewport.centerX));
    this.viewport.centerY = Math.max(minY, Math.min(maxY, this.viewport.centerY));

    this.scheduleRender();
  }

  /**
   * Set viewport center in image coordinates
   */
  setCenter(x: number, y: number): void {
    this.viewport.centerX = x;
    this.viewport.centerY = y;
    this.scheduleRender();
  }

  /**
   * Reset to initial state (centered, zoom 1)
   */
  reset(): void {
    this.viewport.centerX = this.manifest.fullWidth / 2;
    this.viewport.centerY = this.manifest.fullHeight / 2;
    this.viewport.zoom = 1;
    this.scheduleRender();
  }

  /**
   * Get the current optimal tile level
   */
  getCurrentLevel(): number {
    return this.currentLevel;
  }

  /**
   * Get cache and loader statistics
   */
  getStats(): {
    cache: ReturnType<TileCache['getStats']>;
    loader: ReturnType<TileLoader['getStats']>;
    level: number;
    maxLevel: number;
  } {
    return {
      cache: this.cache.getStats(),
      loader: this.loader.getStats(),
      level: this.currentLevel,
      maxLevel: this.manifest.maxLevel,
    };
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    this.destroyed = true;
    this.loader.clearQueue();
    this.cache.clear();
  }

  /**
   * Schedule a render on next animation frame
   */
  private scheduleRender(): void {
    if (this.renderScheduled || this.destroyed) return;

    this.renderScheduled = true;
    requestAnimationFrame(() => {
      this.renderScheduled = false;
      if (!this.destroyed) {
        this.render();
      }
    });
  }

  /**
   * Main render function
   */
  private render(): void {
    // Update current level
    const newLevel = getOptimalLevel(
      this.viewport.zoom,
      this.manifest,
      this.viewport.screenWidth,
      this.viewport.screenHeight
    );

    if (newLevel !== this.currentLevel) {
      this.currentLevel = newLevel;
      this.onLevelChange?.(this.currentLevel, this.manifest.maxLevel);
    }

    // Get visible tiles
    const { tiles } = getVisibleTiles(
      this.viewport,
      this.manifest,
      this.config.preloadMargin
    );

    // Clear canvas
    this.ctx.fillStyle = '#0a0a0a';
    this.ctx.fillRect(0, 0, this.viewport.screenWidth, this.viewport.screenHeight);

    // Render tiles
    const missingTiles: TileCoord[] = [];

    for (const coord of tiles) {
      const loaded = this.cache.get(coord);

      if (loaded?.loaded) {
        this.drawTile(loaded);
      } else {
        // Try to draw a fallback from a lower level
        this.drawFallbackTile(coord);
        missingTiles.push(coord);
      }
    }

    // Queue missing tiles for loading
    if (missingTiles.length > 0) {
      // Update priorities based on what's actually visible
      this.loader.updatePriorities(tiles);
      this.loader.queueTiles(missingTiles, 'high');

      this.setLoadingState(true);
    } else if (this.loader.isIdle) {
      this.setLoadingState(false);
    }

    // Draw debug info if enabled
    if (this.config.debug) {
      this.drawDebugInfo(tiles);
    }
  }

  /**
   * Draw a loaded tile to the canvas
   */
  private drawTile(tile: LoadedTile): void {
    const rect = getTileDrawRect(tile, this.viewport, this.manifest);

    // Skip if completely off-screen
    if (
      rect.x + rect.width < 0 ||
      rect.y + rect.height < 0 ||
      rect.x > this.viewport.screenWidth ||
      rect.y > this.viewport.screenHeight
    ) {
      return;
    }

    this.ctx.drawImage(
      tile.image,
      rect.x,
      rect.y,
      rect.width,
      rect.height
    );
  }

  /**
   * Draw a fallback tile from a lower resolution level
   */
  private drawFallbackTile(coord: TileCoord): void {
    const loadedLevels = this.cache.getLoadedLevels();
    const fallbackCoord = getFallbackTile(coord, loadedLevels, this.manifest);

    if (!fallbackCoord) return;

    const fallbackTile = this.cache.get(fallbackCoord);
    if (!fallbackTile?.loaded) return;

    // Calculate what portion of the fallback tile to draw
    const targetRect = getTileDrawRect(coord, this.viewport, this.manifest);
    const fallbackRect = getTileDrawRect(fallbackCoord, this.viewport, this.manifest);

    // Calculate the source rectangle within the fallback tile
    const scale = Math.pow(2, coord.level - fallbackCoord.level);
    const localX = (coord.x % scale) / scale;
    const localY = (coord.y % scale) / scale;

    const srcX = localX * fallbackTile.image.width;
    const srcY = localY * fallbackTile.image.height;
    const srcWidth = fallbackTile.image.width / scale;
    const srcHeight = fallbackTile.image.height / scale;

    // Draw the portion of the fallback tile
    this.ctx.drawImage(
      fallbackTile.image,
      srcX,
      srcY,
      srcWidth,
      srcHeight,
      targetRect.x,
      targetRect.y,
      targetRect.width,
      targetRect.height
    );
  }

  /**
   * Draw debug overlay
   */
  private drawDebugInfo(visibleTiles: TileCoord[]): void {
    this.ctx.save();

    // Draw tile borders
    for (const coord of visibleTiles) {
      const rect = getTileDrawRect(coord, this.viewport, this.manifest);
      const isLoaded = this.cache.has(coord);

      this.ctx.strokeStyle = isLoaded ? '#00ff00' : '#ff0000';
      this.ctx.lineWidth = 1;
      this.ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);

      // Draw tile coordinates
      this.ctx.fillStyle = isLoaded ? '#00ff00' : '#ff0000';
      this.ctx.font = '10px monospace';
      this.ctx.fillText(
        `${coord.level}/${coord.x},${coord.y}`,
        rect.x + 2,
        rect.y + 12
      );
    }

    // Draw stats overlay
    const stats = this.getStats();
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    this.ctx.fillRect(10, 10, 200, 80);

    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = '12px monospace';
    this.ctx.fillText(`Level: ${stats.level}/${stats.maxLevel}`, 20, 30);
    this.ctx.fillText(`Zoom: ${this.viewport.zoom.toFixed(2)}x`, 20, 45);
    this.ctx.fillText(`Cache: ${stats.cache.loaded}/${stats.cache.maxTiles}`, 20, 60);
    this.ctx.fillText(`Loading: ${stats.loader.active}/${stats.loader.queued}`, 20, 75);

    this.ctx.restore();
  }

  /**
   * Handle tile load completion
   */
  private handleTileLoad(tile: LoadedTile): void {
    // Trigger re-render
    this.scheduleRender();

    // Check if all visible tiles are now loaded
    if (this.loader.isIdle) {
      this.setLoadingState(false);
      this.onReady?.();
    }
  }

  /**
   * Handle tile load error
   */
  private handleTileError(coord: TileCoord, error: Error): void {
    console.warn(`Failed to load tile ${tileKey(coord)}:`, error.message);
    this.scheduleRender();
  }

  /**
   * Update loading state and notify listener
   */
  private setLoadingState(loading: boolean): void {
    if (this.isLoading !== loading) {
      this.isLoading = loading;
      this.onLoadingChange?.(loading);
    }
  }

  /**
   * Get scale factor from screen pixels to image pixels
   */
  private getScreenToImageScale(): number {
    // At zoom 1x, the image fits in 90% of screen
    const imageAspect = this.manifest.fullWidth / this.manifest.fullHeight;
    const screenAspect = this.viewport.screenWidth / this.viewport.screenHeight;

    let baseScreenWidth: number;
    if (imageAspect > screenAspect) {
      baseScreenWidth = this.viewport.screenWidth * 0.9;
    } else {
      const baseScreenHeight = this.viewport.screenHeight * 0.9;
      baseScreenWidth = baseScreenHeight * imageAspect;
    }

    const pixelsPerUnit = (baseScreenWidth / this.manifest.fullWidth) * this.viewport.zoom;
    return 1 / pixelsPerUnit;
  }
}
