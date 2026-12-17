import { Skia, drawImage, rect, rrect, paint, color, font, textAlign } from '@shopify/react-native-skia';
import * as FileSystem from 'expo-file-system';
import { MAP_CONFIG } from '@/config/api.config';

interface WatermarkData {
  uri: string;
  latitude: number;
  longitude: number;
  capturedAt: string;
}

/**
 * Memproses foto dengan "membakar" (burn) watermark ke dalamnya menggunakan Skia.
 * Hasilnya adalah string Base64 yang sudah ada watermark-nya.
 */
export async function processImageWithWatermark(data: WatermarkData): Promise<string> {
  const { uri, latitude, longitude, capturedAt } = data;

  // 1. Load gambar asli
  const imageBytes = await FileSystem.readAsBinaryStringAsync(uri, { encoding: 'base64' });
  const skImage = Skia.Image.MakeFromEncoded(Skia.Data.fromBase64(imageBytes));
  
  if (!skImage) throw new Error("Gagal memuat gambar untuk watermark");

  const width = skImage.width();
  const height = skImage.height();
  
  // 2. Buat Offscreen Canvas
  const surface = Skia.Surface.MakeOffscreen(width, height);
  if (!surface) throw new Error("Gagal membuat surface Skia");
  const canvas = surface.getCanvas();

  // 3. Gambar foto asli
  canvas.drawImage(skImage, 0, 0);

  // 4. Gambar Background Watermark (Hitam Transparan di bawah)
  const watermarkHeight = Math.round(height * 0.15);
  const paintBg = Skia.Paint();
  paintBg.setColor(Skia.Color('rgba(0, 0, 0, 0.7)'));
  canvas.drawRect(Skia.XYWHRect(0, height - watermarkHeight, width, watermarkHeight), paintBg);

  // 5. Setup Font
  const fontSize = Math.round(width * 0.025);
  // Menggunakan font sistem (Arial/Helvetica/Roboto)
  const fontObj = Skia.Font(null, fontSize);

  // 6. Gambar Teks (Kuning Emas)
  const paintText = Skia.Paint();
  paintText.setColor(Skia.Color('#FFD700'));
  
  const padding = Math.round(width * 0.02);
  const textX = width - padding;
  let textY = height - watermarkHeight + padding + fontSize;

  const timestamp = new Date(capturedAt).toLocaleString('id-ID');
  
  // Fungsi helper gambar teks rata kanan
  const drawTextRight = (text: string, y: number) => {
    const textWidth = fontObj.getTextWidth(text);
    canvas.drawText(text, textX - textWidth, y, paintText, fontObj);
  };

  drawTextRight(timestamp, textY);
  textY += fontSize * 1.5;
  drawTextRight(`GPS: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`, textY);
  textY += fontSize * 1.5;
  drawTextRight(`C-TRACK MOBILE BUKTI ASLI`, textY);

  // 7. Selesai & Export ke Base64
  const snapshot = surface.makeImageSnapshot();
  const base64 = snapshot.encodeToBase64(Skia.ImageFormat.JPEG, 80);

  return base64;
}
