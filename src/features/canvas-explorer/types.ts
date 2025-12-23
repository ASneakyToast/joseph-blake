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
 * Configuration for the canvas explorer
 */
export interface CanvasConfig {
  minZoom: number;
  maxZoom: number;
  initialZoom: number;
  pixelsPerCm: number; // at zoom level 1
  padding: number; // minimum gap between artworks in pixels
}

export const DEFAULT_CONFIG: CanvasConfig = {
  minZoom: 0.1,
  maxZoom: 5,
  initialZoom: 0.5,
  pixelsPerCm: 10,
  padding: 50,
};
