import type { Camera, CanvasConfig } from './types';
import { DEFAULT_CONFIG } from './types';

export interface CanvasEngineOptions {
  container: HTMLElement;
  canvas: HTMLElement;
  config?: Partial<CanvasConfig>;
  onZoomChange?: (zoom: number, zoomIndex: number, isAnimating: boolean) => void;
  onArtworkClick?: (artworkId: number) => void;
  onScrollZoom?: (direction: 'in' | 'out') => void;
}

/**
 * Canvas pan/zoom engine using CSS transforms with stepped zoom levels
 */
export class CanvasEngine {
  private container: HTMLElement;
  private canvas: HTMLElement;
  private config: CanvasConfig;
  private camera: Camera;
  private currentZoomIndex: number;
  private isDragging = false;
  private isAnimating = false;
  private lastPointerPos = { x: 0, y: 0 };
  private scrollAccumulator = 0;
  private readonly SCROLL_THRESHOLD = 100; // pixels of scroll to trigger one zoom step
  private onZoomChange?: (zoom: number, zoomIndex: number, isAnimating: boolean) => void;
  private onArtworkClick?: (artworkId: number) => void;
  private onScrollZoom?: (direction: 'in' | 'out') => void;

  constructor(options: CanvasEngineOptions) {
    this.container = options.container;
    this.canvas = options.canvas;
    this.config = { ...DEFAULT_CONFIG, ...options.config };
    this.onZoomChange = options.onZoomChange;
    this.onArtworkClick = options.onArtworkClick;
    this.onScrollZoom = options.onScrollZoom;

    this.currentZoomIndex = this.config.initialZoomIndex;
    this.camera = {
      x: 0,
      y: 0,
      zoom: this.config.zoomLevels[this.currentZoomIndex],
    };

    this.bindEvents();
    this.applyTransform();
  }

  private bindEvents(): void {
    // Mouse events - drag for panning
    this.container.addEventListener('mousedown', this.handleMouseDown.bind(this));
    this.container.addEventListener('mousemove', this.handleMouseMove.bind(this));
    this.container.addEventListener('mouseup', this.handleMouseUp.bind(this));
    this.container.addEventListener('mouseleave', this.handleMouseUp.bind(this));

    // Wheel event - scroll to zoom with accumulation
    this.container.addEventListener('wheel', this.handleWheel.bind(this), { passive: false });

    // Touch events - single finger for panning (no pinch zoom yet)
    this.container.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
    this.container.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
    this.container.addEventListener('touchend', this.handleTouchEnd.bind(this));

    // Click on artworks
    this.canvas.addEventListener('click', this.handleCanvasClick.bind(this));

    // Prevent context menu on long press
    this.container.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    if (this.isAnimating) return;

    this.scrollAccumulator += e.deltaY;

    if (Math.abs(this.scrollAccumulator) >= this.SCROLL_THRESHOLD) {
      const direction = this.scrollAccumulator > 0 ? 'out' : 'in';
      this.scrollAccumulator = 0; // Reset accumulator
      this.onScrollZoom?.(direction);
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    if (e.button !== 0) return; // Only left click

    this.isDragging = true;
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
    this.container.style.cursor = 'grabbing';
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.isDragging) return;

    const dx = e.clientX - this.lastPointerPos.x;
    const dy = e.clientY - this.lastPointerPos.y;

    this.camera.x -= dx / this.camera.zoom;
    this.camera.y -= dy / this.camera.zoom;

    this.lastPointerPos = { x: e.clientX, y: e.clientY };
    this.applyTransform();
  }

  private handleMouseUp(): void {
    this.isDragging = false;
    this.container.style.cursor = 'grab';
  }

  private handleTouchStart(e: TouchEvent): void {
    e.preventDefault();

    if (e.touches.length === 1) {
      this.isDragging = true;
      this.lastPointerPos = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
    // Ignore multi-touch (no pinch zoom)
  }

  private handleTouchMove(e: TouchEvent): void {
    e.preventDefault();

    if (e.touches.length === 1 && this.isDragging) {
      const dx = e.touches[0].clientX - this.lastPointerPos.x;
      const dy = e.touches[0].clientY - this.lastPointerPos.y;

      this.camera.x -= dx / this.camera.zoom;
      this.camera.y -= dy / this.camera.zoom;

      this.lastPointerPos = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
      this.applyTransform();
    }
  }

  private handleTouchEnd(): void {
    this.isDragging = false;
  }

  private handleCanvasClick(e: MouseEvent): void {
    // Don't trigger click if we were dragging
    if (this.isDragging) return;

    const target = e.target as HTMLElement;
    const artworkEl = target.closest('[data-artwork-id]') as HTMLElement;

    if (artworkEl) {
      const artworkId = parseInt(artworkEl.dataset.artworkId || '0', 10);
      if (artworkId && this.onArtworkClick) {
        this.onArtworkClick(artworkId);
      }
    }
  }

  /**
   * Apply current camera state as CSS transform
   */
  private applyTransform(): void {
    const rect = this.container.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    // Transform origin is container center
    // We translate the canvas so that camera position is at center
    const translateX = centerX - this.camera.x * this.camera.zoom;
    const translateY = centerY - this.camera.y * this.camera.zoom;

    this.canvas.style.transform = `translate(${translateX}px, ${translateY}px) scale(${this.camera.zoom})`;
  }

  /**
   * Zoom in to the next level
   * Returns the target rectangle dimensions for the enhance effect
   */
  public zoomIn(): { width: number; height: number } | null {
    if (this.isAnimating) return null;
    if (this.currentZoomIndex >= this.config.zoomLevels.length - 1) return null;

    const nextIndex = this.currentZoomIndex + 1;
    const nextZoom = this.config.zoomLevels[nextIndex];
    const currentZoom = this.camera.zoom;

    // Calculate target rectangle size (what area will fill the viewport after zoom)
    const rect = this.container.getBoundingClientRect();
    const zoomRatio = currentZoom / nextZoom;
    const targetWidth = rect.width * zoomRatio;
    const targetHeight = rect.height * zoomRatio;

    return { width: targetWidth, height: targetHeight };
  }

  /**
   * Zoom out to the previous level
   * Returns the target rectangle dimensions for the enhance effect
   */
  public zoomOut(): { width: number; height: number } | null {
    if (this.isAnimating) return null;
    if (this.currentZoomIndex <= 0) return null;

    const nextIndex = this.currentZoomIndex - 1;
    const nextZoom = this.config.zoomLevels[nextIndex];
    const currentZoom = this.camera.zoom;

    // Calculate how much smaller the current view will appear
    const rect = this.container.getBoundingClientRect();
    const zoomRatio = currentZoom / nextZoom;
    const targetWidth = rect.width * zoomRatio;
    const targetHeight = rect.height * zoomRatio;

    return { width: targetWidth, height: targetHeight };
  }

  /**
   * Apply the zoom after animation completes
   */
  public applyZoomIn(): void {
    if (this.currentZoomIndex >= this.config.zoomLevels.length - 1) return;

    this.currentZoomIndex++;
    this.camera.zoom = this.config.zoomLevels[this.currentZoomIndex];
    this.applyTransform();
    this.onZoomChange?.(this.camera.zoom, this.currentZoomIndex, false);
  }

  /**
   * Apply the zoom out after animation completes
   */
  public applyZoomOut(): void {
    if (this.currentZoomIndex <= 0) return;

    this.currentZoomIndex--;
    this.camera.zoom = this.config.zoomLevels[this.currentZoomIndex];
    this.applyTransform();
    this.onZoomChange?.(this.camera.zoom, this.currentZoomIndex, false);
  }

  /**
   * Set animating state (to prevent multiple zooms)
   */
  public setAnimating(isAnimating: boolean): void {
    this.isAnimating = isAnimating;
    this.onZoomChange?.(this.camera.zoom, this.currentZoomIndex, isAnimating);
  }

  /**
   * Check if currently animating
   */
  public getIsAnimating(): boolean {
    return this.isAnimating;
  }

  /**
   * Reset camera to initial position
   */
  public reset(): void {
    this.currentZoomIndex = this.config.initialZoomIndex;
    this.camera = {
      x: 0,
      y: 0,
      zoom: this.config.zoomLevels[this.currentZoomIndex],
    };
    this.applyTransform();
    this.onZoomChange?.(this.camera.zoom, this.currentZoomIndex, false);
  }

  /**
   * Get current zoom level
   */
  public getZoom(): number {
    return this.camera.zoom;
  }

  /**
   * Get current zoom index
   */
  public getZoomIndex(): number {
    return this.currentZoomIndex;
  }

  /**
   * Check if can zoom in
   */
  public canZoomIn(): boolean {
    return this.currentZoomIndex < this.config.zoomLevels.length - 1;
  }

  /**
   * Check if can zoom out
   */
  public canZoomOut(): boolean {
    return this.currentZoomIndex > 0;
  }

  /**
   * Get zoom levels array
   */
  public getZoomLevels(): readonly number[] {
    return this.config.zoomLevels;
  }

  /**
   * Clean up event listeners
   */
  public destroy(): void {
    this.container.replaceWith(this.container.cloneNode(true));
  }
}
