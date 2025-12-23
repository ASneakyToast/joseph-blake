// Types
export type {
  ParsedSize,
  CanvasPosition,
  Camera,
  PositionedArtwork,
  BoundingBox,
  ImageQuality,
  CanvasConfig,
} from './types';
export { DEFAULT_CONFIG } from './types';

// Size parsing
export { parseArtworkSize, getSizeOrDefault, DEFAULT_SIZE } from './size-parser';

// Layout
export { computeCanvasLayout, getCanvasBounds, getCanvasCenter } from './layout-algorithm';

// Engine (client-side only)
export { CanvasEngine, getRequiredQuality } from './canvas-engine';
export type { CanvasEngineOptions } from './canvas-engine';

// Image loading (client-side only)
export { ImageLoader } from './image-loader';
export type { ImageLoaderOptions } from './image-loader';
