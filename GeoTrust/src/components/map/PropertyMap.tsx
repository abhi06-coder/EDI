import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  CircleMarker,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { Property } from '../../types';
import {
  calculateGeodesicAreaSqMeters,
  formatAreaNumber,
  fromSqMeters,
} from '../../utils/geoArea';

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
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#10B981;color:#041F24;border:2.5px solid #FFFFFF;box-shadow:0 0 0 3px rgba(16,185,129,0.42),0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-family:'Space Mono',monospace;font-size:12px;font-weight:700;line-height:1;cursor:grab;">${index + 1}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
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
  onUpdatePoint?: (index: number, point: { lat: number; lng: number }) => void;
  onUndoPoint?: () => void;
  center?: [number, number];
  height?: string;
}

const MapClickHandler: React.FC<{
  onAddPoint: (pt: [number, number]) => void;
  isDraggingMarkerRef: React.MutableRefObject<boolean>;
  lastDragEndAtRef: React.MutableRefObject<number>;
}> = ({ onAddPoint, isDraggingMarkerRef, lastDragEndAtRef }) => {
  const onAddPointRef = useRef(onAddPoint);
  onAddPointRef.current = onAddPoint;

  useMapEvents({
    click(e) {
      if (isDraggingMarkerRef.current) return;
      if (Date.now() - lastDragEndAtRef.current < 200) return;
      const target = e.originalEvent?.target as HTMLElement | null;
      if (target?.closest('.geotrust-corner-handle')) return;
      onAddPointRef.current([
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      ]);
    },
  });
  return null;
};

const BoundaryCenterUpdater: React.FC<{
  center?: [number, number];
  hasDraggedRef: React.MutableRefObject<boolean>;
}> = ({ center, hasDraggedRef }) => {
  const map = useMap();
  const prevCenterRef = useRef<[number, number] | undefined>(center);

  useEffect(() => {
    if (!center) return;
    const prev = prevCenterRef.current;
    const changed = !prev || prev[0] !== center[0] || prev[1] !== center[1];
    prevCenterRef.current = center;
    if (!changed || hasDraggedRef.current) return;
    map.setView(center, map.getZoom());
  }, [center?.[0], center?.[1], map, hasDraggedRef]);

  return null;
};

const MapSizeInvalidator: React.FC<{ isFullscreen: boolean }> = ({ isFullscreen }) => {
  const map = useMap();

  useEffect(() => {
    map.invalidateSize();
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isFullscreen, map]);

  return null;
};

const BoundaryLayers: React.FC<{
  points: [number, number][];
  onUpdatePointRef: React.MutableRefObject<
    ((index: number, point: { lat: number; lng: number }) => void) | undefined
  >;
  isDraggingMarkerRef: React.MutableRefObject<boolean>;
  hasDraggedRef: React.MutableRefObject<boolean>;
  lastDragEndAtRef: React.MutableRefObject<number>;
  hudTextRef: React.RefObject<HTMLSpanElement>;
}> = ({
  points,
  onUpdatePointRef,
  isDraggingMarkerRef,
  hasDraggedRef,
  lastDragEndAtRef,
  hudTextRef,
}) => {
  const map = useMap();
  const markersRef = useRef<L.Marker[]>([]);
  const polygonRef = useRef<L.Polygon | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);

  useEffect(() => {
    if (isDraggingMarkerRef.current) return;

    // Clear previous imperative layers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (polygonRef.current) {
      polygonRef.current.remove();
      polygonRef.current = null;
    }
    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }

    if (points.length >= 3) {
      polygonRef.current = L.polygon(points, BOUNDARY_POLYGON_STYLE).addTo(map);
    } else if (points.length === 2) {
      polylineRef.current = L.polyline(points, {
        color: '#10B981',
        weight: 3,
        dashArray: '6, 6',
      }).addTo(map);
    }

    const createdMarkers = points.map((pt, idx) => {
      const marker = L.marker(pt, {
        draggable: true,
        icon: createCornerHandleIcon(idx),
        zIndexOffset: 500,
      }).addTo(map);

      marker.bindPopup(
        `<span class="font-mono text-xs">Corner #${idx + 1}: ${pt[0]}, ${pt[1]}<br/><span class="text-[11px] text-gray-500">Drag handle to adjust</span></span>`
      );

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
      });

      marker.on('mousedown', (e) => {
        L.DomEvent.stopPropagation(e);
      });

      marker.on('dragstart', () => {
        isDraggingMarkerRef.current = true;
        hasDraggedRef.current = true;
        map.dragging.disable();
      });

      marker.on('drag', () => {
        const liveLatLngs = markersRef.current.map((m) => m.getLatLng());
        if (polygonRef.current && liveLatLngs.length >= 3) {
          polygonRef.current.setLatLngs(liveLatLngs);
        } else if (polylineRef.current && liveLatLngs.length === 2) {
          polylineRef.current.setLatLngs(liveLatLngs);
        }

        if (hudTextRef.current && liveLatLngs.length >= 3) {
          const livePts: [number, number][] = liveLatLngs.map((ll) => [ll.lat, ll.lng]);
          const sqM = calculateGeodesicAreaSqMeters(livePts);
          hudTextRef.current.textContent = `${livePts.length} corners • ${formatAreaNumber(
            fromSqMeters(sqM, 'ACRES'),
            'ACRES'
          )} Acres / ${formatAreaNumber(fromSqMeters(sqM, 'GUNTHA'), 'GUNTHA')} Guntha`;
        }
      });

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        lastDragEndAtRef.current = Date.now();
        map.dragging.enable();
        isDraggingMarkerRef.current = false;
        onUpdatePointRef.current?.(idx, {
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        });
      });

      return marker;
    });

    markersRef.current = createdMarkers;

    return () => {
      if (isDraggingMarkerRef.current) return;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      if (polygonRef.current) {
        polygonRef.current.remove();
        polygonRef.current = null;
      }
      if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
      }
    };
  }, [
    points,
    map,
    onUpdatePointRef,
    isDraggingMarkerRef,
    hasDraggedRef,
    lastDragEndAtRef,
    hudTextRef,
  ]);

  return null;
};

export const BoundaryPickerMap: React.FC<BoundaryPickerMapProps> = React.memo(({
  points,
  onAddPoint,
  onUpdatePoint,
  onUndoPoint,
  center,
  height = '340px',
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const isDraggingMarkerRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const hudTextRef = useRef<HTMLSpanElement>(null);
  const onUpdatePointRef = useRef(onUpdatePoint);
  onUpdatePointRef.current = onUpdatePoint;

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  const liveSqMeters = useMemo(() => {
    if (points.length < 3) return 0;
    return calculateGeodesicAreaSqMeters(points);
  }, [points]);

  const hudSummaryText = `${points.length} ${points.length === 1 ? 'corner' : 'corners'}${
    liveSqMeters > 0
      ? ` • ${formatAreaNumber(fromSqMeters(liveSqMeters, 'ACRES'), 'ACRES')} Acres / ${formatAreaNumber(
          fromSqMeters(liveSqMeters, 'GUNTHA'),
          'GUNTHA'
        )} Guntha`
      : ' • Click map to place corners'
  }`;

  const initialCenter: [number, number] =
    center || (points.length > 0 ? points[0] : [18.5204, 73.8567]);

  return (
    <div
      style={isFullscreen ? { height: '100vh', width: '100vw' } : { height }}
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-[9999] w-screen h-screen rounded-none border-0'
          : 'relative w-full rounded-md border border-light-outline dark:border-dark-outline shadow-inner'
      } overflow-hidden bg-soft-sage/40 dark:bg-dark-surface ${
        layerMode === 'satellite' ? 'map-satellite-mode' : 'map-street-mode'
      }`}
    >
      <MapLayerToggle
        mode={layerMode}
        onChange={setLayerMode}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((prev) => !prev)}
      />

      {/* Fullscreen Floating Top-Left HUD Pill */}
      {isFullscreen && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-14 left-3 sm:top-3 sm:left-14 z-[1000] flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-lg max-w-[calc(100vw-1.5rem)]"
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
            <span className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint animate-pulse" aria-hidden="true" />
            <span ref={hudTextRef}>{hudSummaryText}</span>
          </span>

          {onUndoPoint && (
            <button
              type="button"
              disabled={points.length === 0}
              onClick={onUndoPoint}
              className="px-2.5 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald disabled:opacity-40 transition"
            >
              Undo Point
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm hover:opacity-95 transition"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              check
            </span>
            <span>Done</span>
          </button>
        </div>
      )}

      {/* Bottom-Right Fullscreen Toggle Pill (just above Leaflet attribution bar) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsFullscreen((prev) => !prev);
        }}
        onMouseDown={(e) => e.stopPropagation()}
        aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
        className="absolute bottom-6 right-3 z-[1000] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-xs shadow-md hover:border-mint-emerald dark:hover:border-luminous-mint transition"
      >
        <span className="material-symbols-outlined text-sm text-mint-emerald dark:text-luminous-mint" aria-hidden="true">
          {isFullscreen ? 'close_fullscreen' : 'open_in_full'}
        </span>
        <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
      </button>

      <MapContainer
        center={initialCenter}
        zoom={17}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <MapSizeInvalidator isFullscreen={isFullscreen} />
        <BoundaryCenterUpdater center={center} hasDraggedRef={hasDraggedRef} />
        <MapTileLayers mode={layerMode} showLabels={showLabels} />
        <MapClickHandler
          onAddPoint={onAddPoint}
          isDraggingMarkerRef={isDraggingMarkerRef}
          lastDragEndAtRef={lastDragEndAtRef}
        />
        <BoundaryLayers
          points={points}
          onUpdatePointRef={onUpdatePointRef}
          isDraggingMarkerRef={isDraggingMarkerRef}
          hasDraggedRef={hasDraggedRef}
          lastDragEndAtRef={lastDragEndAtRef}
          hudTextRef={hudTextRef}
        />
      </MapContainer>
    </div>
  );
});
