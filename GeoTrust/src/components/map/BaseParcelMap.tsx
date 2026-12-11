import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { RegionParcelCount, ViewportBoundsQuery } from '../../types';
import {
  FlyTarget,
  MapFlyController,
  MapLocationSearch,
} from './MapLocationSearch';

export type MapLayerMode = 'satellite' | 'street';

const ESRI_SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_LABELS_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
const OSM_STREET_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

const MapCanvasContext = createContext<L.Canvas | null>(null);

export const useSharedMapCanvasRenderer = () => useContext(MapCanvasContext);

const createRegionBadgeIcon = (district: string, count: number) =>
  L.divIcon({
    className: 'geotrust-region-pin',
    html: `<div style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:9999px;background:#0F292E;color:#F7FDFF;border:2px solid #34D399;box-shadow:0 6px 18px rgba(0,0,0,0.42);font-family:'Space Mono',monospace;font-size:11px;font-weight:700;white-space:nowrap;cursor:pointer;"><span style="width:8px;height:8px;border-radius:9999px;background:#10B981;display:inline-block;"></span><span>${district} (${count})</span></div>`,
    iconSize: [140, 32],
    iconAnchor: [70, 16],
  });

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

export const MapSizeInvalidator: React.FC<{ isFullscreen: boolean }> = ({
  isFullscreen,
}) => {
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

const ViewportBridge: React.FC<{
  onViewportChange?: (bounds: ViewportBoundsQuery, zoom: number) => void;
}> = ({ onViewportChange }) => {
  const cbRef = useRef(onViewportChange);
  cbRef.current = onViewportChange;

  const emit = (map: L.Map) => {
    if (!cbRef.current) return;
    const b = map.getBounds();
    cbRef.current(
      {
        minLat: b.getSouth(),
        maxLat: b.getNorth(),
        minLng: b.getWest(),
        maxLng: b.getEast(),
      },
      map.getZoom()
    );
  };

  const map = useMapEvents({
    moveend() {
      emit(map);
    },
    zoomend() {
      emit(map);
    },
  });

  useEffect(() => {
    emit(map);
  }, [map]);

  return null;
};

export interface BaseParcelMapProps {
  center: [number, number];
  zoom: number;
  height?: string;
  minParcelZoom?: number;
  currentZoom?: number;
  parcelCountInView?: number;
  loadingParcels?: boolean;
  regionCounts?: RegionParcelCount[];
  onViewportChange?: (bounds: ViewportBoundsQuery, zoom: number) => void;
  externalFlyTarget?: FlyTarget | null;
  searchCompact?: boolean;
  showQuickJump?: boolean;
  fullscreenHud?: React.ReactNode;
  bottomLeftHud?: React.ReactNode;
  extraOverlayControls?: React.ReactNode;
  children?: React.ReactNode;
}

export const BaseParcelMap: React.FC<BaseParcelMapProps> = ({
  center,
  zoom,
  height = '440px',
  minParcelZoom = 13,
  currentZoom,
  parcelCountInView = 0,
  loadingParcels = false,
  regionCounts = [],
  onViewportChange,
  externalFlyTarget = null,
  searchCompact = false,
  showQuickJump = true,
  fullscreenHud,
  bottomLeftHud,
  extraOverlayControls,
  children,
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [internalZoom, setInternalZoom] = useState<number>(zoom);

  const canvasRenderer = useMemo(() => L.canvas({ padding: 0.5 }), []);

  useEffect(() => {
    if (externalFlyTarget) {
      setFlyTarget(externalFlyTarget);
    }
  }, [externalFlyTarget]);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  const effectiveZoom = currentZoom ?? internalZoom;
  const isZoomedOut = effectiveZoom < minParcelZoom;

  const handleViewport = (bounds: ViewportBoundsQuery, nextZoom: number) => {
    setInternalZoom(nextZoom);
    onViewportChange?.(bounds, nextZoom);
  };

  return (
    <div className="flex flex-col gap-2 w-full">
      {!isFullscreen && showQuickJump && (
        <MapLocationSearch
          compact={searchCompact}
          onSelectLocation={(loc) =>
            setFlyTarget({
              lat: loc.lat,
              lng: loc.lng,
              zoom: Math.max(loc.zoom || 14, minParcelZoom + 1),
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
            : 'relative w-full rounded-xl border border-light-outline dark:border-dark-outline shadow-inner'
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

        {/* Zoom-Gated & Viewport Status Pill (Strictly Clipped Inside Map) */}
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className={`absolute top-3 left-14 ${
            isFullscreen ? 'z-[1050]' : 'z-[400]'
          } inline-flex items-center gap-2 px-3 py-1.5 rounded-full backdrop-blur-md border shadow-md max-w-[calc(100%-14rem)] text-xs font-label ${
            isZoomedOut
              ? 'bg-warm-sand/95 dark:bg-[#2A200E]/95 border-[#F59E0B]/55 text-on-warm-sand dark:text-warm-gold'
              : 'bg-light-surface-container/95 dark:bg-dark-surface-container/95 border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              loadingParcels
                ? 'bg-[#F59E0B] animate-ping'
                : isZoomedOut
                ? 'bg-[#F59E0B]'
                : 'bg-mint-emerald dark:bg-luminous-mint'
            }`}
            aria-hidden="true"
          />
          <span className="truncate">
            {isZoomedOut
              ? 'Zoom in to a city/taluka or use Quick Jump to load land parcels'
              : loadingParcels
              ? 'Loading viewport parcels...'
              : `${parcelCountInView} parcel${parcelCountInView === 1 ? '' : 's'} in view • Zoom ${effectiveZoom}`}
          </span>
        </div>

        {isFullscreen && fullscreenHud}

        {!isFullscreen && extraOverlayControls}

        {bottomLeftHud && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute bottom-6 left-3 ${
              isFullscreen ? 'z-[1050]' : 'z-[400]'
            } hidden sm:flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-full bg-light-surface-container/90 dark:bg-dark-surface-container/90 backdrop-blur-md border border-light-outline dark:border-dark-outline text-[11px] font-label text-light-on-surface dark:text-dark-on-surface shadow-md`}
          >
            {bottomLeftHud}
          </div>
        )}

        <FullscreenToggleButton
          isFullscreen={isFullscreen}
          onToggle={() => setIsFullscreen((prev) => !prev)}
        />

        <MapCanvasContext.Provider value={canvasRenderer}>
          <MapContainer
            center={center}
            zoom={zoom}
            preferCanvas={true}
            renderer={canvasRenderer}
            scrollWheelZoom={true}
            style={{ height: '100%', width: '100%' }}
          >
            <MapFlyController target={flyTarget} />
            <MapSizeInvalidator isFullscreen={isFullscreen} />
            <ViewportBridge onViewportChange={handleViewport} />
            <MapTileLayers mode={layerMode} showLabels={showLabels} />

            {/* Lightweight Region Summary Pins when zoomed out (< 13) */}
            {isZoomedOut &&
              regionCounts.map((reg) => (
                <Marker
                  key={`region-${reg.district}`}
                  position={[reg.lat, reg.lng]}
                  icon={createRegionBadgeIcon(reg.district, reg.count)}
                  eventHandlers={{
                    click: () =>
                      setFlyTarget({
                        lat: reg.lat,
                        lng: reg.lng,
                        zoom: Math.max(14, minParcelZoom + 1),
                        nonce: Date.now(),
                      }),
                  }}
                />
              ))}

            {children}
          </MapContainer>
        </MapCanvasContext.Provider>
      </div>
    </div>
  );
};
