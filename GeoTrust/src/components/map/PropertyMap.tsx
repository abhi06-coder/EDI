import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Tooltip,
  CircleMarker,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import {
  FlyTarget,
  MapFlyController,
  MapLocationSearch,
} from './MapLocationSearch';
import {
  BoundaryOverlapConflict,
  NearbyBoundary,
  Property,
} from '../../types';
import {
  calculateGeodesicAreaSqMeters,
  formatAreaNumber,
  fromSqMeters,
} from '../../utils/geoArea';
import {
  collectConflictingCornerIndices,
  detectClientBoundaryOverlaps,
} from '../../utils/spatialOverlap';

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

const CORNER_BADGE_NORMAL_STYLE =
  'width:28px;height:28px;border-radius:9999px;background:#10B981;color:#041F24;border:2.5px solid #FFFFFF;box-shadow:0 0 0 3px rgba(16,185,129,0.42),0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-family:\'Space Mono\',monospace;font-size:12px;font-weight:700;line-height:1;cursor:grab;';
const CORNER_BADGE_CONFLICT_STYLE =
  'width:28px;height:28px;border-radius:9999px;background:#EF4444;color:#FFFFFF;border:2.5px solid #FFFFFF;box-shadow:0 0 0 4px rgba(239,68,68,0.48),0 3px 12px rgba(239,68,68,0.55);display:flex;align-items:center;justify-content:center;font-family:\'Space Mono\',monospace;font-size:12px;font-weight:700;line-height:1;cursor:grab;';

const createCornerHandleIcon = (index: number, isConflict: boolean) =>
  L.divIcon({
    className: 'geotrust-corner-handle',
    html: `<div class="geotrust-corner-badge" style="${
      isConflict ? CORNER_BADGE_CONFLICT_STYLE : CORNER_BADGE_NORMAL_STYLE
    }">${index + 1}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
  });

const BOUNDARY_POLYGON_STYLE: L.PathOptions = {
  color: '#10B981',
  fillColor: 'rgba(16, 185, 129, 0.28)',
  fillOpacity: 0.28,
  weight: 3,
};

const RED_BOUNDARY_POLYGON_STYLE: L.PathOptions = {
  color: '#EF4444',
  fillColor: '#EF4444',
  fillOpacity: 0.38,
  weight: 3,
};

const INTERSECTION_SLICE_STYLE: L.PathOptions = {
  color: '#DC2626',
  fillColor: '#DC2626',
  fillOpacity: 0.55,
  weight: 2.5,
  interactive: false,
  bubblingMouseEvents: true,
};

export const MapLayerToggle: React.FC<{
  mode: MapLayerMode;
  onChange: (mode: MapLayerMode) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  isFullscreen?: boolean;
}> = ({ mode, onChange, showLabels, onToggleLabels, isFullscreen = false }) => (
  <div
    className={`absolute top-3 right-3 ${
      isFullscreen ? 'z-[1050]' : 'z-[400]'
    } flex items-center gap-1.5`}
    onClick={(e) => e.stopPropagation()}
    onMouseDown={(e) => e.stopPropagation()}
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

export const FullscreenToggleButton: React.FC<{
  isFullscreen: boolean;
  onToggle: () => void;
}> = ({ isFullscreen, onToggle }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onToggle();
    }}
    onMouseDown={(e) => e.stopPropagation()}
    aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
    className={`absolute bottom-6 right-3 ${
      isFullscreen ? 'z-[1050]' : 'z-[400]'
    } inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-xs shadow-md hover:border-mint-emerald dark:hover:border-luminous-mint transition`}
  >
    <span
      className="material-symbols-outlined text-sm text-mint-emerald dark:text-luminous-mint"
      aria-hidden="true"
    >
      {isFullscreen ? 'close_fullscreen' : 'open_in_full'}
    </span>
    <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
  </button>
);

export const MapTileLayers: React.FC<{ mode: MapLayerMode; showLabels: boolean }> = ({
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
  selectedPropertyId?: string | null;
  fitAllTrigger?: number;
  focusSelectedTrigger?: number;
  getPolygonStyle?: (property: Property, isSelected: boolean) => L.PathOptions;
  showCornerVertices?: boolean;
  showPinsForAll?: boolean;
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

const MapUpdater: React.FC<{
  center: [number, number];
  zoom: number;
  disableAutoCenter?: boolean;
}> = ({ center, zoom, disableAutoCenter }) => {
  const map = useMap();

  React.useEffect(() => {
    if (disableAutoCenter) return;
    map.setView(center, zoom);
  }, [center[0], center[1], disableAutoCenter, map, zoom]);

  return null;
};

const UniversalViewportController: React.FC<{
  properties: Property[];
  selectedPropertyId?: string | null;
  fitAllTrigger?: number;
  focusSelectedTrigger?: number;
}> = ({ properties, selectedPropertyId, fitAllTrigger = 0, focusSelectedTrigger = 0 }) => {
  const map = useMap();
  const prevFitRef = useRef(0);
  const prevFocusRef = useRef(0);
  const lastPropsLenRef = useRef(0);

  const collectAllLatLngs = (propsList: Property[]): L.LatLngExpression[] => {
    const pts: L.LatLngExpression[] = [];
    for (const p of propsList) {
      const bPts = getBoundaryPoints(p);
      if (bPts.length >= 3) {
        pts.push(...bPts);
      } else if (p.latitude != null && p.longitude != null) {
        pts.push([Number(p.latitude), Number(p.longitude)]);
      }
    }
    return pts;
  };

  useEffect(() => {
    const lenChanged = properties.length > 0 && properties.length !== lastPropsLenRef.current;
    const triggerChanged = fitAllTrigger !== prevFitRef.current;
    if (fitAllTrigger === 0 || (!triggerChanged && !lenChanged)) return;
    prevFitRef.current = fitAllTrigger;
    lastPropsLenRef.current = properties.length;

    const allPts = collectAllLatLngs(properties);
    if (allPts.length >= 2) {
      const bounds = L.latLngBounds(allPts);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 17 });
      }
    } else if (allPts.length === 1) {
      map.flyTo(allPts[0], 17, { duration: 0.65 });
    }
  }, [fitAllTrigger, map, properties]);

  useEffect(() => {
    if (focusSelectedTrigger === prevFocusRef.current) return;
    prevFocusRef.current = focusSelectedTrigger;
    if (!selectedPropertyId) return;
    const target = properties.find((p) => p.id === selectedPropertyId);
    if (!target) return;

    const bPts = getBoundaryPoints(target);
    if (bPts.length >= 3) {
      const bounds = L.latLngBounds(bPts);
      if (bounds.isValid()) {
        map.flyToBounds(bounds, { padding: [55, 55], maxZoom: 18, duration: 0.7 });
        return;
      }
    }
    if (target.latitude != null && target.longitude != null) {
      map.flyTo([Number(target.latitude), Number(target.longitude)], 17, {
        duration: 0.7,
      });
    }
  }, [focusSelectedTrigger, map, properties, selectedPropertyId]);

  return null;
};

export const MapSizeInvalidator: React.FC<{ isFullscreen: boolean }> = ({ isFullscreen }) => {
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

const PropertyMapZoomTracker: React.FC<{
  onZoomChange: (zoom: number) => void;
}> = ({ onZoomChange }) => {
  const map = useMapEvents({
    zoomend() {
      onZoomChange(map.getZoom());
    },
  });
  useEffect(() => {
    onZoomChange(map.getZoom());
  }, [map, onZoomChange]);
  return null;
};

export const PropertyMap: React.FC<PropertyMapProps> = React.memo(({
  properties,
  height = '400px',
  center,
  zoom = 13,
  selectedPropertyId,
  fitAllTrigger = 0,
  focusSelectedTrigger = 0,
  getPolygonStyle,
  showCornerVertices = true,
  showPinsForAll = true,
  onMarkerClick,
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);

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

  const resolvedSelectedId = selectedPropertyId ?? selectedProperty?.id ?? null;

  const activeParcel =
    (resolvedSelectedId
      ? validProperties.find((p) => p.id === resolvedSelectedId) || null
      : null) ||
    (validProperties.length === 1 ? validProperties[0] : null);

  return (
    <div className="flex flex-col gap-2 w-full">
      {!isFullscreen && (
        <MapLocationSearch
          compact
          onSelectLocation={(loc) =>
            setFlyTarget({
              lat: loc.lat,
              lng: loc.lng,
              zoom: loc.zoom,
              nonce: Date.now(),
            })
          }
        />
      )}
    <div
      style={isFullscreen ? { height: '100vh', width: '100vw' } : { height }}
      className={`${
        isFullscreen
          ? 'geotrust-map-fullscreen fixed inset-0 z-[1040] w-screen h-screen rounded-none border-0'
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
        isFullscreen={isFullscreen}
      />

      {/* Fullscreen Floating Top-Left HUD Pill */}
      {isFullscreen && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-14 left-3 sm:top-3 sm:left-14 z-[1050] flex flex-wrap items-center gap-2.5 px-3.5 py-2 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-lg max-w-[calc(100vw-1.5rem)]"
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
            <span
              className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint"
              aria-hidden="true"
            />
            <span>
              {validProperties.length}{' '}
              {validProperties.length === 1 ? 'Parcel' : 'Parcels'} Mapped
              {activeParcel ? ` • Survey ${activeParcel.surveyNumber}` : ''}
            </span>
          </span>

          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm hover:opacity-95 transition"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              check
            </span>
            <span>Done / Exit Fullscreen</span>
          </button>
        </div>
      )}

      <FullscreenToggleButton
        isFullscreen={isFullscreen}
        onToggle={() => setIsFullscreen((prev) => !prev)}
      />

      <MapContainer
        center={defaultCenter}
        zoom={zoom}
        preferCanvas={true}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <MapFlyController target={flyTarget} />
        <UniversalViewportController
          properties={validProperties}
          selectedPropertyId={resolvedSelectedId}
          fitAllTrigger={fitAllTrigger}
          focusSelectedTrigger={focusSelectedTrigger}
        />
        <MapSizeInvalidator isFullscreen={isFullscreen} />
        <MapUpdater
          center={defaultCenter}
          zoom={zoom}
          disableAutoCenter={fitAllTrigger > 0 || focusSelectedTrigger > 0}
        />
        <MapTileLayers mode={layerMode} showLabels={showLabels} />

        {validProperties.map((prop) => {
          const boundaryPts = getBoundaryPoints(prop);
          const hasPin = prop.latitude != null && prop.longitude != null;
          const isSelected = resolvedSelectedId === prop.id;
          const polygonStyle = getPolygonStyle
            ? getPolygonStyle(prop, isSelected)
            : BOUNDARY_POLYGON_STYLE;
          const shouldRenderPin = hasPin && (showPinsForAll || isSelected || boundaryPts.length < 3);

          const popupContent = (
            <div className="p-1 font-body">
              <h4 className="font-mono font-bold text-xs text-forest-slate">
                Survey No: {prop.surveyNumber}
              </h4>
              <p className="text-xs text-light-on-surface-variant mt-1">
                {prop.propertyType} • {prop.area} {prop.areaUnit}
              </p>
              <p className="text-xs text-light-on-surface-variant mt-0.5">
                {prop.village ? `${prop.village}, ` : ''}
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

          const handleSelectParcel = () => {
            setSelectedProperty(prop);
            onMarkerClick?.(prop);
          };

          return (
            <React.Fragment key={prop.id}>
              {boundaryPts.length >= 3 && (
                <>
                  {isSelected && getPolygonStyle && (
                    <Polygon
                      positions={boundaryPts}
                      pathOptions={{
                        color: '#FFFFFF',
                        fill: false,
                        weight: 6.5,
                        opacity: 0.9,
                        interactive: false,
                      }}
                    />
                  )}
                  <Polygon
                    positions={boundaryPts}
                    pathOptions={polygonStyle}
                    eventHandlers={{
                      click: handleSelectParcel,
                    }}
                  >
                    <Tooltip sticky direction="top" opacity={0.92}>
                      <span className="font-mono text-[11px] font-semibold">
                        Survey {prop.surveyNumber} ({prop.district})
                      </span>
                    </Tooltip>
                    <Popup>{popupContent}</Popup>
                  </Polygon>
                  {showCornerVertices &&
                    boundaryPts.map((pt, idx) => (
                      <CircleMarker
                        key={`${prop.id}-v-${idx}`}
                        center={pt}
                        radius={4.5}
                        pathOptions={{
                          color: isSelected ? '#22D3EE' : '#10B981',
                          fillColor: '#FFFFFF',
                          fillOpacity: 1,
                          weight: 2,
                        }}
                      />
                    ))}
                </>
              )}

              {shouldRenderPin && (
                <Marker
                  position={[Number(prop.latitude), Number(prop.longitude)]}
                  icon={customMarkerIcon}
                  eventHandlers={{
                    click: handleSelectParcel,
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
    </div>
  );
});

interface BoundaryPickerMapProps {
  points: [number, number][];
  onAddPoint: (pt: [number, number]) => void;
  onUpdatePoint?: (index: number, point: { lat: number; lng: number }) => void;
  onUndoPoint?: () => void;
  nearbyParcels?: NearbyBoundary[];
  overlapConflicts?: BoundaryOverlapConflict[];
  center?: [number, number];
  height?: string;
}

const MapClickHandler: React.FC<{
  onAddPoint: (pt: [number, number]) => void;
  isDraggingMarkerRef: React.MutableRefObject<boolean>;
  hasDraggedRef: React.MutableRefObject<boolean>;
  lastDragEndAtRef: React.MutableRefObject<number>;
}> = ({ onAddPoint, isDraggingMarkerRef, hasDraggedRef, lastDragEndAtRef }) => {
  const onAddPointRef = useRef(onAddPoint);
  onAddPointRef.current = onAddPoint;

  useMapEvents({
    click(e) {
      if (isDraggingMarkerRef.current) return;
      if (Date.now() - lastDragEndAtRef.current < 200) return;
      const target = e.originalEvent?.target as HTMLElement | null;
      if (target?.closest('.geotrust-corner-handle')) return;
      hasDraggedRef.current = true;
      onAddPointRef.current([
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      ]);
    },
    dragend() {
      hasDraggedRef.current = true;
    },
  });
  return null;
};

const BoundaryCenterUpdater: React.FC<{
  center?: [number, number];
  fallbackParcelCenter?: [number, number];
  pointsCount: number;
  hasDraggedRef: React.MutableRefObject<boolean>;
}> = ({ center, fallbackParcelCenter, pointsCount, hasDraggedRef }) => {
  const map = useMap();
  const prevCenterRef = useRef<[number, number] | undefined>(center);
  const centeredOnFallbackRef = useRef(false);

  useEffect(() => {
    if (!center) return;
    const prev = prevCenterRef.current;
    const changed = !prev || prev[0] !== center[0] || prev[1] !== center[1];
    prevCenterRef.current = center;
    if (!changed || hasDraggedRef.current) return;
    map.setView(center, map.getZoom());
  }, [center?.[0], center?.[1], map, hasDraggedRef]);

  useEffect(() => {
    if (
      center ||
      pointsCount > 0 ||
      hasDraggedRef.current ||
      centeredOnFallbackRef.current ||
      !fallbackParcelCenter
    ) {
      return;
    }
    centeredOnFallbackRef.current = true;
    map.setView(fallbackParcelCenter, 17);
  }, [
    center,
    pointsCount,
    fallbackParcelCenter?.[0],
    fallbackParcelCenter?.[1],
    map,
    hasDraggedRef,
  ]);

  return null;
};

const BoundaryLayers: React.FC<{
  points: [number, number][];
  nearbyParcels: NearbyBoundary[];
  overlapConflicts: BoundaryOverlapConflict[];
  onUpdatePointRef: React.MutableRefObject<
    ((index: number, point: { lat: number; lng: number }) => void) | undefined
  >;
  isDraggingMarkerRef: React.MutableRefObject<boolean>;
  hasDraggedRef: React.MutableRefObject<boolean>;
  lastDragEndAtRef: React.MutableRefObject<number>;
  hudTextRef: React.RefObject<HTMLSpanElement>;
  hudDotRef: React.RefObject<HTMLSpanElement>;
  hudOverlapBadgeRef: React.RefObject<HTMLSpanElement>;
}> = ({
  points,
  nearbyParcels,
  overlapConflicts,
  onUpdatePointRef,
  isDraggingMarkerRef,
  hasDraggedRef,
  lastDragEndAtRef,
  hudTextRef,
  hudDotRef,
  hudOverlapBadgeRef,
}) => {
  const map = useMap();
  const markersRef = useRef<L.Marker[]>([]);
  const polygonRef = useRef<L.Polygon | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const conflictGroupRef = useRef<L.LayerGroup | null>(null);
  const nearbyParcelsRef = useRef(nearbyParcels);
  nearbyParcelsRef.current = nearbyParcels;

  useEffect(() => {
    const group = L.layerGroup().addTo(map);
    conflictGroupRef.current = group;
    return () => {
      group.remove();
      conflictGroupRef.current = null;
    };
  }, [map]);

  const renderConflictSlices = (conflicts: BoundaryOverlapConflict[]) => {
    const group = conflictGroupRef.current;
    if (!group) return;
    group.clearLayers();

    for (const conflict of conflicts) {
      const rings =
        conflict.overlapPolygons && conflict.overlapPolygons.length > 0
          ? conflict.overlapPolygons
          : conflict.overlapPolygon && conflict.overlapPolygon.length >= 3
          ? [conflict.overlapPolygon]
          : [];

      for (const ring of rings) {
        if (ring.length >= 3) {
          L.polygon(ring, INTERSECTION_SLICE_STYLE).addTo(group);
        }
      }
    }
  };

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

    const clientConflicts = detectClientBoundaryOverlaps(points, nearbyParcels);
    const effectiveConflicts =
      overlapConflicts.length > 0 ? overlapConflicts : clientConflicts;
    const hasConflict = effectiveConflicts.length > 0;
    const conflictingCorners = collectConflictingCornerIndices(effectiveConflicts);

    renderConflictSlices(effectiveConflicts);

    if (points.length >= 3) {
      polygonRef.current = L.polygon(
        points,
        hasConflict ? RED_BOUNDARY_POLYGON_STYLE : BOUNDARY_POLYGON_STYLE
      ).addTo(map);
    } else if (points.length === 2) {
      polylineRef.current = L.polyline(points, {
        color: hasConflict ? '#EF4444' : '#10B981',
        weight: 3,
        dashArray: '6, 6',
      }).addTo(map);
    }

    const createdMarkers = points.map((pt, idx) => {
      const isCornerConflicting = conflictingCorners.has(idx);
      const marker = L.marker(pt, {
        draggable: true,
        icon: createCornerHandleIcon(idx, isCornerConflicting),
        zIndexOffset: isCornerConflicting ? 650 : 500,
      }).addTo(map);

      marker.bindPopup(
        `<span class="font-mono text-xs">Corner #${idx + 1}: ${pt[0]}, ${pt[1]}<br/><span class="text-[11px] text-gray-500">${
          isCornerConflicting
            ? 'Inside or within 1m of an existing registered parcel!'
            : 'Drag handle to adjust'
        }</span></span>`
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
        const livePts: [number, number][] = liveLatLngs.map((ll) => [
          Number(ll.lat.toFixed(6)),
          Number(ll.lng.toFixed(6)),
        ]);

        const liveConflicts = detectClientBoundaryOverlaps(
          livePts,
          nearbyParcelsRef.current
        );
        const liveHasConflict = liveConflicts.length > 0;
        const liveConflictingCorners =
          collectConflictingCornerIndices(liveConflicts);

        // Update corner handle colors in-place so the DOM element never detaches mid-drag
        markersRef.current.forEach((m, mIdx) => {
          const badge = m.getElement()?.querySelector('.geotrust-corner-badge') as
            | HTMLElement
            | null;
          if (badge) {
            badge.style.cssText = liveConflictingCorners.has(mIdx)
              ? CORNER_BADGE_CONFLICT_STYLE
              : CORNER_BADGE_NORMAL_STYLE;
          }
        });

        if (polygonRef.current && liveLatLngs.length >= 3) {
          polygonRef.current.setLatLngs(liveLatLngs);
          polygonRef.current.setStyle(
            liveHasConflict ? RED_BOUNDARY_POLYGON_STYLE : BOUNDARY_POLYGON_STYLE
          );
        } else if (polylineRef.current && liveLatLngs.length === 2) {
          polylineRef.current.setLatLngs(liveLatLngs);
          polylineRef.current.setStyle({
            color: liveHasConflict ? '#EF4444' : '#10B981',
            weight: 3,
            dashArray: '6, 6',
          });
        }

        renderConflictSlices(liveConflicts);

        if (hudTextRef.current && livePts.length >= 3) {
          const sqM = calculateGeodesicAreaSqMeters(livePts);
          hudTextRef.current.textContent = `${livePts.length} corners • ${formatAreaNumber(
            fromSqMeters(sqM, 'ACRES'),
            'ACRES'
          )} Acres / ${formatAreaNumber(fromSqMeters(sqM, 'GUNTHA'), 'GUNTHA')} Guntha`;
        }

        if (hudDotRef.current) {
          hudDotRef.current.style.backgroundColor = liveHasConflict
            ? '#EF4444'
            : '#10B981';
        }

        if (hudOverlapBadgeRef.current) {
          if (liveHasConflict) {
            hudOverlapBadgeRef.current.style.display = 'inline-flex';
            hudOverlapBadgeRef.current.textContent = `⚠ Overlap: ${liveConflicts
              .map((c) => c.surveyNumber)
              .join(', ')}`;
          } else {
            hudOverlapBadgeRef.current.style.display = 'none';
          }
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
    nearbyParcels,
    overlapConflicts,
    map,
    onUpdatePointRef,
    isDraggingMarkerRef,
    hasDraggedRef,
    lastDragEndAtRef,
    hudTextRef,
    hudDotRef,
    hudOverlapBadgeRef,
  ]);

  return null;
};

export const BoundaryPickerMap: React.FC<BoundaryPickerMapProps> = React.memo(({
  points,
  onAddPoint,
  onUpdatePoint,
  onUndoPoint,
  nearbyParcels = [],
  overlapConflicts = [],
  center,
  height = '340px',
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [pickerZoom, setPickerZoom] = useState(17);

  const isDraggingMarkerRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const hudTextRef = useRef<HTMLSpanElement>(null);
  const hudDotRef = useRef<HTMLSpanElement>(null);
  const hudOverlapBadgeRef = useRef<HTMLSpanElement>(null);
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

  const fallbackParcelCenter: [number, number] | undefined = useMemo(() => {
    const firstValid = nearbyParcels.find((p) => p.boundary.length >= 3);
    return firstValid ? firstValid.boundary[0] : undefined;
  }, [nearbyParcels]);

  const initialCenter: [number, number] =
    center ||
    (points.length > 0 ? points[0] : fallbackParcelCenter || [18.5204, 73.8567]);

  return (
    <div className="flex flex-col gap-2 w-full">
      {!isFullscreen && (
        <MapLocationSearch
          onSelectLocation={(loc) =>
            setFlyTarget({
              lat: loc.lat,
              lng: loc.lng,
              zoom: loc.zoom,
              nonce: Date.now(),
            })
          }
        />
      )}
    <div
      style={isFullscreen ? { height: '100vh', width: '100vw' } : { height }}
      className={`${
        isFullscreen
          ? 'geotrust-map-fullscreen fixed inset-0 z-[1040] w-screen h-screen rounded-none border-0'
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
        isFullscreen={isFullscreen}
      />

      {/* Fullscreen Floating Top-Left HUD Pill */}
      {isFullscreen && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-14 left-3 sm:top-3 sm:left-14 z-[1050] flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-lg max-w-[calc(100vw-1.5rem)]"
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
            <span
              ref={hudDotRef}
              className={`w-2 h-2 rounded-full animate-pulse ${
                overlapConflicts.length > 0
                  ? 'bg-[#EF4444]'
                  : 'bg-mint-emerald dark:bg-luminous-mint'
              }`}
              aria-hidden="true"
            />
            <span ref={hudTextRef}>{hudSummaryText}</span>
          </span>

          <span
            ref={hudOverlapBadgeRef}
            style={{ display: overlapConflicts.length > 0 ? 'inline-flex' : 'none' }}
            className="items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EF4444]/15 border border-[#EF4444] font-label text-xs text-[#EF4444] font-semibold"
          >
            {overlapConflicts.length > 0 &&
              `⚠ Encroachment: Survey ${overlapConflicts
                .map((c) =>
                  c.overlapAreaSqMeters > 0
                    ? `${c.surveyNumber} (${c.overlapAreaGuntha}g)`
                    : c.surveyNumber
                )
                .join(', ')}`}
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

      {onUndoPoint && !isFullscreen && (
        <button
          type="button"
          disabled={points.length === 0}
          onClick={(e) => {
            e.stopPropagation();
            onUndoPoint();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          title="Undo last placed boundary point"
          className="absolute bottom-6 right-32 z-[400] inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-xs shadow-md hover:border-mint-emerald disabled:opacity-45 transition"
        >
          <span className="material-symbols-outlined text-sm" aria-hidden="true">
            undo
          </span>
          <span>Undo Last Point</span>
        </button>
      )}

      <FullscreenToggleButton
        isFullscreen={isFullscreen}
        onToggle={() => setIsFullscreen((prev) => !prev)}
      />

      <MapContainer
        center={initialCenter}
        zoom={17}
        preferCanvas={true}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <MapFlyController target={flyTarget} />
        <PropertyMapZoomTracker onZoomChange={setPickerZoom} />
        <MapSizeInvalidator isFullscreen={isFullscreen} />
        <BoundaryCenterUpdater
          center={center}
          fallbackParcelCenter={fallbackParcelCenter}
          pointsCount={points.length}
          hasDraggedRef={hasDraggedRef}
        />
        <MapTileLayers mode={layerMode} showLabels={showLabels} />
        <MapClickHandler
          onAddPoint={onAddPoint}
          isDraggingMarkerRef={isDraggingMarkerRef}
          hasDraggedRef={hasDraggedRef}
          lastDragEndAtRef={lastDragEndAtRef}
        />

        {/* Existing registered parcels displayed as amber/gold boundaries (permanent labels only when zoomed in >= 14) */}
        {nearbyParcels.map((parcel) =>
          parcel.boundary.length >= 3 ? (
            <Polygon
              key={`nearby-${parcel.id}`}
              positions={parcel.boundary}
              bubblingMouseEvents={true}
              pathOptions={{
                color: '#F59E0B',
                fillColor: 'rgba(245, 158, 11, 0.16)',
                fillOpacity: 0.16,
                weight: 2,
                dashArray: '6, 5',
              }}
            >
              {pickerZoom >= 14 ? (
                <Tooltip
                  key="perm"
                  permanent
                  direction="center"
                  className="geotrust-parcel-label"
                >
                  <span>Survey {parcel.surveyNumber}</span>
                </Tooltip>
              ) : (
                <Tooltip key="hover" sticky direction="top" opacity={0.9}>
                  <span className="font-mono text-[11px] font-semibold">
                    Survey {parcel.surveyNumber}
                  </span>
                </Tooltip>
              )}
            </Polygon>
          ) : null
        )}

        <BoundaryLayers
          points={points}
          nearbyParcels={nearbyParcels}
          overlapConflicts={overlapConflicts}
          onUpdatePointRef={onUpdatePointRef}
          isDraggingMarkerRef={isDraggingMarkerRef}
          hasDraggedRef={hasDraggedRef}
          lastDragEndAtRef={lastDragEndAtRef}
          hudTextRef={hudTextRef}
          hudDotRef={hudDotRef}
          hudOverlapBadgeRef={hudOverlapBadgeRef}
        />
      </MapContainer>
    </div>
    </div>
  );
});
