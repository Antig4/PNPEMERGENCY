import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Platform,
} from 'react-native';
import {
  Navigation,
  MapPin,
  Shield,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Target,
  Maximize2,
  Compass,
} from 'lucide-react-native';
import type * as LeafletType from 'leaflet';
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

interface RouteInfo {
  distanceKm: number;
  durationMins: number;
}

export const PatrolMapCard: React.FC<PatrolMapCardProps> = ({
  officerLat,
  officerLng,
  incidentLat,
  incidentLng,
  distanceKm: initialDistanceKm,
  incidentAddress = 'Butuan City Incident Target',
  incidentRef = 'INC-000010',
  emergencyType = 'CRIME_POLICE',
  incidentStatus = 'ACCEPTED',
  officerName,
  patrolUnitName,
  patrolStatus = 'RESPONDING',
  isOnScene = false,
  onNavigatePress,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletType.Map | null>(null);
  const incidentMarkerRef = useRef<LeafletType.Marker | null>(null);
  const patrolMarkerRef = useRef<LeafletType.Marker | null>(null);
  const routeLineRef = useRef<LeafletType.Polyline | null>(null);
  const routeGlowRef = useRef<LeafletType.Polyline | null>(null);
  const [isClient, setIsClient] = useState<boolean>(false);

  // Derived or resolved patrol coordinates (from props or live Geolocation)
  const [resolvedPatrolCoords, setResolvedPatrolCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(() => {
    if (
      typeof officerLat === 'number' &&
      typeof officerLng === 'number' &&
      !isNaN(officerLat) &&
      !isNaN(officerLng) &&
      officerLat !== 0 &&
      officerLng !== 0
    ) {
      return { lat: officerLat, lng: officerLng };
    }
    return null;
  });

  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [isRoutingLoading, setIsRoutingLoading] = useState<boolean>(false);

  // Sync prop changes for officer coordinates or query browser geolocation
  useEffect(() => {
    if (
      typeof officerLat === 'number' &&
      typeof officerLng === 'number' &&
      !isNaN(officerLat) &&
      !isNaN(officerLng) &&
      officerLat !== 0 &&
      officerLng !== 0
    ) {
      setResolvedPatrolCoords({ lat: officerLat, lng: officerLng });
    } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (!isNaN(lat) && !isNaN(lng)) {
            setResolvedPatrolCoords({ lat, lng });
          }
        },
        () => {
          // Geolocation permission not granted or unavailable
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    }
  }, [officerLat, officerLng]);

  // Inject Leaflet CSS once
  useEffect(() => {
    setIsClient(true);
    if (typeof document === 'undefined') return;

    if (!document.getElementById('pnp-leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'pnp-leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    if (!document.getElementById('pnp-leaflet-custom-styles')) {
      const style = document.createElement('style');
      style.id = 'pnp-leaflet-custom-styles';
      style.innerHTML = `
        @keyframes pnp-pulse-ring {
          0% { transform: scale(0.85); opacity: 0.9; }
          50% { transform: scale(1.4); opacity: 0.3; }
          100% { transform: scale(1.9); opacity: 0; }
        }
        .pnp-leaflet-popup .leaflet-popup-content-wrapper {
          background: #0F172A !important;
          color: #F8FAFC !important;
          border: 1px solid #334155 !important;
          border-radius: 12px !important;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.7) !important;
          padding: 4px !important;
        }
        .pnp-leaflet-popup .leaflet-popup-tip {
          background: #0F172A !important;
          border: 1px solid #334155 !important;
        }
        .pnp-leaflet-popup .leaflet-popup-close-button {
          color: #94A3B8 !important;
          padding: 6px !important;
        }
        .pnp-leaflet-popup .leaflet-popup-close-button:hover {
          color: #FFFFFF !important;
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  // Initialize and update the Leaflet Map
  useEffect(() => {
    if (typeof window === 'undefined' || !mapContainerRef.current) return;
    if (typeof incidentLat !== 'number' || typeof incidentLng !== 'number') return;
    if (isNaN(incidentLat) || isNaN(incidentLng)) return;

    const L: typeof LeafletType = require('leaflet');

    // Reset container if previously tagged
    if ((mapContainerRef.current as any)._leaflet_id) {
      (mapContainerRef.current as any)._leaflet_id = null;
    }

    // Clean up existing map instance
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    // Create fresh Leaflet map
    const map = L.map(mapContainerRef.current, {
      center: [incidentLat, incidentLng],
      zoom: 16,
      zoomControl: true,
      attributionControl: true,
    });
    mapRef.current = map;

    // Add OpenStreetMap real geographic tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(map);

    // Invalidate size once rendered
    const t1 = setTimeout(() => map.invalidateSize(), 150);
    const t2 = setTimeout(() => map.invalidateSize(), 500);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    // ─── 1. Incident Target Marker (Red) ───────────────────────────────────────
    const incidentDivIcon = L.divIcon({
      className: 'pnp-incident-marker',
      html: `
        <div style="position: relative; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 40px; height: 40px; border-radius: 50%; background: rgba(239, 68, 68, 0.4); animation: pnp-pulse-ring 2s infinite ease-out;"></div>
          <div style="position: relative; width: 30px; height: 30px; border-radius: 50%; background: #EF4444; border: 2.5px solid #FFFFFF; box-shadow: 0 4px 12px rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="22" y1="12" x2="18" y2="12"></line>
              <line x1="6" y1="12" x2="2" y2="12"></line>
              <line x1="12" y1="6" x2="12" y2="2"></line>
              <line x1="12" y1="22" x2="12" y2="18"></line>
            </svg>
          </div>
        </div>
      `,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
      popupAnchor: [0, -20],
    });

    const incidentPopupHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; min-width: 210px; padding: 4px;">
        <div style="font-size: 13px; font-weight: 900; color: #EF4444; letter-spacing: 0.5px; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
          <span>🎯 INCIDENT TARGET</span>
        </div>
        <div style="font-size: 12px; color: #E2E8F0; line-height: 1.5; margin-bottom: 3px;">
          <strong>Reference:</strong> <span style="font-family: monospace; font-weight: bold; color: #FFFFFF;">${incidentRef}</span>
        </div>
        <div style="font-size: 12px; color: #E2E8F0; line-height: 1.5; margin-bottom: 3px;">
          <strong>Type:</strong> <span style="color: #F87171; font-weight: 700;">${emergencyType}</span>
        </div>
        <div style="font-size: 11px; font-family: monospace; color: #94A3B8; background: #1E293B; padding: 5px 8px; border-radius: 6px; margin: 6px 0; border: 1px solid #334155;">
          Latitude: ${incidentLat.toFixed(5)}<br/>
          Longitude: ${incidentLng.toFixed(5)}
        </div>
        <div style="margin-top: 4px;">
          <span style="display: inline-block; background: rgba(239, 68, 68, 0.2); color: #FCA5A5; font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 9999px; border: 1px solid rgba(239, 68, 68, 0.4);">
            STATUS: ${incidentStatus}
          </span>
        </div>
      </div>
    `;

    const incMarker = L.marker([incidentLat, incidentLng], {
      icon: incidentDivIcon,
      zIndexOffset: 1000,
    })
      .bindPopup(incidentPopupHtml, { className: 'pnp-leaflet-popup' })
      .addTo(map);

    incidentMarkerRef.current = incMarker;

    const tPopup = setTimeout(() => {
      incMarker.openPopup();
    }, 400);

    // ─── 2. Patrol Unit Marker (Blue) if location available ────────────────────
    if (resolvedPatrolCoords) {
      const patrolDivIcon = L.divIcon({
        className: 'pnp-patrol-marker',
        html: `
          <div style="position: relative; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;">
            <div style="position: absolute; width: 40px; height: 40px; border-radius: 50%; background: rgba(59, 130, 246, 0.4); animation: pnp-pulse-ring 2s infinite ease-out;"></div>
            <div style="position: relative; width: 30px; height: 30px; border-radius: 50%; background: #2563EB; border: 2.5px solid #FFFFFF; box-shadow: 0 4px 12px rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
              </svg>
            </div>
          </div>
        `,
        iconSize: [40, 40],
        iconAnchor: [20, 20],
        popupAnchor: [0, -20],
      });

      const patrolPopupHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; min-width: 210px; padding: 4px;">
          <div style="font-size: 13px; font-weight: 900; color: #3B82F6; letter-spacing: 0.5px; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
            <span>🚔 PATROL UNIT</span>
          </div>
          <div style="font-size: 12px; color: #E2E8F0; line-height: 1.5; margin-bottom: 3px;">
            <strong>Unit:</strong> <span style="font-weight: bold; color: #FFFFFF;">${patrolUnitName || 'Mobile Patrol Unit'}</span>
          </div>
          ${
            officerName
              ? `<div style="font-size: 12px; color: #E2E8F0; line-height: 1.5; margin-bottom: 3px;">
                  <strong>Officer:</strong> <span style="color: #94A3B8;">${officerName}</span>
                </div>`
              : ''
          }
          <div style="font-size: 11px; font-family: monospace; color: #94A3B8; background: #1E293B; padding: 5px 8px; border-radius: 6px; margin: 6px 0; border: 1px solid #334155;">
            Latitude: ${resolvedPatrolCoords.lat.toFixed(5)}<br/>
            Longitude: ${resolvedPatrolCoords.lng.toFixed(5)}
          </div>
          <div style="margin-top: 4px;">
            <span style="display: inline-block; background: rgba(59, 130, 246, 0.2); color: #93C5FD; font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 9999px; border: 1px solid rgba(59, 130, 246, 0.4);">
              STATUS: ${patrolStatus}
            </span>
          </div>
        </div>
      `;

      const patMarker = L.marker([resolvedPatrolCoords.lat, resolvedPatrolCoords.lng], {
        icon: patrolDivIcon,
        zIndexOffset: 900,
      })
        .bindPopup(patrolPopupHtml, { className: 'pnp-leaflet-popup' })
        .addTo(map);

      patrolMarkerRef.current = patMarker;

      // ─── 3. Fetch OSRM Road Route ───────────────────────────────────────────
      setIsRoutingLoading(true);
      setRouteError(null);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${resolvedPatrolCoords.lng},${resolvedPatrolCoords.lat};${incidentLng},${incidentLat}?overview=full&geometries=geojson`;

      fetch(osrmUrl, { signal: controller.signal })
        .then((res) => {
          clearTimeout(timeoutId);
          if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
            const primaryRoute = data.routes[0];
            const distKm = Number((primaryRoute.distance / 1000).toFixed(1));
            const durationMins = Math.max(1, Math.round(primaryRoute.duration / 60));

            setRouteInfo({ distanceKm: distKm, durationMins });
            setRouteError(null);

            // Convert [lng, lat] to Leaflet [lat, lng]
            const routePoints: [number, number][] = primaryRoute.geometry.coordinates.map(
              (c: [number, number]) => [c[1], c[0]]
            );

            // Glow underline
            const glow = L.polyline(routePoints, {
              color: '#1D4ED8',
              weight: 8,
              opacity: 0.45,
              lineJoin: 'round',
            }).addTo(map);
            routeGlowRef.current = glow;

            // Main route line
            const line = L.polyline(routePoints, {
              color: '#38BDF8',
              weight: 4.5,
              opacity: 0.95,
              lineJoin: 'round',
            }).addTo(map);
            routeLineRef.current = line;

            // Fit bounds to road route
            map.fitBounds(line.getBounds(), { padding: [45, 45] });
          } else {
            throw new Error('No driving route found');
          }
        })
        .catch((err) => {
          clearTimeout(timeoutId);
          console.warn('[PatrolMapCard] Road route calculation unavailable:', err.message);
          setRouteError('Road route calculation unavailable');
          setRouteInfo(null);

          // Fit bounds to the two markers without drawing a straight line
          map.fitBounds(
            [
              [resolvedPatrolCoords.lat, resolvedPatrolCoords.lng],
              [incidentLat, incidentLng],
            ],
            { padding: [50, 50] }
          );
        })
        .finally(() => {
          setIsRoutingLoading(false);
        });
    } else {
      // Only incident location available — center map on incident
      map.setView([incidentLat, incidentLng], 16);
      setRouteInfo(null);
      setRouteError(null);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(tPopup);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [
    incidentLat,
    incidentLng,
    resolvedPatrolCoords?.lat,
    resolvedPatrolCoords?.lng,
    incidentRef,
    emergencyType,
    incidentStatus,
    patrolUnitName,
    officerName,
    patrolStatus,
  ]);

  // Center map on incident target
  const handleCenterIncident = useCallback(() => {
    if (mapRef.current) {
      mapRef.current.setView([incidentLat, incidentLng], 17, { animate: true });
      incidentMarkerRef.current?.openPopup();
    }
  }, [incidentLat, incidentLng]);

  // Fit bounds to both points / route
  const handleFitRoute = useCallback(() => {
    if (!mapRef.current) return;
    if (routeLineRef.current) {
      mapRef.current.fitBounds(routeLineRef.current.getBounds(), {
        padding: [45, 45],
        animate: true,
      });
    } else if (resolvedPatrolCoords) {
      mapRef.current.fitBounds(
        [
          [resolvedPatrolCoords.lat, resolvedPatrolCoords.lng],
          [incidentLat, incidentLng],
        ],
        { padding: [45, 45], animate: true }
      );
    } else {
      handleCenterIncident();
    }
  }, [resolvedPatrolCoords, incidentLat, incidentLng, handleCenterIncident]);

  // Handle external navigation
  const handleOpenExternalNavigation = () => {
    const destLat = incidentLat;
    const destLng = incidentLng;
    const origLat = resolvedPatrolCoords?.lat;
    const origLng = resolvedPatrolCoords?.lng;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const url =
        origLat && origLng
          ? `https://www.google.com/maps/dir/?api=1&origin=${origLat},${origLng}&destination=${destLat},${destLng}&travelmode=driving`
          : `https://www.google.com/maps/search/?api=1&query=${destLat},${destLng}`;
      window.open(url, '_blank');
      return;
    }

    if (onNavigatePress) {
      onNavigatePress();
    }
  };

  return (
    <View style={[styles.card, isOnScene && styles.cardOnScene]}>
      {/* Map Header Status Bar */}
      <View style={styles.mapTopBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {resolvedPatrolCoords ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: 'rgba(37, 99, 235, 0.2)',
                border: '1px solid rgba(59, 130, 246, 0.4)',
                borderRadius: '9999px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 800,
                color: '#93C5FD',
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  backgroundColor: '#3B82F6',
                }}
              />
              <span>Patrol Unit: {patrolUnitName || 'Responding'}</span>
            </div>
          ) : (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: 'rgba(100, 116, 139, 0.2)',
                border: '1px solid rgba(148, 163, 184, 0.3)',
                borderRadius: '9999px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#94A3B8',
              }}
            >
              <span>Patrol Location Unavailable</span>
            </div>
          )}

          {routeInfo ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                backgroundColor: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                borderRadius: '9999px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 800,
                color: '#38BDF8',
              }}
            >
              <span>
                {routeInfo.distanceKm} km road route • ~{routeInfo.durationMins} min
              </span>
            </div>
          ) : isRoutingLoading ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                backgroundColor: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid #334155',
                borderRadius: '9999px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#60A5FA',
              }}
            >
              <span>Calculating road route...</span>
            </div>
          ) : routeError ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                backgroundColor: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(234, 179, 8, 0.3)',
                borderRadius: '9999px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#FBBF24',
              }}
            >
              <span>Road route offline</span>
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            onClick={handleCenterIncident}
            title="Focus Incident Location"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              color: '#FCA5A5',
              padding: '4px 10px',
              borderRadius: '8px',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            <span>🎯 Target</span>
          </button>

          {resolvedPatrolCoords && (
            <button
              onClick={handleFitRoute}
              title="Fit Full Route"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                backgroundColor: 'rgba(30, 41, 59, 0.8)',
                border: '1px solid rgba(71, 85, 105, 0.6)',
                color: '#94A3B8',
                padding: '4px 10px',
                borderRadius: '8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <span>Fit Route</span>
            </button>
          )}
        </div>
      </View>

      {/* Real Interactive Leaflet Map Container */}
      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '320px',
          backgroundColor: '#0F172A',
          position: 'relative',
          zIndex: 10,
        }}
      />

      {/* Map Info Footer */}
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
          onPress={onNavigatePress || handleOpenExternalNavigation}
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
    backgroundColor: '#1E293B',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#334155',
    overflow: 'hidden',
    marginVertical: 10,
  },
  cardOnScene: {
    borderColor: '#10B981',
    borderWidth: 1.5,
  },
  mapTopBar: {
    backgroundColor: '#0F172A',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  mapInfoFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    backgroundColor: '#1E293B',
    borderTopWidth: 1,
    borderTopColor: '#334155',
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
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginTop: 2,
  },
  coordValueOnScene: {
    color: '#34D399',
  },
  btnNavigate: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  btnNavigateOnScene: {
    backgroundColor: '#10B981',
  },
  btnNavigateText: {
    color: '#FFFFFF',
    fontSize: 13,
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
