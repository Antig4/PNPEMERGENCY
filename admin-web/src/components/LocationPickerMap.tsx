import React, { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { MapPin } from 'lucide-react';

interface LocationPickerMapProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
  heightClass?: string;
}

const pinIcon = L.divIcon({
  className: 'custom-station-picker-pin',
  html: `
    <div style="
      width: 34px;
      height: 34px;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      background: #2563EB;
      border: 2.5px solid #FFFFFF;
      box-shadow: 0 4px 12px rgba(0,0,0,0.55);
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      <div style="
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #FFFFFF;
        transform: rotate(45deg);
      "></div>
    </div>
  `,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

function MapController({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const map = useMap();

  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(t);
  }, [map]);

  useEffect(() => {
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      map.setView([latitude, longitude], map.getZoom(), { animate: true });
    }
  }, [latitude, longitude, map]);

  useMapEvents({
    click(e) {
      onChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });

  return null;
}

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  latitude,
  longitude,
  onChange,
  heightClass = 'h-56',
}) => {
  const safeLat = Number.isFinite(latitude) ? latitude : 8.9475;
  const safeLng = Number.isFinite(longitude) ? longitude : 125.5406;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5 font-medium text-blue-300">
          <MapPin className="w-3.5 h-3.5" />
          Click anywhere on the map or drag the pin to place the station
        </span>
        <span className="font-mono text-slate-300 bg-slate-900/90 border border-slate-700 px-2 py-0.5 rounded-md">
          {safeLat.toFixed(6)}, {safeLng.toFixed(6)}
        </span>
      </div>

      <div className={`${heightClass} w-full rounded-xl overflow-hidden border border-slate-700 bg-slate-950 relative z-0`}>
        <MapContainer
          center={[safeLat, safeLng]}
          zoom={14}
          scrollWheelZoom={true}
          className="w-full h-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapController latitude={safeLat} longitude={safeLng} onChange={onChange} />
          <Marker
            position={[safeLat, safeLng]}
            icon={pinIcon}
            draggable={true}
            eventHandlers={{
              dragend(e) {
                const pos = e.target.getLatLng();
                onChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
              },
            }}
          />
        </MapContainer>
      </div>
    </div>
  );
};
