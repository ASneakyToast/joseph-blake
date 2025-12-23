import type { ImageQuality } from './types';

export interface ImageLoaderOptions {
  canvas: HTMLElement;
  getZoom: () => number;
  maxQuality?: ImageQuality; // Cap quality level for gallery view
}

/**
 * Determines required image quality based on rendered size
 * This is scale-aware: a small artwork zoomed in might still only need thumbnail
 */
function getRequiredQualityForImage(
  img: HTMLImageElement,
  zoom: number,
  maxQuality: ImageQuality = 'web_optimized'
): ImageQuality {
  // Get the artwork's canvas size from data attributes
  const canvasWidth = parseFloat(img.dataset.canvasWidth || '0');

  if (canvasWidth === 0) {
    // Fallback to old behavior if no canvas width
    if (zoom > 0.5) return maxQuality;
    return 'thumbnail';
  }

  // Calculate rendered pixel size on screen
  const renderedWidth = canvasWidth * zoom;

  // Choose quality based on rendered size
  // thumbnail is 400px, so sufficient for anything rendered < 300px
  // web_optimized is 1200px, sufficient for < 1000px rendered
  if (renderedWidth < 300) return 'thumbnail';
  if (renderedWidth < 1000) return capQuality('web_optimized', maxQuality);
  return capQuality('web_optimized', maxQuality); // Cap at max for gallery
}

/**
 * Cap quality at a maximum level
 */
function capQuality(quality: ImageQuality, max: ImageQuality): ImageQuality {
  const levels: ImageQuality[] = ['thumbnail', 'web_optimized', 'high_quality'];
  const qualityIndex = levels.indexOf(quality);
  const maxIndex = levels.indexOf(max);
  return levels[Math.min(qualityIndex, maxIndex)];
}

/**
 * Progressive image loader that upgrades image quality based on rendered size
 */
export class ImageLoader {
  private canvas: HTMLElement;
  private getZoom: () => number;
  private maxQuality: ImageQuality;
  private observer: IntersectionObserver;
  private imageStates: Map<HTMLImageElement, ImageQuality> = new Map();

  constructor(options: ImageLoaderOptions) {
    this.canvas = options.canvas;
    this.getZoom = options.getZoom;
    this.maxQuality = options.maxQuality || 'web_optimized';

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
    const requiredQuality = getRequiredQualityForImage(img, zoom, this.maxQuality);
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

// Re-export for detail viewer which needs uncapped quality
export { getRequiredQualityForImage };
