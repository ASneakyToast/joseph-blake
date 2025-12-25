import type { Artwork } from '../artworks';

/**
 * Parsed physical dimensions of an artwork
 */
export interface ParsedSize {
  width: number; // in cm
  height: number; // in cm
}

/**
 * Position on the canvas
 */
export interface CanvasPosition {
  x: number;
  y: number;
}

/**
 * Camera state for pan/zoom
 */
export interface Camera {
  x: number; // center x in canvas coordinates
  y: number; // center y in canvas coordinates
  zoom: number; // scale factor (1 = 100%)
}

/**
 * Artwork with computed canvas position and pixel dimensions
 */
export interface PositionedArtwork extends Artwork {
  position: CanvasPosition;
  canvasWidth: number; // width in pixels at zoom 1
  canvasHeight: number; // height in pixels at zoom 1
  physicalSize: ParsedSize | null;
}

/**
 * Bounding box for collision detection
 */
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Image quality tiers for progressive loading
 */
export type ImageQuality = 'thumbnail' | 'web_optimized' | 'high_quality';

/**
 * Predefined zoom levels for gallery canvas
 */
export const GALLERY_ZOOM_LEVELS = [0.1, 0.25, 0.5, 1, 2, 4] as const;
export type GalleryZoomLevel = (typeof GALLERY_ZOOM_LEVELS)[number];

/**
 * Predefined zoom levels for detail viewer (extended range)
 */
export const DETAIL_ZOOM_LEVELS = [0.5, 1, 2, 4, 8, 16] as const;
export type DetailZoomLevel = (typeof DETAIL_ZOOM_LEVELS)[number];

/**
 * Configuration for the canvas explorer
 */
export interface CanvasConfig {
  zoomLevels: readonly number[];
  initialZoomIndex: number;
  pixelsPerInch: number; // at zoom level 1
  padding: number; // minimum gap between artworks in pixels
}

export const DEFAULT_CONFIG: CanvasConfig = {
  zoomLevels: GALLERY_ZOOM_LEVELS,
  initialZoomIndex: 2, // 0.5x
  pixelsPerInch: 25.4, // ~25 pixels per inch (was 10 pixels per cm, which equals 25.4 per inch)
  padding: 50,
};

export const DETAIL_VIEWER_CONFIG: CanvasConfig = {
  zoomLevels: DETAIL_ZOOM_LEVELS,
  initialZoomIndex: 1, // 1x
  pixelsPerInch: 25.4,
  padding: 0,
};

/**
 * Shared constants for zoom behavior
 */
export const ZOOM_CONSTANTS = {
  SCROLL_THRESHOLD: 100, // pixels of scroll to trigger one zoom step
  PINCH_THRESHOLD: 25, // pixels of pinch distance change to trigger one zoom step
  ANIMATION_DURATION: 300, // ms for zoom animation
  FADE_DURATION: 150, // ms for rectangle fade out
} as const;
