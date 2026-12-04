import React, { useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Polyline,
  CircleMarker,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { Property } from '../../types';

export type MapLayerMode = 'satellite' | 'street';

const ESRI_SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_LABELS_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
const OSM_STREET_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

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

const createCornerHandleIcon = (index: number) =>
  L.divIcon({
    className: 'geotrust-corner-handle',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:#10B981;color:#041F24;border:2px solid #FFFFFF;box-shadow:0 0 0 3px rgba(16,185,129,0.4),0 2px 8px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-family:'Space Mono',monospace;font-size:11px;font-weight:700;line-height:1;">${index + 1}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -14],
  });

const BOUNDARY_POLYGON_STYLE = {
  color: '#10B981',
  fillColor: 'rgba(16, 185, 129, 0.28)',
  fillOpacity: 0.28,
  weight: 3,
};

const MapLayerToggle: React.FC<{
  mode: MapLayerMode;
  onChange: (mode: MapLayerMode) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
}> = ({ mode, onChange, showLabels, onToggleLabels }) => (
  <div
    className="absolute top-3 right-3 z-[1000] flex items-center gap-1.5"
    onClick={(e) => e.stopPropagation()}
  >
    {mode === 'satellite' && (
      <button
        type="button"
        onClick={onToggleLabels}
        aria-pressed={showLabels}
        title="Toggle place & boundary labels"
        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-label border backdrop-blur-md shadow-md transition-colors ${
          showLabels
            ? 'bg-forest-slate/90 text-luminous-mint border-luminous-mint/40'
            : 'bg-light-surface-container/90 dark:bg-dark-surface-container/90 text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline dark:border-dark-outline'
        }`}
      >
        <span className="material-symbols-outlined text-sm" aria-hidden="true">
          label
        </span>
        <span className="hidden sm:inline">Labels</span>
      </button>
    )}

    <div
      role="group"
      aria-label="Map layer switcher"
      className="inline-flex items-center p-0.5 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-md"
    >
      <button
        type="button"
        onClick={() => onChange('satellite')}
        aria-pressed={mode === 'satellite'}
        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-label text-xs transition-colors ${
          mode === 'satellite'
            ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint shadow-sm'
            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
        }`}
      >
        <span className="material-symbols-outlined text-sm" aria-hidden="true">
          satellite_alt
        </span>
        <span>Satellite</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('street')}
        aria-pressed={mode === 'street'}
        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-label text-xs transition-colors ${
          mode === 'street'
            ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint shadow-sm'
            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
        }`}
      >
        <span className="material-symbols-outlined text-sm" aria-hidden="true">
          map
        </span>
        <span>Street</span>
      </button>
    </div>
  </div>
);

const MapTileLayers: React.FC<{ mode: MapLayerMode; showLabels: boolean }> = ({
  mode,
  showLabels,
}) => {
  if (mode === 'satellite') {
    return (
      <>
        <TileLayer
          key="esri-satellite"
          attribution="Tiles &copy; Esri"
          url={ESRI_SATELLITE_URL}
          maxZoom={19}
        />
        {showLabels && (
          <TileLayer
            key="esri-labels"
            attribution="Esri"
            url={ESRI_LABELS_URL}
            maxZoom={19}
          />
        )}
      </>
    );
  }

  return (
    <TileLayer
      key="osm-street"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      url={OSM_STREET_URL}
      maxZoom={19}
    />
  );
};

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
  }, [center[0], center[1], map, zoom]);

  return null;
};

export const PropertyMap: React.FC<PropertyMapProps> = React.memo(({
  properties,
  height = '400px',
  center,
  zoom = 13,
  onMarkerClick,
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);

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
      className={`relative w-full rounded-md overflow-hidden border border-light-outline dark:border-dark-outline bg-soft-sage/40 dark:bg-dark-surface shadow-inner ${
        layerMode === 'satellite' ? 'map-satellite-mode' : 'map-street-mode'
      }`}
    >
      <MapLayerToggle
        mode={layerMode}
        onChange={setLayerMode}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((prev) => !prev)}
      />

      <MapContainer
        center={defaultCenter}
        zoom={zoom}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <MapUpdater center={defaultCenter} zoom={zoom} />
        <MapTileLayers mode={layerMode} showLabels={showLabels} />

        {validProperties.map((prop) => {
          const boundaryPts = getBoundaryPoints(prop);
          const hasPin = prop.latitude != null && prop.longitude != null;

          const popupContent = (
            <div className="p-1 font-body">
              <h4 className="font-mono font-bold text-xs text-forest-slate">
                Survey No: {prop.surveyNumber}
              </h4>
              <p className="text-xs text-light-on-surface-variant mt-1">
                {prop.propertyType} • {prop.area} {prop.areaUnit}
              </p>
              <p className="text-xs text-light-on-surface-variant mt-0.5">
                {prop.district}, {prop.state}
              </p>
              {boundaryPts.length >= 3 && (
                <p className="text-[11px] text-deep-emerald font-semibold mt-1">
                  Boundary: {boundaryPts.length} corners
                </p>
              )}
              {prop.address && (
                <p className="text-xs text-gray-500 mt-1 italic">{prop.address}</p>
              )}
            </div>
          );

          return (
            <React.Fragment key={prop.id}>
              {boundaryPts.length >= 3 && (
                <>
                  <Polygon
                    positions={boundaryPts}
                    pathOptions={BOUNDARY_POLYGON_STYLE}
                    eventHandlers={{
                      click: () => onMarkerClick && onMarkerClick(prop),
                    }}
                  >
                    <Popup>{popupContent}</Popup>
                  </Polygon>
                  {boundaryPts.map((pt, idx) => (
                    <CircleMarker
                      key={`${prop.id}-v-${idx}`}
                      center={pt}
                      radius={4.5}
                      pathOptions={{
                        color: '#10B981',
                        fillColor: '#FFFFFF',
                        fillOpacity: 1,
                        weight: 2,
                      }}
                    />
                  ))}
                </>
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

const BoundaryCenterUpdater: React.FC<{ center?: [number, number] }> = ({ center }) => {
  const map = useMap();

  React.useEffect(() => {
    if (center) {
      map.setView(center, map.getZoom());
    }
  }, [center?.[0], center?.[1], map]);

  return null;
};

export const BoundaryPickerMap: React.FC<BoundaryPickerMapProps> = React.memo(({
  points,
  onAddPoint,
  center,
  height = '340px',
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);

  const initialCenter: [number, number] =
    center || (points.length > 0 ? points[0] : [18.5204, 73.8567]);

  return (
    <div
      style={{ height }}
      className={`relative w-full rounded-md overflow-hidden border border-light-outline dark:border-dark-outline bg-soft-sage/40 dark:bg-dark-surface shadow-inner ${
        layerMode === 'satellite' ? 'map-satellite-mode' : 'map-street-mode'
      }`}
    >
      <MapLayerToggle
        mode={layerMode}
        onChange={setLayerMode}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((prev) => !prev)}
      />

      <MapContainer
        center={initialCenter}
        zoom={17}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <BoundaryCenterUpdater center={center} />
        <MapTileLayers mode={layerMode} showLabels={showLabels} />
        <MapClickHandler onAddPoint={onAddPoint} />

        {points.length >= 3 ? (
          <Polygon positions={points} pathOptions={BOUNDARY_POLYGON_STYLE} />
        ) : (
          points.length === 2 && (
            <Polyline
              positions={points}
              pathOptions={{ color: '#10B981', weight: 3, dashArray: '6, 6' }}
            />
          )
        )}

        {points.map((pt, idx) => (
          <Marker
            key={`${pt[0]}-${pt[1]}-${idx}`}
            position={pt}
            icon={createCornerHandleIcon(idx)}
          >
            <Popup>
              <span className="font-mono text-xs">
                Corner #{idx + 1}: {pt[0]}, {pt[1]}
              </span>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
});
