import { MAP_CONFIG } from '@/config/api.config';

export const OSM_TILE_USER_AGENT = 'C-Track/1.2.0 (mobile)';
export const OSM_DEFAULT_ZOOM = 16;

const MAX_MERCATOR_LATITUDE = 85.05112878;

export interface OsmTileDescriptor {
  key: string;
  url: string;
  left: number;
  top: number;
  size: number;
}

export interface OsmMiniMapLayout {
  tiles: OsmTileDescriptor[];
  gridLeft: number;
  gridTop: number;
  gridSize: number;
}

export interface OsmMiniMapOptions {
  latitude: number;
  longitude: number;
  width: number;
  height: number;
  zoom?: number;
  tileSize?: number;
  tileUrlTemplate?: string;
}

function clampLatitude(latitude: number): number {
  return Math.min(MAX_MERCATOR_LATITUDE, Math.max(-MAX_MERCATOR_LATITUDE, latitude));
}

function normalizeLongitude(longitude: number): number {
  const wrapped = ((((longitude + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 && longitude > 0 ? 180 : wrapped;
}

/**
 * Computes a 2x2 OpenStreetMap tile grid positioned so that the given
 * coordinate sits at the exact center of a `width x height` viewport.
 */
export function buildOsmMiniMapLayout({
  latitude,
  longitude,
  width,
  height,
  zoom = OSM_DEFAULT_ZOOM,
  tileSize,
  tileUrlTemplate = MAP_CONFIG.MAP_TILE_URL,
}: OsmMiniMapOptions): OsmMiniMapLayout {
  const safeZoom = Math.min(19, Math.max(0, Math.round(zoom)));
  const resolvedTileSize = tileSize ?? Math.max(256, Math.ceil(Math.max(width, height)));
  const n = 2 ** safeZoom;

  const lat = clampLatitude(latitude);
  const lon = normalizeLongitude(longitude);
  const latRad = (lat * Math.PI) / 180;

  const xFloat = ((lon + 180) / 360) * n;
  const yFloat =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

  const centerTileX = Math.floor(xFloat);
  const centerTileY = Math.min(n - 1, Math.max(0, Math.floor(yFloat)));
  const fracX = xFloat - centerTileX;
  const fracY = yFloat - centerTileY;

  const startTileX = fracX < 0.5 ? centerTileX - 1 : centerTileX;
  const startTileY = fracY < 0.5 ? centerTileY - 1 : centerTileY;

  const pointX = (xFloat - startTileX) * resolvedTileSize;
  const pointY = (yFloat - startTileY) * resolvedTileSize;

  const tiles: OsmTileDescriptor[] = [];
  for (let dy = 0; dy <= 1; dy += 1) {
    for (let dx = 0; dx <= 1; dx += 1) {
      const tileX = (((startTileX + dx) % n) + n) % n;
      const tileY = Math.min(n - 1, Math.max(0, startTileY + dy));
      const url = tileUrlTemplate
        .replace('{z}', String(safeZoom))
        .replace('{x}', String(tileX))
        .replace('{y}', String(tileY));

      tiles.push({
        key: `${safeZoom}-${tileX}-${tileY}-${dx}-${dy}`,
        url,
        left: dx * resolvedTileSize,
        top: dy * resolvedTileSize,
        size: resolvedTileSize,
      });
    }
  }

  return {
    tiles,
    gridLeft: width / 2 - pointX,
    gridTop: height / 2 - pointY,
    gridSize: resolvedTileSize * 2,
  };
}

/**
 * Fallback static OSM map URL matching the backend watermark generator.
 */
export function buildOsmStaticMapUrl(
  latitude: number,
  longitude: number,
  width: number,
  height: number,
  zoom = OSM_DEFAULT_ZOOM,
): string {
  const safeZoom = Math.min(19, Math.max(0, Math.round(zoom)));
  const w = Math.max(64, Math.round(width));
  const h = Math.max(64, Math.round(height));
  return `https://staticmap.openstreetmap.de/staticmap.php?center=${latitude},${longitude}&zoom=${safeZoom}&size=${w}x${h}&maptype=mapnik`;
}

export function distanceInMeters(
  latitude: number,
  longitude: number,
  targetLatitude: number,
  targetLongitude: number,
): number {
  const earthRadiusMeters = 6_371_000;
  const latitudeDelta = ((targetLatitude - latitude) * Math.PI) / 180;
  const longitudeDelta = ((targetLongitude - longitude) * Math.PI) / 180;
  const latitudeFrom = (latitude * Math.PI) / 180;
  const latitudeTo = (targetLatitude * Math.PI) / 180;
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitudeFrom) * Math.cos(latitudeTo) * Math.sin(longitudeDelta / 2) ** 2;

  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}
