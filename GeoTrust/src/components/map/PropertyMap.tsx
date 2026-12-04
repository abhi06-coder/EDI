import React from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet';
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

const getBoundaryPoints = (prop: Property): [number, number][] => {
  if (!Array.isArray(prop.boundary)) return [];
  return prop.boundary.filter(
    (pt): pt is [number, number] =>
      Array.isArray(pt) &&
      pt.length === 2 &&
      typeof pt[0] === 'number' &&
      typeof pt[1] === 'number'
  );
};

const MapUpdater: React.FC<{ center: [number, number]; zoom: number }> = ({
  center,
  zoom,
}) => {
  const map = useMap();

  React.useEffect(() => {
    map.setView(center, zoom);
  }, [center, map, zoom]);

  return null;
};

export const PropertyMap: React.FC<PropertyMapProps> = React.memo(({
  properties,
  height = '400px',
  center,
  zoom = 13,
  onMarkerClick,
}) => {
  const validProperties = properties.filter(
    (p) =>
      (p.latitude !== null &&
        p.latitude !== undefined &&
        p.longitude !== null &&
        p.longitude !== undefined) ||
      getBoundaryPoints(p).length >= 3
  );

  let defaultCenter: [number, number] = center || [18.5204, 73.8567];
  if (!center && validProperties.length > 0) {
    const first = validProperties[0];
    const pts = getBoundaryPoints(first);
    if (first.latitude != null && first.longitude != null) {
      defaultCenter = [Number(first.latitude), Number(first.longitude)];
    } else if (pts.length > 0) {
      defaultCenter = pts[0];
    }
  }

  return (
    <div
      style={{ height }}
      className="w-full rounded-md overflow-hidden border border-light-outline dark:border-dark-outline bg-soft-sage/40 dark:bg-dark-surface shadow-inner"
    >
      <MapContainer
        center={defaultCenter}
        zoom={zoom}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <MapUpdater center={defaultCenter} zoom={zoom} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {validProperties.map((prop) => {
          const boundaryPts = getBoundaryPoints(prop);
          const hasPin = prop.latitude != null && prop.longitude != null;

          const popupContent = (
            <div className="p-1">
              <h4 className="font-bold text-sm text-navy">Survey No: {prop.surveyNumber}</h4>
              <p className="text-xs text-gray-600 mt-1">
                {prop.propertyType} • {prop.area} {prop.areaUnit}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {prop.district}, {prop.state}
              </p>
              {boundaryPts.length >= 3 && (
                <p className="text-[11px] text-trust font-semibold mt-1">
                  Boundary: {boundaryPts.length} vertices
                </p>
              )}
              {prop.address && (
                <p className="text-xs text-gray-400 mt-1 italic">{prop.address}</p>
              )}
            </div>
          );

          return (
            <React.Fragment key={prop.id}>
              {boundaryPts.length >= 3 && (
                <Polygon
                  positions={boundaryPts}
                  pathOptions={{
                    color: '#21865B',
                    fillColor: '#21865B',
                    fillOpacity: 0.25,
                    weight: 2.5,
                  }}
                  eventHandlers={{
                    click: () => onMarkerClick && onMarkerClick(prop),
                  }}
                >
                  <Popup>{popupContent}</Popup>
                </Polygon>
              )}

              {hasPin && (
                <Marker
                  position={[Number(prop.latitude), Number(prop.longitude)]}
                  icon={customMarkerIcon}
                  eventHandlers={{
                    click: () => onMarkerClick && onMarkerClick(prop),
                  }}
                >
                  <Popup>{popupContent}</Popup>
                </Marker>
              )}
            </React.Fragment>
          );
        })}
      </MapContainer>
    </div>
  );
});

interface BoundaryPickerMapProps {
  points: [number, number][];
  onAddPoint: (pt: [number, number]) => void;
  center?: [number, number];
  height?: string;
}

const MapClickHandler: React.FC<{ onAddPoint: (pt: [number, number]) => void }> = ({
  onAddPoint,
}) => {
  useMapEvents({
    click(e) {
      onAddPoint([
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      ]);
    },
  });
  return null;
};

export const BoundaryPickerMap: React.FC<BoundaryPickerMapProps> = React.memo(({
  points,
  onAddPoint,
  center,
  height = '320px',
}) => {
  const mapCenter: [number, number] =
    center || (points.length > 0 ? points[0] : [18.5204, 73.8567]);

  return (
    <div style={{ height }} className="w-full rounded-lg overflow-hidden border border-gray-300 shadow-inner">
      <MapContainer
        center={mapCenter}
        zoom={15}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapClickHandler onAddPoint={onAddPoint} />

        {points.length >= 3 ? (
          <Polygon
            positions={points}
            pathOptions={{
              color: '#21865B',
              fillColor: '#21865B',
              fillOpacity: 0.25,
              weight: 2.5,
            }}
          />
        ) : (
          points.length === 2 && (
            <Polyline
              positions={points}
              pathOptions={{ color: '#21865B', weight: 2.5, dashArray: '5, 5' }}
            />
          )
        )}

        {points.map((pt, idx) => (
          <Marker key={`${pt[0]}-${pt[1]}-${idx}`} position={pt} icon={customMarkerIcon}>
            <Popup>
              Corner #{idx + 1}: {pt[0]}, {pt[1]}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
});
