import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { buffer, lineString, polygon } from '@turf/turf';
import {
  AcquisitionParcelImpact,
  AcquisitionSelectionMode,
  GeoJsonPolygonGeometry,
  NearbyBoundary,
  RoadWaypoint,
} from '../../types';
import {
  FullscreenToggleButton,
  MapLayerMode,
  MapLayerToggle,
  MapSizeInvalidator,
  MapTileLayers,
} from './PropertyMap';
import {
  FlyTarget,
  MapFlyController,
  MapLocationSearch,
} from './MapLocationSearch';

interface AcquisitionMapProps {
  selectionMode: AcquisitionSelectionMode;
  waypoints: RoadWaypoint[];
  widthMeters: number;
  acquisitionPolygon?: GeoJsonPolygonGeometry | null;
  nearbyParcels: NearbyBoundary[];
  affectedParcels: AcquisitionParcelImpact[];
  canEdit: boolean;
  focusedParcelId?: string | null;
  focusTrigger?: number;
  onAddPoint?: (pt: RoadWaypoint) => void;
  onUpdatePoint?: (index: number, pt: RoadWaypoint) => void;
  onUndoPoint?: () => void;
  height?: string;
}

function geoJsonGeometryToLeafletPolygons(
  geom?: GeoJsonPolygonGeometry | null
): [number, number][][][] {
  if (!geom || !geom.coordinates) return [];
  if (geom.type === 'Polygon') {
    const rings = (geom.coordinates as number[][][]).map((ring) =>
      ring.map(([lng, lat]) => [lat, lng] as [number, number])
    );
    return rings.length > 0 ? [rings] : [];
  }
  if (geom.type === 'MultiPolygon') {
    return (geom.coordinates as number[][][][]).map((poly) =>
      poly.map((ring) =>
        ring.map(([lng, lat]) => [lat, lng] as [number, number])
      )
    );
  }
  return [];
}

const createHandleIcon = (
  index: number,
  mode: AcquisitionSelectionMode,
  total: number
) => {
  const isFirst = index === 0;
  const isLast = mode === 'CORRIDOR' && total > 1 && index === total - 1;
  const bg = isFirst ? '#10B981' : isLast ? '#EF4444' : '#F59E0B';
  const color = isLast ? '#FFFFFF' : '#041F24';
  const label =
    mode === 'CORRIDOR' ? (isFirst ? 'S' : isLast ? 'E' : String(index + 1)) : String(index + 1);

  return L.divIcon({
    className: 'geotrust-corner-handle',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:${color};border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-family:'Space Mono',monospace;font-size:12px;font-weight:700;line-height:1;">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
  });
};

const ClickBridge: React.FC<{
  canEdit: boolean;
  onAddPoint?: (pt: RoadWaypoint) => void;
  isDraggingRef: React.MutableRefObject<boolean>;
  lastDragEndAtRef: React.MutableRefObject<number>;
}> = ({ canEdit, onAddPoint, isDraggingRef, lastDragEndAtRef }) => {
  useMapEvents({
    click(e) {
      if (!canEdit || !onAddPoint) return;
      if (isDraggingRef.current) return;
      if (Date.now() - lastDragEndAtRef.current < 220) return;

      onAddPoint({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
};

const AcquisitionZoomTracker: React.FC<{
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

const BoundsSync: React.FC<{
  waypoints: RoadWaypoint[];
  nearbyParcels: NearbyBoundary[];
  focusedParcel: AcquisitionParcelImpact | null;
  focusTrigger?: number;
  sliceLayerRefs: React.MutableRefObject<Record<string, L.Polygon | null>>;
}> = ({
  waypoints,
  nearbyParcels,
  focusedParcel,
  focusTrigger,
  sliceLayerRefs,
}) => {
  const map = useMap();
  const fittedRef = useRef(false);

  useEffect(() => {
    if (fittedRef.current) return;
    const pts: [number, number][] = [];
    waypoints.forEach((w) => pts.push([w.lat, w.lng]));
    if (pts.length === 0) {
      nearbyParcels.forEach((p) => p.boundary.forEach((pt) => pts.push(pt)));
    }
    if (pts.length > 0) {
      fittedRef.current = true;
      map.fitBounds(L.latLngBounds(pts), { padding: [45, 45], maxZoom: 17 });
    }
  }, [map, waypoints, nearbyParcels]);

  useEffect(() => {
    if (!focusedParcel) return;
    const polyPts =
      focusedParcel.boundary.length >= 3
        ? focusedParcel.boundary
        : geoJsonGeometryToLeafletPolygons(
            focusedParcel.intersectionGeometry
          ).flat(2);

    if (polyPts.length > 0) {
      map.fitBounds(L.latLngBounds(polyPts), { padding: [60, 60], maxZoom: 18 });
    } else if (
      focusedParcel.latitude !== null &&
      focusedParcel.longitude !== null
    ) {
      map.setView([focusedParcel.latitude, focusedParcel.longitude], 18);
    }

    const timer = window.setTimeout(() => {
      sliceLayerRefs.current[focusedParcel.propertyId]?.openPopup();
    }, 240);

    return () => window.clearTimeout(timer);
  }, [focusedParcel, focusTrigger, map, sliceLayerRefs]);

  return null;
};

export const AcquisitionMap: React.FC<AcquisitionMapProps> = ({
  selectionMode,
  waypoints,
  widthMeters,
  acquisitionPolygon,
  nearbyParcels,
  affectedParcels,
  canEdit,
  focusedParcelId,
  focusTrigger,
  onAddPoint,
  onUpdatePoint,
  onUndoPoint,
  height = '540px',
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [currentZoom, setCurrentZoom] = useState(16);

  const isDraggingRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const sliceLayerRefs = useRef<Record<string, L.Polygon | null>>({});

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [isFullscreen]);

  const previewGeometry = useMemo<GeoJsonPolygonGeometry | null>(() => {
    if (acquisitionPolygon) return acquisitionPolygon;
    if (selectionMode === 'CORRIDOR') {
      if (waypoints.length < 2 || !Number.isFinite(widthMeters) || widthMeters <= 0) {
        return null;
      }
      try {
        const line = lineString(waypoints.map((w) => [w.lng, w.lat]));
        const buffered = buffer(line, widthMeters / 2, { units: 'meters' });
        if (
          buffered &&
          (buffered.geometry.type === 'Polygon' ||
            buffered.geometry.type === 'MultiPolygon')
        ) {
          return buffered.geometry as GeoJsonPolygonGeometry;
        }
      } catch {
        return null;
      }
    } else if (waypoints.length >= 3) {
      try {
        const ring: [number, number][] = waypoints.map((w) => [w.lng, w.lat]);
        ring.push([waypoints[0].lng, waypoints[0].lat]);
        const poly = polygon([ring]);
        return poly.geometry as GeoJsonPolygonGeometry;
      } catch {
        return null;
      }
    }
    return null;
  }, [acquisitionPolygon, selectionMode, waypoints, widthMeters]);

  const zonePolygons = useMemo(
    () => geoJsonGeometryToLeafletPolygons(previewGeometry),
    [previewGeometry]
  );

  const affectedIds = useMemo(
    () => new Set(affectedParcels.map((p) => p.propertyId)),
    [affectedParcels]
  );

  const focusedParcel = useMemo(
    () => affectedParcels.find((p) => p.propertyId === focusedParcelId) || null,
    [affectedParcels, focusedParcelId]
  );

  const linePositions = useMemo<[number, number][]>(
    () => waypoints.map((w) => [w.lat, w.lng]),
    [waypoints]
  );

  const initialCenter: [number, number] =
    waypoints.length > 0
      ? [waypoints[0].lat, waypoints[0].lng]
      : nearbyParcels.length > 0 && nearbyParcels[0].boundary.length > 0
      ? nearbyParcels[0].boundary[0]
      : [18.5204, 73.8567];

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
          : 'relative w-full rounded-xl border border-light-outline dark:border-dark-outline shadow-inner'
      } overflow-hidden bg-soft-sage/40 dark:bg-dark-surface ${
        layerMode === 'satellite' ? 'map-satellite-mode' : 'map-street-mode'
      }`}
    >
      <MapLayerToggle
        mode={layerMode}
        onChange={setLayerMode}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((p) => !p)}
        isFullscreen={isFullscreen}
      />

      {isFullscreen && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-14 left-3 sm:top-3 sm:left-14 z-[1050] flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-lg"
        >
          <span className="font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {selectionMode === 'POLYGON'
              ? `${waypoints.length} polygon corners`
              : `${waypoints.length} corridor pts (${widthMeters}m)`}{' '}
            • {affectedParcels.length} affected parcels
          </span>
          {canEdit && onUndoPoint && (
            <button
              type="button"
              disabled={waypoints.length === 0}
              onClick={onUndoPoint}
              className="px-2.5 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs text-light-on-surface dark:text-dark-on-surface disabled:opacity-40"
            >
              Undo Point
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="px-3 py-1 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold"
          >
            Done
          </button>
        </div>
      )}

      <FullscreenToggleButton
        isFullscreen={isFullscreen}
        onToggle={() => setIsFullscreen((p) => !p)}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-6 left-3 ${
          isFullscreen ? 'z-[1050]' : 'z-[400]'
        } hidden sm:flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-full bg-light-surface-container/90 dark:bg-dark-surface-container/90 backdrop-blur-md border border-light-outline dark:border-dark-outline text-[11px] font-label text-light-on-surface dark:text-dark-on-surface shadow-md`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]/50 border border-[#10B981]" />
          Registered Parcel
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]/40 border border-[#F59E0B]" />
          Govt Acquisition Zone
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#EF4444]/70 border border-[#DC2626]" />
          Affected Private Slice
        </span>
      </div>

      <MapContainer
        center={initialCenter}
        zoom={16}
        preferCanvas={true}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <MapFlyController target={flyTarget} />
        <AcquisitionZoomTracker onZoomChange={setCurrentZoom} />
        <MapSizeInvalidator isFullscreen={isFullscreen} />
        <MapTileLayers mode={layerMode} showLabels={showLabels} />
        <ClickBridge
          canEdit={canEdit}
          onAddPoint={onAddPoint}
          isDraggingRef={isDraggingRef}
          lastDragEndAtRef={lastDragEndAtRef}
        />
        <BoundsSync
          waypoints={waypoints}
          nearbyParcels={nearbyParcels}
          focusedParcel={focusedParcel}
          focusTrigger={focusTrigger}
          sliceLayerRefs={sliceLayerRefs}
        />

        {/* Existing Registered Parcels */}
        {nearbyParcels.map((parcel) => {
          if (parcel.boundary.length < 3) return null;
          const isAffected = affectedIds.has(parcel.id);
          const showPermanentLabel =
            currentZoom >= 14 || isAffected || parcel.id === focusedParcelId;
          return (
            <Polygon
              key={`parcel-${parcel.id}`}
              positions={parcel.boundary}
              pathOptions={
                isAffected
                  ? {
                      color: '#F59E0B',
                      fillColor: 'rgba(245, 158, 11, 0.14)',
                      fillOpacity: 0.14,
                      weight: 2,
                      dashArray: '5, 5',
                    }
                  : {
                      color: '#10B981',
                      fillColor: 'rgba(16, 185, 129, 0.16)',
                      fillOpacity: 0.16,
                      weight: 2,
                    }
              }
            >
              {showPermanentLabel ? (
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
          );
        })}

        {/* Proposed Government Acquisition Zone (Polygon or Corridor Buffer) */}
        {zonePolygons.map((rings, idx) => (
          <Polygon
            key={`acq-zone-${idx}`}
            positions={rings}
            interactive={false}
            pathOptions={{
              color: '#F59E0B',
              fillColor: '#FB923C',
              fillOpacity: 0.26,
              weight: 2.5,
            }}
          />
        ))}

        {/* Intersecting Slices in Crimson Red */}
        {affectedParcels.map((parcel) => {
          const slicePolys = geoJsonGeometryToLeafletPolygons(
            parcel.intersectionGeometry
          );
          return slicePolys.map((rings, ringIdx) => (
            <Polygon
              key={`slice-${parcel.propertyId}-${ringIdx}`}
              ref={(el) => {
                if (ringIdx === 0) {
                  sliceLayerRefs.current[parcel.propertyId] = el;
                }
              }}
              positions={rings}
              pathOptions={{
                color: '#DC2626',
                fillColor: '#EF4444',
                fillOpacity: 0.58,
                weight: 3,
              }}
            >
              <Popup>
                <div className="min-w-[230px] text-xs space-y-1">
                  <div className="font-bold text-[#DC2626]">
                    #{parcel.sequenceIndex} • Survey {parcel.surveyNumber}
                  </div>
                  <div>
                    <strong>Owner:</strong>{' '}
                    {parcel.owner?.fullName || 'Unassigned'}{' '}
                    {parcel.owner?.isKycVerified ? '✓ KYC' : ''}
                  </div>
                  {parcel.owner?.phone && (
                    <div>
                      <strong>Phone:</strong> {parcel.owner.phone}
                    </div>
                  )}
                  <div>
                    <strong>Affected:</strong> {parcel.affectedAreaSqm} sq.m (
                    {parcel.affectedAreaGuntha} Guntha •{' '}
                    {parcel.affectedPercentage}%)
                  </div>
                  <div className="font-bold text-[#1B6B4F]">
                    Compensation: ₹
                    {parcel.totalCompensationInr.toLocaleString('en-IN')}
                  </div>
                </div>
              </Popup>
            </Polygon>
          ));
        })}

        {/* Corridor Centerline (when in CORRIDOR mode) */}
        {selectionMode === 'CORRIDOR' && linePositions.length >= 2 && (
          <>
            <Polyline
              positions={linePositions}
              interactive={false}
              pathOptions={{ color: '#0F292E', weight: 6, opacity: 0.75 }}
            />
            <Polyline
              positions={linePositions}
              interactive={false}
              pathOptions={{
                color: '#FDE047',
                weight: 3,
                dashArray: '10, 8',
                opacity: 0.95,
              }}
            />
          </>
        )}

        {/* Draggable Corner / Waypoint Handles */}
        {waypoints.map((pt, idx) => (
          <Marker
            key={`pt-${idx}`}
            position={[pt.lat, pt.lng]}
            draggable={canEdit}
            icon={createHandleIcon(idx, selectionMode, waypoints.length)}
            eventHandlers={{
              dragstart() {
                isDraggingRef.current = true;
              },
              dragend(e) {
                isDraggingRef.current = false;
                lastDragEndAtRef.current = Date.now();
                if (!canEdit || !onUpdatePoint) return;
                const pos = e.target.getLatLng();
                onUpdatePoint(idx, {
                  lat: Number(pos.lat.toFixed(6)),
                  lng: Number(pos.lng.toFixed(6)),
                });
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -14]}>
              <span className="font-mono text-[11px]">
                Pt {idx + 1} ({pt.lat.toFixed(5)}, {pt.lng.toFixed(5)})
              </span>
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
    </div>
  );
};
