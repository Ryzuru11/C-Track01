import React, { useMemo, useState, useEffect } from 'react';
import { Image, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import {
  buildOsmMiniMapLayout,
  buildOsmStaticMapUrl,
  distanceInMeters,
  OSM_TILE_USER_AGENT,
} from '@/utils/osmMiniMap';

export interface PhotoWatermarkOverlayProps {
  capturedAt: string;
  latitude: number;
  longitude: number;
  taskLatitude?: number;
  taskLongitude?: number;
  variant?: 'thumbnail' | 'viewer';
  style?: StyleProp<ViewStyle>;
}

type MiniMapMode = 'tiles' | 'static' | 'error';

function formatWatermarkTime(capturedAt: string): string {
  const date = new Date(capturedAt);
  if (Number.isNaN(date.getTime())) {
    return capturedAt;
  }

  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(date);
  } catch {
    return date.toLocaleString('id-ID');
  }
}

/**
 * Renders the client-side watermark preview (metadata + live OpenStreetMap mini-map)
 * on captured photos before they are submitted to the backend.
 */
export function PhotoWatermarkOverlay({
  capturedAt,
  latitude,
  longitude,
  taskLatitude,
  taskLongitude,
  variant = 'thumbnail',
  style,
}: PhotoWatermarkOverlayProps) {
  const isViewer = variant === 'viewer';
  const mapWidth = isViewer ? 120 : 70;
  const mapHeight = isViewer ? 120 : 70;

  const coordKey = `${latitude},${longitude}`;
  const [mapState, setMapState] = useState<{ coordKey: string; mode: MiniMapMode }>({
    coordKey,
    mode: 'tiles',
  });

  // Reset map state when coordinates change to avoid showing old map
  useEffect(() => {
    setMapState({ coordKey, mode: 'tiles' });
  }, [coordKey]);

  const mapMode: MiniMapMode = mapState.coordKey === coordKey ? mapState.mode : 'tiles';

  const tileLayout = useMemo(
    () =>
      buildOsmMiniMapLayout({
        latitude,
        longitude,
        width: mapWidth,
        height: mapHeight,
      }),
    [latitude, longitude, mapWidth, mapHeight],
  );

  const staticFallbackUrl = useMemo(
    () => buildOsmStaticMapUrl(latitude, longitude, mapWidth * 2, mapHeight * 2),
    [latitude, longitude, mapWidth, mapHeight],
  );

  const hasTaskCoords = Number.isFinite(taskLatitude) && Number.isFinite(taskLongitude);
  const distanceMeters = hasTaskCoords
    ? Math.round(distanceInMeters(latitude, longitude, taskLatitude!, taskLongitude!))
    : null;

  const timestampText = formatWatermarkTime(capturedAt);
  const latitudeText = latitude.toFixed(6);
  const longitudeText = longitude.toFixed(6);

  return (
    <View
      pointerEvents="none"
      style={[styles.container, isViewer ? styles.containerViewer : styles.containerThumbnail, style]}
    >
      <View
        style={[
          styles.miniMapBox,
          {
            width: mapWidth,
            height: mapHeight,
            borderRadius: 4,
            borderWidth: 1,
          },
        ]}
      >
        {mapMode === 'tiles' && (
          <View
            style={[
              styles.tileGrid,
              {
                left: tileLayout.gridLeft,
                top: tileLayout.gridTop,
                width: tileLayout.gridSize,
                height: tileLayout.gridSize,
              },
            ]}
          >
            {tileLayout.tiles.map((tile) => (
              <Image
                key={tile.key}
                source={{
                  uri: tile.url,
                  headers: { 'User-Agent': OSM_TILE_USER_AGENT },
                }}
                style={{
                  position: 'absolute',
                  left: tile.left,
                  top: tile.top,
                  width: tile.size,
                  height: tile.size,
                }}
                resizeMode="cover"
                onError={() => setMapState({ coordKey, mode: 'static' })}
              />
            ))}
          </View>
        )}

        {mapMode === 'static' && (
          <Image
            source={{
              uri: `${staticFallbackUrl}&markers=${latitude},${longitude},red-marker`,
              headers: { 'User-Agent': OSM_TILE_USER_AGENT },
            }}
            style={{ width: mapWidth, height: mapHeight }}
            resizeMode="cover"
            onError={() => setMapState({ coordKey, mode: 'error' })}
          />
        )}

        {mapMode === 'error' && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>Peta tidak dimuat</Text>
          </View>
        )}

        <View style={styles.centerPinWrapper}>
          <Image 
            source={require('@/assets/images/pointer-icon.png')} 
            style={[styles.centerPinIcon, isViewer ? { width: 24, height: 24 } : { width: 16, height: 16 }]}
            resizeMode="contain"
          />
        </View>

        <View style={styles.googleBranding}>
          <Text style={styles.googleText}>Google</Text>
        </View>
      </View>

      <View style={styles.textColumn}>
        <Text style={[styles.detail, isViewer ? styles.detailViewer : styles.detailThumbnail]}>
          {timestampText}
        </Text>
        <Text style={[styles.detail, isViewer ? styles.detailViewer : styles.detailThumbnail]}>
          {latitudeText}, {longitudeText}
        </Text>
        <Text style={[styles.detail, isViewer ? styles.detailViewer : styles.detailThumbnail]}>
          Altitude: 0.0msnm
        </Text>
        <Text style={[styles.detail, isViewer ? styles.detailViewer : styles.detailThumbnail]}>
          Speed: 0.0km/h
        </Text>
        {distanceMeters !== null && (
          <Text style={[styles.detail, isViewer ? styles.detailViewer : styles.detailThumbnail, { fontWeight: '700' }]}>
            Jarak: {distanceMeters}m dari lokasi
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 10,
  },
  containerThumbnail: {
    gap: 8,
  },
  containerViewer: {
    gap: 12,
    padding: 15,
  },
  textColumn: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  detail: {
    color: '#FFD700', // Gold/Yellow color like in the image
    textShadowColor: 'rgba(0, 0, 0, 0.9)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
    textAlign: 'right',
    fontWeight: '500',
  },
  detailThumbnail: {
    fontSize: 9,
    lineHeight: 12,
  },
  detailViewer: {
    fontSize: 13,
    lineHeight: 18,
  },
  miniMapBox: {
    overflow: 'hidden',
    backgroundColor: '#e2e8f0',
    borderColor: 'rgba(255, 255, 255, 0.8)',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tileGrid: {
    position: 'absolute',
  },
  errorContainer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  errorText: {
    color: '#64748b',
    fontSize: 8,
    textAlign: 'center',
  },
  centerPinWrapper: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  centerPinIcon: {
    tintColor: '#FF0000', // Red marker like Google Maps
  },
  googleBranding: {
    position: 'absolute',
    bottom: 2,
    left: 4,
    zIndex: 5,
  },
  googleText: {
    color: '#4285F4',
    fontSize: 8,
    fontWeight: 'bold',
    opacity: 0.8,
  },
});
