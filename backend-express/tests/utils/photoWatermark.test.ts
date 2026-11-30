import { beforeEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));
vi.mock('axios', () => ({ default: { get: mockGet } }));

import { buildPhotoWatermarkSvg } from '../../src/utils/photoWatermark';

beforeEach(async () => {
  const tile = await sharp({
    create: {
      width: 256,
      height: 256,
      channels: 3,
      background: '#dce6f0',
    },
  }).png().toBuffer();
  mockGet.mockResolvedValue({
    data: tile,
    headers: { 'cache-control': 'max-age=3600' },
  });
});

describe('buildPhotoWatermarkSvg', () => {
  it('renders a square OSM map inset with attribution on a typical phone photo', async () => {
    const svg = await buildPhotoWatermarkSvg(720, {
      latitude: -7.76,
      longitude: 110.37,
      taskLatitude: -7.76,
      taskLongitude: 110.37,
      serverCapturedAt: new Date('2026-11-30T00:00:00.000Z'),
    });

    expect(mockGet).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/tile\.openstreetmap\.org\/16\/\d+\/\d+\.png$/),
      expect.objectContaining({
        responseType: 'arraybuffer',
        headers: { 'User-Agent': 'C-Track/1.0 (report photo watermark)' },
      }),
    );
    const markup = svg.toString();
    expect(markup).toContain('width="300" height="300"');
    expect(markup).toContain('stroke="#dc2626"');
    expect(markup).toContain('fill="#2563eb"');
    expect(markup).toContain('© OpenStreetMap contributors');
    expect(await sharp(svg).metadata()).toMatchObject({ width: 720, height: 432 });
  });

  it('labels the map when OpenStreetMap tiles cannot be loaded', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockGet.mockRejectedValueOnce(new Error('tile service unavailable'));

    const svg = await buildPhotoWatermarkSvg(720, {
      latitude: 40.7128,
      longitude: -74.006,
      taskLatitude: 40.7128,
      taskLongitude: -74.006,
      serverCapturedAt: new Date('2026-11-30T00:00:00.000Z'),
    });

    expect(svg.toString()).toContain('Peta tidak tersedia');
    expect(errorLog).toHaveBeenCalledWith(expect.stringContaining('Gagal mengambil peta OpenStreetMap'));
    errorLog.mockRestore();
  });
});
