# Housegallery CMS - Tile Generation Specification

This document specifies the requirements for implementing tile-based image serving in the housegallery CMS to support deep zoom functionality for high-resolution artwork (400+ megapixels).

## Overview

### Problem
Joseph Blake's artwork can reach **25,088 × 17,283 pixels** (433 megapixels). Loading these images as single files is impractical:
- Original files can exceed 100MB
- Browser memory limits prevent rendering
- Users must wait for entire file before viewing

### Solution
Generate image tile pyramids that allow:
- Progressive loading based on zoom level
- Only visible tiles are loaded
- Smooth panning at any zoom level
- Memory-efficient viewing of massive images

---

## Tile Pyramid Structure

### Pyramid Levels

Each level is half the dimensions of the level above:

```
Level 0:   1 × 1 px           (single pixel)
Level 1:   2 × 2 px
Level 2:   4 × 4 px
...
Level 10:  1,024 × 1,024 px   (~1 megapixel)
Level 12:  4,096 × 4,096 px   (~16 megapixels)
Level 14:  16,384 × 16,384 px (~268 megapixels)
Level 15:  32,768 × 32,768 px (max for 25k images)
```

### Calculating Max Level

```python
import math

def calculate_max_level(width: int, height: int) -> int:
    """Calculate the maximum tile level for an image."""
    return math.ceil(math.log2(max(width, height)))

# Example: 25088 × 17283 image
max_level = calculate_max_level(25088, 17283)  # Returns 15
```

### Example: 25,088 × 17,283 Image

| Level | Dimensions | Tiles (256px) | Total Tiles |
|-------|------------|---------------|-------------|
| 0 | 1 × 1 | 1 × 1 | 1 |
| 5 | 784 × 540 | 4 × 3 | 12 |
| 10 | 25 × 17 | 1 × 1 | 1 |
| 11 | 49 × 34 | 1 × 1 | 1 |
| 12 | 98 × 68 | 1 × 1 | 1 |
| 13 | 196 × 135 | 1 × 1 | 1 |
| 14 | 392 × 270 | 2 × 2 | 4 |
| 15 | 784 × 540 | 4 × 3 | 12 |
| ... | ... | ... | ... |
| 15 (full) | 25,088 × 17,283 | 99 × 68 | **6,732** |

**Total tiles for a 25k image: ~8,500 files**

---

## Tile Generation

### Recommended Tool: libvips

[libvips](https://libvips.github.io/libvips/) is the fastest option for tile generation.

#### Installation

```bash
# macOS
brew install vips

# Ubuntu/Debian
apt-get install libvips-tools

# Docker
FROM python:3.11
RUN apt-get update && apt-get install -y libvips-tools
```

#### Basic Usage

```bash
# Generate Deep Zoom tiles
vips dzsave input.tiff output_directory \
  --tile-size 256 \
  --overlap 0 \
  --suffix .jpg[Q=85] \
  --layout dz
```

#### Python Integration

```python
import pyvips
import os
import json
from pathlib import Path

def generate_tiles(
    input_path: str,
    output_dir: str,
    artwork_id: int,
    tile_size: int = 256,
    quality: int = 85,
    format: str = 'jpg'
) -> dict:
    """
    Generate tile pyramid for an artwork image.

    Args:
        input_path: Path to source image (TIFF, PNG, JPEG)
        output_dir: Base directory for tile storage
        artwork_id: Unique artwork identifier
        tile_size: Tile dimensions in pixels (256 or 512)
        quality: JPEG/WebP quality (1-100)
        format: Output format ('jpg' or 'webp')

    Returns:
        Tile manifest dictionary
    """
    # Load image
    image = pyvips.Image.new_from_file(input_path, access='sequential')

    # Calculate dimensions
    width = image.width
    height = image.height
    max_level = math.ceil(math.log2(max(width, height)))

    # Output path
    tiles_path = Path(output_dir) / str(artwork_id)
    tiles_path.mkdir(parents=True, exist_ok=True)

    # Generate tiles using dzsave
    # This creates: tiles_path/0/, tiles_path/1/, ..., tiles_path/{max_level}/
    # Each level contains: 0_0.jpg, 0_1.jpg, 1_0.jpg, etc.

    suffix = f'.{format}'
    if format == 'jpg':
        suffix = f'.jpg[Q={quality}]'
    elif format == 'webp':
        suffix = f'.webp[Q={quality}]'

    image.dzsave(
        str(tiles_path / 'tiles'),
        tile_size=tile_size,
        overlap=0,
        suffix=suffix,
        layout='dz',  # Deep Zoom layout
        depth='onetile',  # Generate all levels
    )

    # Rename output to match our expected structure
    # vips creates: tiles_files/0/, tiles_files/1/, etc.
    # We want: {artwork_id}/0/, {artwork_id}/1/, etc.
    dz_output = tiles_path / 'tiles_files'
    for level_dir in dz_output.iterdir():
        if level_dir.is_dir():
            level_dir.rename(tiles_path / level_dir.name)

    # Clean up vips artifacts
    (tiles_path / 'tiles.dzi').unlink(missing_ok=True)
    dz_output.rmdir()

    # Build manifest
    manifest = {
        'artworkId': artwork_id,
        'fullWidth': width,
        'fullHeight': height,
        'tileSize': tile_size,
        'maxLevel': max_level,
        'format': format,
        'quality': quality,
        'tileUrlTemplate': f'/tiles/{artwork_id}/{{level}}/{{x}}_{{y}}.{format}',
        'generatedAt': datetime.utcnow().isoformat(),
        'sourceFile': os.path.basename(input_path),
        'totalTiles': count_tiles(tiles_path),
    }

    # Write manifest
    manifest_path = tiles_path / 'info.json'
    with open(manifest_path, 'w') as f:
        json.dump(manifest, f, indent=2)

    return manifest


def count_tiles(tiles_path: Path) -> int:
    """Count total tiles generated."""
    count = 0
    for level_dir in tiles_path.iterdir():
        if level_dir.is_dir() and level_dir.name.isdigit():
            count += len(list(level_dir.glob('*.*')))
    return count
```

---

## File Storage Structure

### Directory Layout

```
/tiles/
├── {artwork_id}/
│   ├── info.json              # Tile manifest
│   ├── 0/                     # Level 0 (1×1)
│   │   └── 0_0.jpg
│   ├── 1/                     # Level 1 (2×2)
│   │   └── 0_0.jpg
│   ├── ...
│   ├── 14/                    # Level 14
│   │   ├── 0_0.jpg
│   │   ├── 0_1.jpg
│   │   ├── 1_0.jpg
│   │   └── 1_1.jpg
│   └── 15/                    # Level 15 (full resolution)
│       ├── 0_0.jpg
│       ├── 0_1.jpg
│       ├── ...
│       └── 98_67.jpg
```

### Tile Naming Convention

```
{x}_{y}.{format}
```

Where:
- `x` = column index (0-based, from left)
- `y` = row index (0-based, from top)
- `format` = `jpg` or `webp`

### Storage Estimates

| Image Size | Tiles | Storage (JPEG 85%) |
|------------|-------|-------------------|
| 4,000 × 3,000 | ~200 | ~5 MB |
| 10,000 × 8,000 | ~1,500 | ~40 MB |
| 25,000 × 17,000 | ~8,500 | ~200 MB |

**Note:** WebP at quality 85 typically reduces size by 25-30%.

---

## API Endpoints

### 1. Tile Manifest Endpoint

Returns the tile manifest for an artwork.

```
GET /api/v1/artworks/{artwork_id}/tiles/info.json
```

**Response:**

```json
{
  "artworkId": 123,
  "fullWidth": 25088,
  "fullHeight": 17283,
  "tileSize": 256,
  "maxLevel": 15,
  "format": "jpg",
  "quality": 85,
  "tileUrlTemplate": "/tiles/123/{level}/{x}_{y}.jpg",
  "generatedAt": "2025-01-07T10:30:00Z",
  "totalTiles": 8532
}
```

**Status Codes:**
- `200` - Manifest found
- `404` - No tiles generated for this artwork
- `202` - Tiles are being generated (include `Retry-After` header)

### 2. Tile Image Endpoint

Serves individual tile images. Should be served through CDN.

```
GET /tiles/{artwork_id}/{level}/{x}_{y}.{format}
```

**Examples:**
```
GET /tiles/123/15/45_32.jpg     # Full-res tile at column 45, row 32
GET /tiles/123/10/0_0.jpg       # Low-res overview tile
```

**Headers:**
```
Content-Type: image/jpeg
Cache-Control: public, max-age=31536000, immutable
ETag: "abc123"
```

**Status Codes:**
- `200` - Tile found
- `404` - Tile does not exist (invalid coordinates or level)

### 3. Updated Artwork Endpoint

Add tile manifest URL to existing artwork response.

```
GET /api/v1/artworks/{artwork_id}/
```

**Updated Response:**

```json
{
  "id": 123,
  "title": "Artwork Title",
  "renditions": {
    "thumbnail": "https://...",
    "web_optimized": "https://...",
    "high_quality": "https://..."
  },
  "original_url": "https://...",
  "tile_manifest_url": "/api/v1/artworks/123/tiles/info.json",
  "has_tiles": true
}
```

**New Fields:**
- `tile_manifest_url` - URL to fetch tile manifest (null if no tiles)
- `has_tiles` - Boolean indicating if tiles are available

### 4. Tile Generation Trigger (Admin)

Manually trigger tile generation for an artwork.

```
POST /api/v1/admin/artworks/{artwork_id}/generate-tiles/
```

**Request Body (optional):**
```json
{
  "tile_size": 256,
  "format": "jpg",
  "quality": 85,
  "force": false
}
```

**Response:**
```json
{
  "status": "queued",
  "artwork_id": 123,
  "estimated_tiles": 8500,
  "job_id": "abc-123-def"
}
```

### 5. Tile Generation Status (Admin)

Check status of tile generation job.

```
GET /api/v1/admin/jobs/{job_id}/
```

**Response:**
```json
{
  "job_id": "abc-123-def",
  "status": "processing",
  "progress": 45,
  "tiles_generated": 3825,
  "estimated_total": 8500,
  "started_at": "2025-01-07T10:30:00Z"
}
```

---

## Database Schema Changes

### New Table: `artwork_tiles`

```sql
CREATE TABLE artwork_tiles (
    id SERIAL PRIMARY KEY,
    artwork_id INTEGER REFERENCES artworks(id) ON DELETE CASCADE,

    -- Image dimensions
    full_width INTEGER NOT NULL,
    full_height INTEGER NOT NULL,

    -- Tile configuration
    tile_size INTEGER NOT NULL DEFAULT 256,
    max_level INTEGER NOT NULL,
    format VARCHAR(10) NOT NULL DEFAULT 'jpg',
    quality INTEGER NOT NULL DEFAULT 85,

    -- Storage info
    storage_path VARCHAR(500) NOT NULL,
    total_tiles INTEGER NOT NULL,
    total_size_bytes BIGINT,

    -- Metadata
    generated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    generation_duration_seconds FLOAT,
    source_file_hash VARCHAR(64),

    -- Status
    status VARCHAR(20) NOT NULL DEFAULT 'ready',  -- 'generating', 'ready', 'error'
    error_message TEXT,

    UNIQUE(artwork_id)
);

CREATE INDEX idx_artwork_tiles_artwork_id ON artwork_tiles(artwork_id);
CREATE INDEX idx_artwork_tiles_status ON artwork_tiles(status);
```

### Update `artworks` Table

Add a computed/virtual field or join to check tile availability:

```sql
-- Option 1: Add column (requires sync)
ALTER TABLE artworks ADD COLUMN has_tiles BOOLEAN DEFAULT FALSE;

-- Option 2: Use view or computed field
CREATE VIEW artworks_with_tiles AS
SELECT
    a.*,
    t.id IS NOT NULL AS has_tiles,
    t.full_width AS tile_full_width,
    t.full_height AS tile_full_height,
    t.max_level AS tile_max_level
FROM artworks a
LEFT JOIN artwork_tiles t ON a.id = t.artwork_id AND t.status = 'ready';
```

---

## Tile Generation Pipeline

### On Image Upload

```python
from celery import shared_task

@shared_task(bind=True, max_retries=3)
def generate_artwork_tiles(self, artwork_id: int, force: bool = False):
    """
    Celery task to generate tiles for an artwork.
    """
    try:
        artwork = Artwork.objects.get(id=artwork_id)

        # Skip if tiles exist and not forcing
        if artwork.tiles.exists() and not force:
            return {'status': 'skipped', 'reason': 'tiles_exist'}

        # Check if image is large enough to warrant tiles
        # (skip for images under 4000px)
        image_path = artwork.original_file.path
        with Image.open(image_path) as img:
            width, height = img.size

        if max(width, height) < 4000:
            return {'status': 'skipped', 'reason': 'image_too_small'}

        # Delete existing tiles if forcing
        if force and artwork.tiles.exists():
            artwork.tiles.delete()
            # Also delete files from storage
            delete_tile_directory(artwork_id)

        # Generate tiles
        manifest = generate_tiles(
            input_path=image_path,
            output_dir=settings.TILE_STORAGE_PATH,
            artwork_id=artwork_id,
            tile_size=256,
            quality=85,
            format='jpg'
        )

        # Save to database
        ArtworkTiles.objects.create(
            artwork=artwork,
            full_width=manifest['fullWidth'],
            full_height=manifest['fullHeight'],
            tile_size=manifest['tileSize'],
            max_level=manifest['maxLevel'],
            format=manifest['format'],
            quality=manifest['quality'],
            storage_path=f'/tiles/{artwork_id}/',
            total_tiles=manifest['totalTiles'],
            generated_at=timezone.now(),
            status='ready'
        )

        return {'status': 'success', 'tiles': manifest['totalTiles']}

    except Exception as e:
        # Log error and retry
        logger.exception(f"Tile generation failed for artwork {artwork_id}")
        raise self.retry(exc=e, countdown=60)
```

### Automatic Trigger

```python
from django.db.models.signals import post_save
from django.dispatch import receiver

@receiver(post_save, sender=Artwork)
def trigger_tile_generation(sender, instance, created, **kwargs):
    """
    Automatically queue tile generation when artwork is uploaded.
    """
    if created or instance.original_file_changed:
        # Queue with delay to allow upload to complete
        generate_artwork_tiles.apply_async(
            args=[instance.id],
            countdown=30  # Wait 30 seconds
        )
```

---

## Storage Options

### Option 1: Local Filesystem + CDN

Simple setup for smaller deployments.

```python
TILE_STORAGE_PATH = '/var/www/tiles/'
TILE_URL_PREFIX = 'https://cdn.example.com/tiles/'
```

**Nginx configuration:**
```nginx
location /tiles/ {
    alias /var/www/tiles/;
    expires 1y;
    add_header Cache-Control "public, immutable";

    # Enable range requests for partial content
    add_header Accept-Ranges bytes;
}
```

### Option 2: S3 + CloudFront

Recommended for production.

```python
import boto3

TILE_STORAGE = {
    'backend': 's3',
    'bucket': 'housegallery-tiles',
    'region': 'ap-southeast-2',
    'prefix': 'tiles/',
    'cloudfront_domain': 'd123456.cloudfront.net',
}

def upload_tiles_to_s3(local_path: str, artwork_id: int):
    """Upload generated tiles to S3."""
    s3 = boto3.client('s3')

    for root, dirs, files in os.walk(local_path):
        for file in files:
            local_file = os.path.join(root, file)
            rel_path = os.path.relpath(local_file, local_path)
            s3_key = f"tiles/{artwork_id}/{rel_path}"

            content_type = 'image/jpeg' if file.endswith('.jpg') else 'image/webp'

            s3.upload_file(
                local_file,
                TILE_STORAGE['bucket'],
                s3_key,
                ExtraArgs={
                    'ContentType': content_type,
                    'CacheControl': 'public, max-age=31536000, immutable',
                }
            )
```

**CloudFront behavior:**
```json
{
  "PathPattern": "/tiles/*",
  "TargetOriginId": "S3-tiles",
  "ViewerProtocolPolicy": "https-only",
  "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",
  "Compress": true,
  "TTL": {
    "DefaultTTL": 31536000,
    "MaxTTL": 31536000,
    "MinTTL": 31536000
  }
}
```

---

## Migration Strategy

### Phase 1: Generate for New Uploads

1. Deploy tile generation code
2. Enable for new artwork uploads only
3. Monitor performance and storage

### Phase 2: Batch Migration

```python
from django.core.management.base import BaseCommand

class Command(BaseCommand):
    help = 'Generate tiles for existing artworks'

    def add_arguments(self, parser):
        parser.add_argument('--min-size', type=int, default=4000,
                          help='Minimum image dimension to process')
        parser.add_argument('--batch-size', type=int, default=10,
                          help='Number of artworks per batch')
        parser.add_argument('--dry-run', action='store_true',
                          help='Show what would be processed')

    def handle(self, *args, **options):
        # Find artworks without tiles that are large enough
        artworks = Artwork.objects.filter(
            tiles__isnull=True
        ).annotate(
            max_dim=Greatest('original_width', 'original_height')
        ).filter(
            max_dim__gte=options['min_size']
        ).order_by('-max_dim')  # Largest first

        self.stdout.write(f"Found {artworks.count()} artworks to process")

        if options['dry_run']:
            for a in artworks[:20]:
                self.stdout.write(f"  {a.id}: {a.title} ({a.max_dim}px)")
            return

        for artwork in artworks:
            generate_artwork_tiles.delay(artwork.id)
            self.stdout.write(f"Queued: {artwork.id}")
```

### Phase 3: Frontend Integration

Once tiles are available:
1. Update frontend API client to check `has_tiles`
2. Pass `tileManifest` to `openDetailViewer()` when available
3. Monitor tile loading performance

---

## Performance Considerations

### Tile Size Selection

| Tile Size | Pros | Cons |
|-----------|------|------|
| **256px** | Standard, more precise loading | More HTTP requests |
| **512px** | Fewer requests, good for high-DPI | Larger individual files |

**Recommendation:** Start with 256px. If you see performance issues due to request overhead, consider 512px.

### Format Selection

| Format | Quality 85 Size | Browser Support |
|--------|-----------------|-----------------|
| **JPEG** | Baseline | Universal |
| **WebP** | ~25% smaller | 97%+ browsers |

**Recommendation:** Use JPEG for maximum compatibility. Consider WebP with JPEG fallback for bandwidth savings.

### Caching Strategy

```
Tile images: Cache-Control: public, max-age=31536000, immutable
Manifests:   Cache-Control: public, max-age=3600 (1 hour)
```

Tiles are immutable - if the source image changes, regenerate with new paths or cache-bust.

---

## Monitoring & Metrics

### Key Metrics to Track

```python
# Tile generation
tile_generation_duration_seconds = Histogram(
    'tile_generation_duration_seconds',
    'Time to generate tile pyramid',
    buckets=[10, 30, 60, 120, 300, 600]
)

tile_generation_total = Counter(
    'tile_generation_total',
    'Total tile generation jobs',
    ['status']  # success, failed, skipped
)

# Tile serving
tile_requests_total = Counter(
    'tile_requests_total',
    'Total tile requests',
    ['level', 'cache_status']  # hit, miss
)

tile_request_duration_seconds = Histogram(
    'tile_request_duration_seconds',
    'Tile request latency'
)
```

### Alerts

- Tile generation queue depth > 100
- Tile generation failure rate > 5%
- Tile request latency p99 > 500ms
- Storage usage > 80%

---

## Security Considerations

1. **Rate Limiting**: Limit tile requests per IP (e.g., 1000/minute)
2. **Access Control**: If artwork is private, tiles should also be protected
3. **Path Traversal**: Validate artwork_id, level, x, y are valid integers
4. **File Type**: Only serve expected extensions (.jpg, .webp, .json)

```python
def validate_tile_path(artwork_id: int, level: int, x: int, y: int) -> bool:
    """Validate tile coordinates are within bounds."""
    tiles = ArtworkTiles.objects.filter(
        artwork_id=artwork_id,
        status='ready'
    ).first()

    if not tiles:
        return False

    if level < 0 or level > tiles.max_level:
        return False

    # Calculate max x, y for this level
    scale = 2 ** (level - tiles.max_level)
    level_width = math.ceil(tiles.full_width * scale)
    level_height = math.ceil(tiles.full_height * scale)
    max_x = math.ceil(level_width / tiles.tile_size) - 1
    max_y = math.ceil(level_height / tiles.tile_size) - 1

    return 0 <= x <= max_x and 0 <= y <= max_y
```

---

## Summary

### Implementation Checklist

- [ ] Install libvips on server
- [ ] Create `artwork_tiles` database table
- [ ] Implement tile generation function
- [ ] Add Celery task for async generation
- [ ] Create API endpoints (manifest, tiles)
- [ ] Configure storage (local or S3)
- [ ] Set up CDN caching
- [ ] Add to artwork upload pipeline
- [ ] Run batch migration for existing artworks
- [ ] Update frontend to use tile manifest

### Estimated Effort

| Task | Time |
|------|------|
| Database & models | 2 hours |
| Tile generation code | 4 hours |
| API endpoints | 2 hours |
| Storage setup (S3/CDN) | 2 hours |
| Migration script | 2 hours |
| Testing & monitoring | 4 hours |
| **Total** | **~16 hours** |

### Questions to Resolve

1. **Storage location**: Local filesystem or S3?
2. **CDN**: CloudFront, Cloudflare, or existing CDN?
3. **Tile format**: JPEG only, or add WebP support?
4. **Minimum size threshold**: Generate tiles for images > 4000px? 8000px?
5. **Generation timing**: On upload (async), or batch job later?
