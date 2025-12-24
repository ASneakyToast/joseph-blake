// Types
export type {
  ParsedSize,
  CanvasPosition,
  Camera,
  PositionedArtwork,
  BoundingBox,
  ImageQuality,
  CanvasConfig,
  GalleryZoomLevel,
  DetailZoomLevel,
} from './types';
export {
  DEFAULT_CONFIG,
  DETAIL_VIEWER_CONFIG,
  GALLERY_ZOOM_LEVELS,
  DETAIL_ZOOM_LEVELS,
  ZOOM_CONSTANTS,
} from './types';

// Size parsing
export { parseArtworkSize, getSizeOrDefault, DEFAULT_SIZE } from './size-parser';

// Layout
export { computeCanvasLayout, getCanvasBounds, getCanvasCenter } from './layout-algorithm';

// Engine (client-side only)
export { CanvasEngine } from './canvas-engine';
export type { CanvasEngineOptions } from './canvas-engine';

// Image loading (client-side only)
export { ImageLoader, getRequiredQualityForImage } from './image-loader';
export type { ImageLoaderOptions } from './image-loader';
