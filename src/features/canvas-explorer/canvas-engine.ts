import type { Camera, CanvasConfig, ImageQuality } from './types';
import { DEFAULT_CONFIG } from './types';

export interface CanvasEngineOptions {
  container: HTMLElement;
  canvas: HTMLElement;
  config?: Partial<CanvasConfig>;
  onZoomChange?: (zoom: number) => void;
  onArtworkClick?: (artworkId: number) => void;
}

/**
 * Determines required image quality based on zoom level
 */
export function getRequiredQuality(zoom: number): ImageQuality {
  if (zoom > 1.5) return 'high_quality';
  if (zoom > 0.5) return 'web_optimized';
  return 'thumbnail';
}

/**
 * Canvas pan/zoom engine using CSS transforms
 */
export class CanvasEngine {
  private container: HTMLElement;
  private canvas: HTMLElement;
  private config: CanvasConfig;
  private camera: Camera;
  private isDragging = false;
  private lastPointerPos = { x: 0, y: 0 };
  private lastPinchDistance = 0;
  private onZoomChange?: (zoom: number) => void;
  private onArtworkClick?: (artworkId: number) => void;

  constructor(options: CanvasEngineOptions) {
    this.container = options.container;
    this.canvas = options.canvas;
    this.config = { ...DEFAULT_CONFIG, ...options.config };
    this.onZoomChange = options.onZoomChange;
    this.onArtworkClick = options.onArtworkClick;

    this.camera = {
      x: 0,
      y: 0,
      zoom: this.config.initialZoom,
    };

    this.bindEvents();
    this.applyTransform();
  }

  private bindEvents(): void {
    // Mouse events
    this.container.addEventListener('wheel', this.handleWheel.bind(this), { passive: false });
    this.container.addEventListener('mousedown', this.handleMouseDown.bind(this));
    this.container.addEventListener('mousemove', this.handleMouseMove.bind(this));
    this.container.addEventListener('mouseup', this.handleMouseUp.bind(this));
    this.container.addEventListener('mouseleave', this.handleMouseUp.bind(this));
    this.container.addEventListener('dblclick', this.handleDoubleClick.bind(this));

    // Touch events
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

    const rect = this.container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Zoom factor based on scroll delta
    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
    this.zoomAt(mouseX, mouseY, zoomFactor);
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

  private handleDoubleClick(e: MouseEvent): void {
    const rect = this.container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Zoom in by 2x at the click point
    this.zoomAt(mouseX, mouseY, 2);
  }

  private handleTouchStart(e: TouchEvent): void {
    e.preventDefault();

    if (e.touches.length === 1) {
      this.isDragging = true;
      this.lastPointerPos = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    } else if (e.touches.length === 2) {
      this.isDragging = false;
      this.lastPinchDistance = this.getPinchDistance(e.touches);
      this.lastPointerPos = this.getPinchCenter(e.touches);
    }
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
    } else if (e.touches.length === 2) {
      const newDistance = this.getPinchDistance(e.touches);
      const newCenter = this.getPinchCenter(e.touches);

      // Calculate zoom
      const zoomFactor = newDistance / this.lastPinchDistance;
      const rect = this.container.getBoundingClientRect();
      this.zoomAt(
        newCenter.x - rect.left,
        newCenter.y - rect.top,
        zoomFactor
      );

      // Also pan
      const dx = newCenter.x - this.lastPointerPos.x;
      const dy = newCenter.y - this.lastPointerPos.y;
      this.camera.x -= dx / this.camera.zoom;
      this.camera.y -= dy / this.camera.zoom;

      this.lastPinchDistance = newDistance;
      this.lastPointerPos = newCenter;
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

  private getPinchDistance(touches: TouchList): number {
    return Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY
    );
  }

  private getPinchCenter(touches: TouchList): { x: number; y: number } {
    return {
      x: (touches[0].clientX + touches[1].clientX) / 2,
      y: (touches[0].clientY + touches[1].clientY) / 2,
    };
  }

  /**
   * Zoom centered on a specific screen point
   */
  private zoomAt(screenX: number, screenY: number, factor: number): void {
    const rect = this.container.getBoundingClientRect();
    const containerCenterX = rect.width / 2;
    const containerCenterY = rect.height / 2;

    // Convert screen point to canvas coordinates before zoom
    const canvasX = this.camera.x + (screenX - containerCenterX) / this.camera.zoom;
    const canvasY = this.camera.y + (screenY - containerCenterY) / this.camera.zoom;

    // Apply zoom with limits
    const newZoom = Math.max(
      this.config.minZoom,
      Math.min(this.config.maxZoom, this.camera.zoom * factor)
    );

    // Adjust camera to keep the point under cursor
    this.camera.x = canvasX - (screenX - containerCenterX) / newZoom;
    this.camera.y = canvasY - (screenY - containerCenterY) / newZoom;
    this.camera.zoom = newZoom;

    this.applyTransform();
    this.onZoomChange?.(newZoom);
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
   * Reset camera to initial position
   */
  public reset(): void {
    this.camera = {
      x: 0,
      y: 0,
      zoom: this.config.initialZoom,
    };
    this.applyTransform();
    this.onZoomChange?.(this.camera.zoom);
  }

  /**
   * Get current zoom level
   */
  public getZoom(): number {
    return this.camera.zoom;
  }

  /**
   * Set camera position
   */
  public setCamera(x: number, y: number, zoom?: number): void {
    this.camera.x = x;
    this.camera.y = y;
    if (zoom !== undefined) {
      this.camera.zoom = Math.max(
        this.config.minZoom,
        Math.min(this.config.maxZoom, zoom)
      );
    }
    this.applyTransform();
    this.onZoomChange?.(this.camera.zoom);
  }

  /**
   * Clean up event listeners
   */
  public destroy(): void {
    this.container.replaceWith(this.container.cloneNode(true));
  }
}
