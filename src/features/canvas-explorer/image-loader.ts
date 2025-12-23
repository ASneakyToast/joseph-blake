import type { ImageQuality } from './types';
import { getRequiredQuality } from './canvas-engine';

export interface ImageLoaderOptions {
  canvas: HTMLElement;
  getZoom: () => number;
}

/**
 * Progressive image loader that upgrades image quality based on zoom level
 */
export class ImageLoader {
  private canvas: HTMLElement;
  private getZoom: () => number;
  private observer: IntersectionObserver;
  private imageStates: Map<HTMLImageElement, ImageQuality> = new Map();

  constructor(options: ImageLoaderOptions) {
    this.canvas = options.canvas;
    this.getZoom = options.getZoom;

    // Observe images entering/leaving viewport
    this.observer = new IntersectionObserver(
      this.handleIntersection.bind(this),
      { root: null, threshold: 0.1 }
    );

    this.observeImages();
  }

  private observeImages(): void {
    const images = this.canvas.querySelectorAll<HTMLImageElement>('[data-thumbnail]');
    images.forEach((img) => {
      this.imageStates.set(img, 'thumbnail');
      this.observer.observe(img);
    });
  }

  private handleIntersection(entries: IntersectionObserverEntry[]): void {
    entries.forEach((entry) => {
      const img = entry.target as HTMLImageElement;
      if (entry.isIntersecting) {
        this.updateImageQuality(img);
      }
    });
  }

  /**
   * Check all visible images and upgrade quality if needed
   * Call this when zoom changes
   */
  public checkQuality(): void {
    const images = this.canvas.querySelectorAll<HTMLImageElement>('[data-thumbnail]');
    images.forEach((img) => {
      // Only update if image is visible
      const rect = img.getBoundingClientRect();
      const isVisible =
        rect.bottom > 0 &&
        rect.top < window.innerHeight &&
        rect.right > 0 &&
        rect.left < window.innerWidth;

      if (isVisible) {
        this.updateImageQuality(img);
      }
    });
  }

  private updateImageQuality(img: HTMLImageElement): void {
    const zoom = this.getZoom();
    const requiredQuality = getRequiredQuality(zoom);
    const currentQuality = this.imageStates.get(img) || 'thumbnail';

    // Only upgrade, never downgrade (for performance)
    if (this.qualityLevel(requiredQuality) <= this.qualityLevel(currentQuality)) {
      return;
    }

    const newSrc = this.getImageUrl(img, requiredQuality);
    if (!newSrc || newSrc === img.src) return;

    // Preload the new image
    const preload = new Image();
    preload.onload = () => {
      // Crossfade effect
      img.style.transition = 'opacity 0.3s ease';
      img.style.opacity = '0.7';

      requestAnimationFrame(() => {
        img.src = newSrc;
        img.style.opacity = '1';
        this.imageStates.set(img, requiredQuality);
      });
    };
    preload.src = newSrc;
  }

  private qualityLevel(quality: ImageQuality): number {
    switch (quality) {
      case 'thumbnail':
        return 0;
      case 'web_optimized':
        return 1;
      case 'high_quality':
        return 2;
    }
  }

  private getImageUrl(img: HTMLImageElement, quality: ImageQuality): string | null {
    switch (quality) {
      case 'thumbnail':
        return img.dataset.thumbnail || null;
      case 'web_optimized':
        return img.dataset.webOptimized || null;
      case 'high_quality':
        return img.dataset.highQuality || null;
    }
  }

  public destroy(): void {
    this.observer.disconnect();
    this.imageStates.clear();
  }
}
