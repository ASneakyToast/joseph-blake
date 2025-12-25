import { fetchAPIArtworks } from './artwork-api';
import { transformAPIArtwork } from './artwork-transforms';
import type { Artwork } from './artwork-transforms';

export type { Artwork, ArtworkImage, PhysicalDimensions } from './artwork-transforms';
export type { APIArtwork, APIImage } from './artwork-types';

/**
 * Get all artworks from the API, transformed for template use
 */
export async function getAllArtworks(): Promise<Artwork[]> {
  const apiArtworks = await fetchAPIArtworks();
  return apiArtworks.map(transformAPIArtwork);
}

/**
 * Get a single artwork by ID
 */
export async function getArtworkById(id: number): Promise<Artwork | null> {
  const allArtworks = await getAllArtworks();
  return allArtworks.find((artwork) => artwork.ID === id) || null;
}

// Re-export slugify for convenience
export { slugify } from '../../utils/basic-javascript';
