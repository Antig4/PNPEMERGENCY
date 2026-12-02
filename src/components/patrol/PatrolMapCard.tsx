import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Linking,
  Platform,
  Image,
  Dimensions,
} from 'react-native';
import {
  Navigation,
  MapPin,
  Shield,
  ExternalLink,
  CheckCircle2,
  Target,
  Plus,
  Minus,
  Maximize2,
  Compass,
} from 'lucide-react-native';
import { formatCoordinates } from '../../utils/formatters';

export interface PatrolMapCardProps {
  officerLat?: number | null;
  officerLng?: number | null;
  incidentLat: number;
  incidentLng: number;
  distanceKm?: number;
  incidentAddress?: string;
  incidentRef?: string;
  emergencyType?: string;
  incidentStatus?: string;
  officerName?: string;
  patrolUnitName?: string;
  patrolStatus?: string;
  isOnScene?: boolean;
  onNavigatePress?: () => void;
}

const TILE_SIZE = 256;
const MAP_HEIGHT = 220;

// Slippy map projection formulas (EPSG:3857)
function latLngToTilePoint(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

export const PatrolMapCard: React.FC<PatrolMapCardProps> = ({
  officerLat,
  officerLng,
  incidentLat,
  incidentLng,
  distanceKm = 0.8,
  incidentAddress = 'Butuan City Incident Target',
  incidentRef = 'INCIDENT',
  emergencyType = 'EMERGENCY',
  incidentStatus = 'ACTIVE',
  officerName,
  patrolUnitName = 'Patrol Unit',
  patrolStatus,
  isOnScene = false,
  onNavigatePress,
}) => {
  const [zoom, setZoom] = useState<number>(15);
  const screenWidth = Dimensions.get('window').width - 32;

  const safeIncidentLat = Number(incidentLat);
  const safeIncidentLng = Number(incidentLng);
  const safeOfficerLat = officerLat !== undefined && officerLat !== null ? Number(officerLat) : undefined;
  const safeOfficerLng = officerLng !== undefined && officerLng !== null ? Number(officerLng) : undefined;

  // Effective patrol location: when on scene, snap directly to incident coords
  const effectiveOfficerLat = isOnScene ? safeIncidentLat : (safeOfficerLat ?? safeIncidentLat - 0.003);
  const effectiveOfficerLng = isOnScene ? safeIncidentLng : (safeOfficerLng ?? safeIncidentLng - 0.003);

  // Map center
  const centerLat = isOnScene ? safeIncidentLat : (effectiveOfficerLat + safeIncidentLat) / 2;
  const centerLng = isOnScene ? safeIncidentLng : (effectiveOfficerLng + safeIncidentLng) / 2;

  // Calculate 3x3 tile grid
  const tiles = useMemo(() => {
    const centerPoint = latLngToTilePoint(centerLat, centerLng, zoom);
    const centerTileX = Math.floor(centerPoint.x);
    const centerTileY = Math.floor(centerPoint.y);

    const tileList = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = centerTileX + dx;
        const ty = centerTileY + dy;
        tileList.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${tx}`,
          pixelX: (tx - centerPoint.x) * TILE_SIZE + screenWidth / 2,
          pixelY: (ty - centerPoint.y) * TILE_SIZE + MAP_HEIGHT / 2,
        });
      }
    }
    return tileList;
  }, [centerLat, centerLng, zoom, screenWidth]);

  // Marker pixel positions relative to map container center
  const centerPoint = latLngToTilePoint(centerLat, centerLng, zoom);
  const incidentPoint = latLngToTilePoint(incidentLat, incidentLng, zoom);
  const officerPoint = latLngToTilePoint(effectiveOfficerLat, effectiveOfficerLng, zoom);

  const incidentPxX = (incidentPoint.x - centerPoint.x) * TILE_SIZE + screenWidth / 2;
  const incidentPxY = (incidentPoint.y - centerPoint.y) * TILE_SIZE + MAP_HEIGHT / 2;

  const officerPxX = (officerPoint.x - centerPoint.x) * TILE_SIZE + screenWidth / 2;
  const officerPxY = (officerPoint.y - centerPoint.y) * TILE_SIZE + MAP_HEIGHT / 2;

  const handleOpenExternalMap = () => {
    const url = Platform.select({
      ios: `maps:0,0?q=${incidentLat},${incidentLng}`,
      android: `geo:${incidentLat},${incidentLng}?q=${incidentLat},${incidentLng}(Exact Incident Location)`,
      default: `https://www.google.com/maps/dir/?api=1&origin=${effectiveOfficerLat},${effectiveOfficerLng}&destination=${incidentLat},${incidentLng}&travelmode=driving`,
    });
    if (url) Linking.openURL(url);
  };

  return (
    <View style={[styles.card, isOnScene && styles.cardOnScene]}>
      {/* Real Map Viewport Container */}
      <View style={styles.mapViewport}>
        {/* Render 3x3 Real Map Tiles (OpenStreetMap / CartoDB Voyager) */}
        {tiles.map((t) => (
          <Image
            key={t.key}
            source={{ uri: t.url }}
            style={[
              styles.tileImage,
              {
                left: t.pixelX,
                top: t.pixelY,
              },
            ]}
            resizeMode="cover"
          />
        ))}

        {/* Live GIS Badge Overlay */}
        <View style={styles.liveBadge}>
          <Compass color="#10B981" size={13} />
          <Text style={styles.liveBadgeText}>LIVE GIS MAP</Text>
        </View>

        {/* Zoom Controls Overlay */}
        <View style={styles.zoomControls}>
          <TouchableOpacity
            style={styles.zoomBtn}
            onPress={() => setZoom((z) => Math.min(18, z + 1))}
          >
            <Plus color="#FFFFFF" size={16} />
          </TouchableOpacity>
          <View style={styles.zoomDivider} />
          <TouchableOpacity
            style={styles.zoomBtn}
            onPress={() => setZoom((z) => Math.max(13, z - 1))}
          >
            <Minus color="#FFFFFF" size={16} />
          </TouchableOpacity>
        </View>

        {/* Route Connecting Line (when not on scene) */}
        {!isOnScene && (
          <View
            style={[
              styles.routeLine,
              {
                left: Math.min(officerPxX, incidentPxX) + 12,
                top: Math.min(officerPxY, incidentPxY) + 12,
                width: Math.max(20, Math.abs(incidentPxX - officerPxX)),
                height: Math.max(4, Math.abs(incidentPxY - officerPxY)),
              },
            ]}
          >
            <View style={styles.routeDistanceBadge}>
              <Navigation color="#38BDF8" size={11} />
              <Text style={styles.routeDistanceText}>{distanceKm} km</Text>
            </View>
          </View>
        )}

        {/* Incident Marker Pin */}
        <View
          style={[
            styles.incidentMarker,
            {
              left: incidentPxX - 16,
              top: incidentPxY - 32,
            },
          ]}
        >
          <View style={[styles.pinCircle, isOnScene && styles.pinCircleOnScene]}>
            <MapPin color="#FFFFFF" size={18} />
          </View>
          <View style={[styles.pinLabel, isOnScene && styles.pinLabelOnScene]}>
            <Text style={styles.pinLabelText}>
              {isOnScene ? 'EXACT SCENE' : 'INCIDENT'}
            </Text>
          </View>
        </View>

        {/* Patrol Officer Marker Pin (when en route) */}
        {!isOnScene && (
          <View
            style={[
              styles.officerMarker,
              {
                left: officerPxX - 16,
                top: officerPxY - 32,
              },
            ]}
          >
            <View style={styles.officerPinCircle}>
              <Shield color="#FFFFFF" size={16} />
            </View>
            <View style={styles.officerPinLabel}>
              <Text style={styles.officerPinText}>{patrolUnitName}</Text>
            </View>
          </View>
        )}

        {/* On Scene Glowing Indicator */}
        {isOnScene && (
          <View style={styles.onSceneBannerTop}>
            <CheckCircle2 color="#10B981" size={14} />
            <Text style={styles.onSceneBannerText}>PATROL UNIT ON SCENE • GPS LOCKED</Text>
          </View>
        )}
      </View>

      {/* Map Info & Navigation Footer */}
      <View style={styles.mapInfoFooter}>
        <View style={styles.coordCol}>
          <Text style={styles.coordLabel}>
            {isOnScene ? 'EXACT INCIDENT GPS POSITION' : 'TARGET GPS COORDINATES'}
          </Text>
          <Text style={[styles.coordValue, isOnScene && styles.coordValueOnScene]}>
            {formatCoordinates(incidentLat, incidentLng)}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.btnNavigate, isOnScene && styles.btnNavigateOnScene]}
          onPress={onNavigatePress || handleOpenExternalMap}
        >
          {isOnScene ? (
            <>
              <ExternalLink color="#000000" size={16} />
              <Text style={styles.btnNavigateTextOnScene}>OPEN EXACT MAP</Text>
            </>
          ) : (
            <>
              <Navigation color="#FFFFFF" size={16} />
              <Text style={styles.btnNavigateText}>NAVIGATE</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0F172A',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#334155',
    overflow: 'hidden',
    marginVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  cardOnScene: {
    borderColor: '#10B981',
    borderWidth: 2,
  },
  mapViewport: {
    height: MAP_HEIGHT,
    backgroundColor: '#1E293B',
    position: 'relative',
    overflow: 'hidden',
  },
  tileImage: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  liveBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  liveBadgeText: {
    color: '#10B981',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  zoomControls: {
    position: 'absolute',
    right: 10,
    top: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    overflow: 'hidden',
  },
  zoomBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomDivider: {
    height: 1,
    backgroundColor: '#334155',
  },
  routeLine: {
    position: 'absolute',
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderColor: '#38BDF8',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeDistanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0F172A',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#38BDF8',
  },
  routeDistanceText: {
    color: '#38BDF8',
    fontSize: 9,
    fontWeight: '900',
  },
  incidentMarker: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 10,
  },
  pinCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 5,
  },
  pinCircleOnScene: {
    backgroundColor: '#10B981',
  },
  pinLabel: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 2,
  },
  pinLabelOnScene: {
    backgroundColor: '#10B981',
  },
  pinLabelText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  officerMarker: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 10,
  },
  officerPinCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2563EB',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 5,
  },
  officerPinLabel: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 2,
  },
  officerPinText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  onSceneBannerTop: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(5, 46, 22, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  onSceneBannerText: {
    color: '#34D399',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  mapInfoFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    backgroundColor: '#0F172A',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  coordCol: {
    flex: 1,
  },
  coordLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  coordValue: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 2,
  },
  coordValueOnScene: {
    color: '#34D399',
  },
  btnNavigate: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  btnNavigateOnScene: {
    backgroundColor: '#10B981',
  },
  btnNavigateText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  btnNavigateTextOnScene: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});
