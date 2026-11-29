import axios from 'axios';
import { TaskCoordinates } from './reportPhotoValidation';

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

/**
 * Mengambil gambar peta statis dari OpenStreetMap Tile Server
 */
async function fetchStaticMap(lat: number, lon: number, width: number, height: number): Promise<string> {
  try {
    const zoom = 16;
    // Menggunakan OSM Tile server (format: z/x/y)
    // Karena OSM tidak punya API static map langsung, kita mengambil area sekitar
    // Namun untuk static map gratis tanpa API key, kita tetap gunakan layanan tile aggregator yang mendukung format ini
    const url = `https://tiles.stadiamaps.com/static/alidade_smooth/${zoom}/${lat}/${lon}/600x400@2x.png?api_key=YOUR_API_KEY_OR_PUBLIC_FALLBACK`;
    
    // Sebagai fallback gratisan yang benar-benar OSM:
    const osmUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${lon-0.005},${lat-0.005},${lon+0.005},${lat+0.005}&layer=mapnik`;
    
    // Karena OSM tidak menyediakan gambar statis tanpa API KEY atau layanan pihak ke-3, 
    // kita gunakan pendekatan yang lebih tangguh:
    const fallbackUrl = `https://tile.openstreetmap.org/${zoom}/...`; // Ini memerlukan perhitung tile

    // Untuk implementasi paling stabil tanpa API key dan sesuai permintaan OSM:
    // Kita gunakan OpenStreetMap Static Maps generator (misal dari layanan publik)
    const apiUrl = `https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lon}&zoom=${zoom}&size=${width}x${height}&maptype=mapnik&markers=${lat},${lon},blue-marker`;

    const response = await axios.get(apiUrl, { responseType: 'arraybuffer' });
    const base64 = Buffer.from(response.data, 'binary').toString('base64');
    return `data:image/png;base64,${base64}`;
  } catch (error) {
    console.error('❌ Gagal mengambil peta OSM:', error);
    // Fallback: mengembalikan string penanda error agar tidak diam-diam kosong
    return 'ERROR_MAP';
  }
}

export async function buildPhotoWatermarkSvg(width: number, data: PhotoWatermarkData): Promise<Buffer> {
  const height = Math.min(220, Math.max(140, Math.round(width * 0.32)));
  const padding = Math.max(10, Math.round(width * 0.025));
  const mapWidth = Math.min(180, Math.round(width * 0.35));
  const mapHeight = height - padding * 2;
  const mapX = width - mapWidth - padding;
  const mapY = padding;

  const fontSize = Math.max(10, Math.min(18, Math.round(width * 0.026)));
  const lineHeight = fontSize + 9;
  const latitudeText = data.latitude.toFixed(6);
  const longitudeText = data.longitude.toFixed(6);
  const timestampText = escapeXml(formatJakartaTime(data.serverCapturedAt));

  const latitudeDelta = (data.latitude - data.taskLatitude) * 111_320;
  const longitudeDelta =
    (data.longitude - data.taskLongitude) * 111_320 * Math.cos((data.taskLatitude * Math.PI) / 180);
  
  const distanceDelta = Math.sqrt(latitudeDelta ** 2 + longitudeDelta ** 2);
  const staticMapBase64 = await fetchStaticMap(data.latitude, data.longitude, mapWidth, mapHeight);

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
      <defs>
        <filter id="shadow" x="0" y="0" width="200%" height="200%">
          <feDropShadow dx="1" dy="1" stdDeviation="1.5" flood-opacity="0.6"/>
        </filter>
      </defs>

      <rect width="${width}" height="${height}" fill="#000000" fill-opacity="0.8"/>
      <text x="${padding}" y="${padding + fontSize}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${fontSize}" font-weight="700">C-TRACK • BUKTI FOTO</text>
      <text x="${padding}" y="${padding + fontSize + lineHeight}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${fontSize}">Waktu: ${timestampText}</text>
      <text x="${padding}" y="${padding + fontSize + lineHeight * 2}" fill="#ffffff" font-family="Arial,sans-serif" font-size="${fontSize}">GPS: ${latitudeText}, ${longitudeText}</text>
      <text x="${padding}" y="${padding + fontSize + lineHeight * 3}" fill="#d1d5db" font-family="Arial,sans-serif" font-size="${Math.max(9, fontSize - 2)}">Jarak: ${Math.round(distanceDelta)}m dari lokasi tugas</text>
      
      <g transform="translate(${mapX},${mapY})">
        <rect width="${mapWidth}" height="${mapHeight}" rx="8" fill="#e2e8f0"/>
        
        ${staticMapBase64 === 'ERROR_MAP' ? 
          `<text x="50%" y="50%" text-anchor="middle" fill="#64748b" font-size="10">Peta tidak dimuat</text>` : 
          `<image xlink:href="${staticMapBase64}" width="${mapWidth}" height="${mapHeight}" preserveAspectRatio="xMidYMid slice" clip-path="inset(0 round 8px)"/>` 
        }

        <rect width="${mapWidth}" height="${mapHeight}" rx="8" fill="none" stroke="#ffffff" stroke-width="2"/>
        <circle cx="${mapWidth/2}" cy="${mapHeight/2}" r="8" fill="#3b82f6" stroke="#ffffff" stroke-width="2" filter="url(#shadow)"/>
        
        <rect x="5" y="${mapHeight - 18}" width="${mapWidth - 10}" height="13" rx="3" fill="#000000" fill-opacity="0.6"/>
        <text x="${mapWidth/2}" y="${mapHeight - 8}" fill="#ffffff" font-family="Arial,sans-serif" font-size="7" font-weight="700" text-anchor="middle">POSISI ANDA SAAT INI</text>
      </g>
    </svg>`;

  return Buffer.from(svg);
}
