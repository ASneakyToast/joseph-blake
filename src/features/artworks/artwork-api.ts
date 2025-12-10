import type { APIArtwork } from './artwork-types';

/**
 * Simple in-memory cache for API responses
 * Only active during build time
 */
let artworksCache: APIArtwork[] | null = null;
let cacheTimestamp: number | null = null;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Fetch artworks from the housegallery API with caching
 */
export async function fetchAPIArtworks(): Promise<APIArtwork[]> {
  // Check cache first
  if (artworksCache && cacheTimestamp) {
    const age = Date.now() - cacheTimestamp;
    if (age < CACHE_TTL) {
      console.log(`Using cached artworks (${Math.round(age / 1000)}s old)`);
      return artworksCache;
    }
  }

  const apiUrl =
    import.meta.env.HOUSEGALLERY_API_URL || 'https://thisisahousegallery.com';
  const apiKey = import.meta.env.HOUSEGALLERY_API_KEY;

  if (!apiKey) {
    throw new Error(
      '\n\n' +
        '========================================\n' +
        'HOUSEGALLERY_API_KEY is not configured!\n' +
        '========================================\n' +
        'Please add HOUSEGALLERY_API_KEY to your .env file.\n' +
        'See .env.example for the required format.\n\n'
    );
  }

  try {
    const response = await fetch(`${apiUrl}/api/v1/artworks/`, {
      headers: {
        'Content-Type': 'application/json',
        'API-Key': apiKey,
      },
    });

    if (!response.ok) {
      throw new Error(`API request failed: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const artworks = data.results || [];

    // Update cache
    artworksCache = artworks;
    cacheTimestamp = Date.now();

    console.log(`Fetched ${artworks.length} artworks from API`);
    return artworks;
  } catch (error) {
    // If we have cached data, use it as fallback
    if (artworksCache) {
      console.warn('API request failed, using cached data:', error);
      return artworksCache;
    }
    // Otherwise, fail the build with a clear message
    throw new Error(
      `\n\nFailed to fetch artworks from API: ${error instanceof Error ? error.message : error}\n` +
        'The build cannot proceed without artwork data.\n\n'
    );
  }
}
