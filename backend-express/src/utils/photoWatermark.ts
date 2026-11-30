import axios from 'axios';
import sharp from 'sharp';
import { TaskCoordinates } from './reportPhotoValidation';

const TILE_SIZE = 256;
const TILE_ZOOM = 16;
const TILE_CACHE_LIMIT = 256;

interface CachedTile {
  image: Buffer;
  expiresAt: number;
}

const tileCache = new Map<string, CachedTile>();
const tileRequests = new Map<string, Promise<Buffer>>();

export interface PhotoWatermarkData extends TaskCoordinates {
  taskLatitude: number;
  taskLongitude: number;
  serverCapturedAt: Date;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatJakartaTime(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

function projectToWorldPixels(latitude: number, longitude: number, zoom: number) {
  // OpenStreetMap XYZ tiles use Web Mercator world-pixel coordinates.
  const maxLatitude = 85.05112878;
  const boundedLatitude = Math.max(-maxLatitude, Math.min(maxLatitude, latitude));
  const scale = TILE_SIZE * 2 ** zoom;
  const latitudeRadians = (boundedLatitude * Math.PI) / 180;

  return {
    x: ((longitude + 180) / 360) * scale,
    y: ((1 - Math.asinh(Math.tan(latitudeRadians)) / Math.PI) / 2) * scale,
  };
}

async function fetchOsmTile(zoom: number, x: number, y: number): Promise<Buffer> {
  const tileCount = 2 ** zoom;
  const wrappedX = ((x % tileCount) + tileCount) % tileCount;
  const boundedY = Math.max(0, Math.min(tileCount - 1, y));
  const key = `${zoom}/${wrappedX}/${boundedY}`;
  const cached = tileCache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.image;
  }
  if (cached) {
    tileCache.delete(key);
  }

  const pendingRequest = tileRequests.get(key);
  if (pendingRequest) {
    return pendingRequest;
  }

  const request = axios.get(
    `https://tile.openstreetmap.org/${key}.png`,
    {
      responseType: 'arraybuffer',
      timeout: 10000,
      headers: { 'User-Agent': 'C-Track/1.0 (report photo watermark)' },
    },
  ).then(async (response) => {
    const image = Buffer.from(response.data);
    const metadata = await sharp(image).metadata();
    if (metadata.width !== TILE_SIZE || metadata.height !== TILE_SIZE) {
      throw new Error('OpenStreetMap returned an invalid tile image');
    }

    const cacheControl = String(response.headers['cache-control'] ?? '');
    const maxAge = Number(/max-age=(\d+)/i.exec(cacheControl)?.[1] ?? 0);
    if (maxAge > 0) {
      tileCache.set(key, { image, expiresAt: Date.now() + maxAge * 1000 });
      while (tileCache.size > TILE_CACHE_LIMIT) {
        const oldestKey = tileCache.keys().next().value;
        if (oldestKey === undefined) break;
        tileCache.delete(oldestKey);
      }
    }

    return image;
  }).finally(() => {
    tileRequests.delete(key);
  });

  tileRequests.set(key, request);
  return request;
}

async function fetchOsmMap(latitude: number, longitude: number, size: number): Promise<string> {
  try {
    const center = projectToWorldPixels(latitude, longitude, TILE_ZOOM);
    const centerTileX = Math.floor(center.x / TILE_SIZE);
    const centerTileY = Math.floor(center.y / TILE_SIZE);
    const composites = await Promise.all(
      [-1, 0, 1].flatMap((offsetY) =>
        [-1, 0, 1].map(async (offsetX) => ({
          input: await fetchOsmTile(TILE_ZOOM, centerTileX + offsetX, centerTileY + offsetY),
          left: (offsetX + 1) * TILE_SIZE,
          top: (offsetY + 1) * TILE_SIZE,
        })),
      ),
    );
    const mosaic = await sharp({
      create: {
        width: TILE_SIZE * 3,
        height: TILE_SIZE * 3,
        channels: 3,
        background: '#e2e8f0',
      },
    }).composite(composites).png().toBuffer();

    const centerX = center.x - (centerTileX - 1) * TILE_SIZE;
    const centerY = center.y - (centerTileY - 1) * TILE_SIZE;
    const left = Math.round(centerX - size / 2);
    const top = Math.round(centerY - size / 2);
    const image = await sharp(mosaic)
      .extract({ left, top, width: size, height: size })
      .png()
      .toBuffer();

    return `data:image/png;base64,${image.toString('base64')}`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`❌ Gagal mengambil peta OpenStreetMap: ${message}`);
    return 'ERROR_MAP';
  }
}

export async function buildPhotoWatermarkSvg(width: number, data: PhotoWatermarkData): Promise<Buffer> {
  const padding = Math.max(10, Math.round(width * 0.025));
  const mapSize = Math.min(300, Math.round(width * 0.42));
  const bandHeight = Math.min(180, Math.max(150, Math.round(width * 0.18)));
  const mapOverlap = Math.min(20, padding);
  const height = mapSize + bandHeight - mapOverlap;
  const mapX = width - mapSize - padding;
  const bandY = height - bandHeight;

  const fontSize = Math.max(10, Math.min(18, Math.round(width * 0.026)));
  const lineHeight = fontSize + 9;
  const latitudeText = data.latitude.toFixed(6);
  const longitudeText = data.longitude.toFixed(6);
  const timestampText = escapeXml(formatJakartaTime(data.serverCapturedAt));

  const latitudeDelta = (data.latitude - data.taskLatitude) * 111_320;
  const longitudeDelta =
    (data.longitude - data.taskLongitude) * 111_320 * Math.cos((data.taskLatitude * Math.PI) / 180);
  
  const distanceDelta = Math.sqrt(latitudeDelta ** 2 + longitudeDelta ** 2);
  const staticMapBase64 = await fetchOsmMap(data.latitude, data.longitude, mapSize);
  const userPoint = projectToWorldPixels(data.latitude, data.longitude, TILE_ZOOM);
  const taskPoint = projectToWorldPixels(data.taskLatitude, data.taskLongitude, TILE_ZOOM);
  const taskMapX = mapSize / 2 + taskPoint.x - userPoint.x;
  const taskMapY = mapSize / 2 + taskPoint.y - userPoint.y;
  const attributionFontSize = Math.max(6, Math.min(8, Math.round(mapSize * 0.025)));

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
      <defs>
        <filter id="shadow" x="0" y="0" width="200%" height="200%">
          <feDropShadow dx="1" dy="1" stdDeviation="1.5" flood-opacity="0.6"/>
        </filter>
        <clipPath id="mapClip">
          <rect width="${mapSize}" height="${mapSize}" rx="10"/>
        </clipPath>
      </defs>

      <rect y="${bandY}" width="${width}" height="${bandHeight}" fill="#000000" fill-opacity="0.8"/>
      <text x="${padding}" y="${bandY + padding + fontSize}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${fontSize}" font-weight="700">C-TRACK • BUKTI FOTO</text>
      <text x="${padding}" y="${bandY + padding + fontSize + lineHeight}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${fontSize}">Waktu: ${timestampText}</text>
      <text x="${padding}" y="${bandY + padding + fontSize + lineHeight * 2}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${fontSize}">GPS: ${latitudeText}, ${longitudeText}</text>
      <text x="${padding}" y="${bandY + padding + fontSize + lineHeight * 3}" fill="#d1d5db" font-family="Arial,sans-serif" font-size="${Math.max(9, fontSize - 2)}">Jarak: ${Math.round(distanceDelta)}m dari lokasi tugas</text>
      
      <g transform="translate(${mapX},0)">
        <rect width="${mapSize}" height="${mapSize}" rx="10" fill="#e2e8f0"/>
        
        ${staticMapBase64 === 'ERROR_MAP' ? 
          `<text x="${mapSize / 2}" y="${mapSize / 2}" text-anchor="middle" fill="#334155" font-size="12">Peta tidak tersedia</text>` :
          `<image xlink:href="${staticMapBase64}" width="${mapSize}" height="${mapSize}" preserveAspectRatio="xMidYMid meet" clip-path="url(#mapClip)"/>`
        }

        <circle cx="${taskMapX}" cy="${taskMapY}" r="10" fill="none" stroke="#dc2626" stroke-width="3" filter="url(#shadow)"/>
        <circle cx="${mapSize / 2}" cy="${mapSize / 2}" r="7" fill="#2563eb" stroke="#ffffff" stroke-width="2" filter="url(#shadow)"/>
        
        <rect x="6" y="${mapSize - 21}" width="${mapSize - 12}" height="15" rx="3" fill="#000000" fill-opacity="0.65"/>
        <text x="${mapSize / 2}" y="${mapSize - 10}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${attributionFontSize}" text-anchor="middle">© OpenStreetMap contributors</text>
        <rect width="${mapSize}" height="${mapSize}" rx="10" fill="none" stroke="#ffffff" stroke-width="2"/>
      </g>
    </svg>`;

  return Buffer.from(svg);
}
