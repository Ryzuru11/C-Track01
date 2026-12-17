import { describe, expect, it } from 'vitest';
import {
  buildOsmMiniMapLayout,
  buildOsmStaticMapUrl,
  distanceInMeters,
} from '../../utils/osmMiniMap';

describe('osmMiniMap', () => {
  it('builds a 2x2 tile grid that completely covers the viewport around Jakarta', () => {
    const width = 56;
    const height = 54;
    const layout = buildOsmMiniMapLayout({
      latitude: -6.1944,
      longitude: 106.8229,
      width,
      height,
    });

    expect(layout.tiles).toHaveLength(4);
    expect(layout.gridLeft).toBeLessThanOrEqual(0);
    expect(layout.gridTop).toBeLessThanOrEqual(0);
    expect(layout.gridLeft + layout.gridSize).toBeGreaterThanOrEqual(width);
    expect(layout.gridTop + layout.gridSize).toBeGreaterThanOrEqual(height);

    for (const tile of layout.tiles) {
      expect(tile.url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/16\/\d+\/\d+\.png$/);
    }
  });

  it('keeps the viewport fully covered when coordinates sit on tile boundaries', () => {
    const width = 112;
    const height = 86;
    // Zoom 16, equator + prime meridian sits right on a tile corner (0.5, 0.5 in normalized space)
    const layout = buildOsmMiniMapLayout({
      latitude: 0,
      longitude: 0,
      width,
      height,
      zoom: 16,
    });

    expect(layout.gridLeft).toBeLessThanOrEqual(0);
    expect(layout.gridTop).toBeLessThanOrEqual(0);
    expect(layout.gridLeft + layout.gridSize).toBeGreaterThanOrEqual(width);
    expect(layout.gridTop + layout.gridSize).toBeGreaterThanOrEqual(height);
  });

  it('clamps extreme latitudes and wraps antimeridian longitudes safely', () => {
    const layout = buildOsmMiniMapLayout({
      latitude: 90,
      longitude: 185,
      width: 60,
      height: 60,
      zoom: 16,
    });

    expect(Number.isFinite(layout.gridLeft)).toBe(true);
    expect(Number.isFinite(layout.gridTop)).toBe(true);
    expect(layout.tiles).toHaveLength(4);
    for (const tile of layout.tiles) {
      expect(tile.url).not.toContain('NaN');
    }
  });

  it('builds the staticmap fallback URL with expected parameters', () => {
    const url = buildOsmStaticMapUrl(-6.2, 106.8, 112, 108, 16);
    expect(url).toBe(
      'https://staticmap.openstreetmap.de/staticmap.php?center=-6.2,106.8&zoom=16&size=112x108&maptype=mapnik',
    );
  });

  it('calculates haversine distance accurately', () => {
    expect(distanceInMeters(-6.2, 106.8, -6.2, 106.8)).toBe(0);
    const meters = distanceInMeters(-6.2, 106.8, -6.2009, 106.8);
    expect(meters).toBeGreaterThan(95);
    expect(meters).toBeLessThan(105);
  });
});
