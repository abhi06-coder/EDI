import React from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { Property } from '../../types';

// Fix for default Leaflet marker icon in Vite / Webpack
const customMarkerIcon = new L.Icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

interface PropertyMapProps {
  properties: Property[];
  height?: string;
  center?: [number, number];
  zoom?: number;
  onMarkerClick?: (property: Property) => void;
}

export const PropertyMap: React.FC<PropertyMapProps> = ({
  properties,
  height = '400px',
  center,
  zoom = 10,
  onMarkerClick,
}) => {
  // Filter properties with valid coordinates
  const validProperties = properties.filter(
    (p) => p.latitude !== null && p.latitude !== undefined && p.longitude !== null && p.longitude !== undefined
  );

  // Default center if none provided: either first property or default coordinates
  const defaultCenter: [number, number] = center ||
    (validProperties.length > 0
      ? [Number(validProperties[0].latitude), Number(validProperties[0].longitude)]
      : [18.5204, 73.8567]); // Default fallback: Pune, India

  return (
    <div style={{ height }} className="w-full rounded-lg overflow-hidden border border-gray-300 shadow-inner">
      <MapContainer
        center={defaultCenter}
        zoom={zoom}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {validProperties.map((prop) => (
          <Marker
            key={prop.id}
            position={[Number(prop.latitude), Number(prop.longitude)]}
            icon={customMarkerIcon}
            eventHandlers={{
              click: () => onMarkerClick && onMarkerClick(prop),
            }}
          >
            <Popup>
              <div className="p-1">
                <h4 className="font-bold text-sm text-navy">Survey No: {prop.surveyNumber}</h4>
                <p className="text-xs text-gray-600 mt-1">{prop.propertyType} • {prop.area} {prop.areaUnit}</p>
                <p className="text-xs text-gray-500 mt-1">{prop.district}, {prop.state}</p>
                {prop.address && (
                  <p className="text-xs text-gray-400 mt-1 italic">{prop.address}</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};
