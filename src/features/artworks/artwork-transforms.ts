import type { APIArtwork, APIImage } from './artwork-types';

/**
 * Transformed image structure for use in templates
 */
export interface ArtworkImage {
  url: string; // web_optimized rendition
  thumbnailUrl: string; // thumbnail rendition
  largeUrl: string; // high_quality rendition
  originalUrl: string; // original full-resolution image
  width: number;
  height: number;
  alt: string;
}

/**
 * Physical dimensions in inches (from CMS)
 */
export interface PhysicalDimensions {
  widthInches: number;
  heightInches: number;
  depthInches: number | null;
}

/**
 * Transformed artwork structure matching template expectations
 */
export interface Artwork {
  ID: number;
  Title: string;
  Artist: string;
  Date: string | number;
  Size: string;
  SizeDisplay: string;
  Dimensions: PhysicalDimensions;
  Materials: string;
  Description: string;
  Cover: ArtworkImage;
  Images: ArtworkImage[];
}

/**
 * Get the URL for a specific rendition size, with fallbacks
 */
function getImageUrl(
  image: APIImage,
  size: 'thumbnail' | 'web_optimized' | 'high_quality'
): string {
  return image.renditions?.[size]?.url || image.original_url;
}

/**
 * Transform an API image to the template format
 */
function transformImage(apiImage: APIImage): ArtworkImage {
  return {
    url: getImageUrl(apiImage, 'web_optimized'),
    thumbnailUrl: getImageUrl(apiImage, 'thumbnail'),
    largeUrl: getImageUrl(apiImage, 'high_quality'),
    originalUrl: apiImage.original_url,
    width: apiImage.renditions?.web_optimized?.width || apiImage.width,
    height: apiImage.renditions?.web_optimized?.height || apiImage.height,
    alt: apiImage.alt || '',
  };
}

/**
 * Create a placeholder image for artworks without images
 */
function createPlaceholderImage(): ArtworkImage {
  return {
    url: '/placeholder-artwork.png',
    thumbnailUrl: '/placeholder-artwork.png',
    largeUrl: '/placeholder-artwork.png',
    originalUrl: '/placeholder-artwork.png',
    width: 400,
    height: 400,
    alt: 'No image available',
  };
}

/**
 * Transform an API artwork to the template format
 */
export function transformAPIArtwork(apiArtwork: APIArtwork): Artwork {
  const artists = apiArtwork.artists?.map((a) => a.name).join(', ') || '';
  const materials = apiArtwork.materials_list?.join(', ') || '';

  // Parse date - API returns ISO string or null
  const date = apiArtwork.date
    ? new Date(apiArtwork.date).getFullYear()
    : '';

  // Collect all images
  const images: ArtworkImage[] = [];

  // Add primary image as cover
  let cover: ArtworkImage | undefined;
  if (apiArtwork.primary_image) {
    cover = transformImage(apiArtwork.primary_image);
    images.push(cover);
  }

  // Add additional images
  if (apiArtwork.images) {
    for (const img of apiArtwork.images) {
      // Skip if it's the same as primary image
      if (apiArtwork.primary_image && img.image.id === apiArtwork.primary_image.id) {
        continue;
      }
      images.push(transformImage(img.image));
    }
  }

  // Fallback cover if no primary image
  if (!cover && images.length > 0) {
    cover = images[0];
  }

  // Create placeholder if no images at all
  if (!cover) {
    cover = createPlaceholderImage();
  }

  return {
    ID: apiArtwork.id,
    Title: apiArtwork.title_plain || apiArtwork.title,
    Artist: artists,
    Date: date,
    Size: apiArtwork.size || '',
    SizeDisplay: apiArtwork.size_display || '',
    Dimensions: {
      widthInches: parseFloat(apiArtwork.width_inches) || 0,
      heightInches: parseFloat(apiArtwork.height_inches) || 0,
      depthInches: apiArtwork.depth_inches ? parseFloat(apiArtwork.depth_inches) : null,
    },
    Materials: materials,
    Description: apiArtwork.description || '',
    Cover: cover,
    Images: images,
  };
}
