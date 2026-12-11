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
import { buffer, lineString } from '@turf/turf';
import {
  AffectedParcelImpact,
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

interface RoadCorridorMapProps {
  waypoints: RoadWaypoint[];
  widthMeters: number;
  corridorPolygon?: GeoJsonPolygonGeometry | null;
  nearbyParcels: NearbyBoundary[];
  affectedParcels: AffectedParcelImpact[];
  canEdit: boolean;
  focusedParcelId?: string | null;
  focusTrigger?: number;
  onAddWaypoint?: (pt: RoadWaypoint) => void;
  onUpdateWaypoint?: (index: number, pt: RoadWaypoint) => void;
  onUndoWaypoint?: () => void;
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

const createWaypointIcon = (index: number, isStart: boolean, isEnd: boolean) => {
  const bg = isStart ? '#10B981' : isEnd ? '#EF4444' : '#F59E0B';
  const textColor = isEnd ? '#FFFFFF' : '#041F24';
  const label = isStart ? 'S' : isEnd ? 'E' : String(index + 1);

  return L.divIcon({
    className: 'geotrust-corner-handle',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:${textColor};border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-family:'Space Mono',monospace;font-size:12px;font-weight:700;line-height:1;">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
  });
};

const MapClickBridge: React.FC<{
  canEdit: boolean;
  onAddWaypoint?: (pt: RoadWaypoint) => void;
  isDraggingRef: React.MutableRefObject<boolean>;
  lastDragEndAtRef: React.MutableRefObject<number>;
}> = ({ canEdit, onAddWaypoint, isDraggingRef, lastDragEndAtRef }) => {
  useMapEvents({
    click(e) {
      if (!canEdit || !onAddWaypoint) return;
      if (isDraggingRef.current) return;
      if (Date.now() - lastDragEndAtRef.current < 220) return;

      onAddWaypoint({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
};

const MapBoundsSync: React.FC<{
  waypoints: RoadWaypoint[];
  nearbyParcels: NearbyBoundary[];
  focusedParcel: AffectedParcelImpact | null;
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
  const hasAutoFittedRef = useRef(false);

  // Fit to loaded road waypoints or parcels once when no road is focused yet
  useEffect(() => {
    if (hasAutoFittedRef.current) return;

    const pts: [number, number][] = [];
    waypoints.forEach((w) => pts.push([w.lat, w.lng]));
    if (pts.length === 0) {
      nearbyParcels.forEach((p) => {
        p.boundary.forEach((pt) => pts.push(pt));
      });
    }

    if (pts.length > 0) {
      hasAutoFittedRef.current = true;
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 17 });
    }
  }, [map, waypoints, nearbyParcels]);

  // Fit bounds & open popup when user clicks "Locate on Map"
  useEffect(() => {
    if (!focusedParcel) return;

    const polyPts =
      focusedParcel.boundary.length >= 3
        ? focusedParcel.boundary
        : geoJsonGeometryToLeafletPolygons(
            focusedParcel.intersectionGeometry
          ).flat(2);

    if (polyPts.length > 0) {
      const bounds = L.latLngBounds(polyPts);
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 18 });
    } else if (
      focusedParcel.latitude !== null &&
      focusedParcel.longitude !== null
    ) {
      map.setView([focusedParcel.latitude, focusedParcel.longitude], 18);
    }

    const timer = window.setTimeout(() => {
      const layer = sliceLayerRefs.current[focusedParcel.propertyId];
      if (layer) {
        layer.openPopup();
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [focusedParcel, focusTrigger, map, sliceLayerRefs]);

  return null;
};

export const RoadCorridorMap: React.FC<RoadCorridorMapProps> = ({
  waypoints,
  widthMeters,
  corridorPolygon,
  nearbyParcels,
  affectedParcels,
  canEdit,
  focusedParcelId,
  focusTrigger,
  onAddWaypoint,
  onUpdateWaypoint,
  onUndoWaypoint,
  height = '520px',
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const canvasRenderer = useMemo(() => L.canvas({ padding: 0.5 }), []);

  const isDraggingRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const sliceLayerRefs = useRef<Record<string, L.Polygon | null>>({});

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

  // Real-time client buffer preview when waypoints change, falling back to saved/server geometry
  const previewBufferGeometry = useMemo<GeoJsonPolygonGeometry | null>(() => {
    if (corridorPolygon) return corridorPolygon;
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
      // Ignore invalid intermediate line
    }
    return null;
  }, [corridorPolygon, waypoints, widthMeters]);

  const bufferPolygons = useMemo(
    () => geoJsonGeometryToLeafletPolygons(previewBufferGeometry),
    [previewBufferGeometry]
  );

  const affectedIds = useMemo(
    () => new Set(affectedParcels.map((p) => p.propertyId)),
    [affectedParcels]
  );

  const focusedParcel = useMemo(
    () => affectedParcels.find((p) => p.propertyId === focusedParcelId) || null,
    [affectedParcels, focusedParcelId]
  );

  const centerlinePositions = useMemo<[number, number][]>(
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
        onToggleLabels={() => setShowLabels((prev) => !prev)}
        isFullscreen={isFullscreen}
      />

      {isFullscreen && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-14 left-3 sm:top-3 sm:left-14 z-[1050] flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-lg"
        >
          <span className="font-mono text-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {waypoints.length} waypoints • {widthMeters}m RoW • {affectedParcels.length}{' '}
            affected parcels
          </span>
          {canEdit && onUndoWaypoint && (
            <button
              type="button"
              disabled={waypoints.length === 0}
              onClick={onUndoWaypoint}
              className="px-2.5 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald disabled:opacity-40"
            >
              Undo Point
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold"
          >
            Done
          </button>
        </div>
      )}

      <FullscreenToggleButton
        isFullscreen={isFullscreen}
        onToggle={() => setIsFullscreen((prev) => !prev)}
      />

      {/* Legend Pill */}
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
          RoW Buffer ({widthMeters}m)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#EF4444]/70 border border-[#DC2626]" />
          Affected Slice
        </span>
      </div>

      <MapContainer
        center={initialCenter}
        zoom={16}
        preferCanvas={true}
        renderer={canvasRenderer}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <MapFlyController target={flyTarget} />
        <MapSizeInvalidator isFullscreen={isFullscreen} />
        <MapTileLayers mode={layerMode} showLabels={showLabels} />
        <MapClickBridge
          canEdit={canEdit}
          onAddWaypoint={onAddWaypoint}
          isDraggingRef={isDraggingRef}
          lastDragEndAtRef={lastDragEndAtRef}
        />
        <MapBoundsSync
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
                        renderer: canvasRenderer,
                      }
                    : {
                        color: '#10B981',
                        fillColor: 'rgba(16, 185, 129, 0.16)',
                        fillOpacity: 0.16,
                        weight: 2,
                        renderer: canvasRenderer,
                      }
                }
              >
                <Tooltip sticky direction="top" opacity={0.9}>
                  <span className="font-mono text-[11px] font-semibold">
                    Survey {parcel.surveyNumber}
                  </span>
                </Tooltip>
              </Polygon>
          );
        })}

        {/* Right-of-Way Corridor Buffer */}
        {bufferPolygons.map((rings, idx) => (
          <Polygon
            key={`corridor-buffer-${idx}`}
            positions={rings}
            interactive={false}
            pathOptions={{
              color: '#F59E0B',
              fillColor: '#FB923C',
              fillOpacity: 0.24,
              weight: 2,
            }}
          />
        ))}

        {/* Intersecting Parcel Slices Highlighted in Crimson Red */}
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
                <div className="min-w-[210px] text-xs space-y-1">
                  <div className="font-bold text-[#DC2626]">
                    #{parcel.chainageIndex} • Survey {parcel.surveyNumber}
                  </div>
                  <div>
                    <strong>Owner:</strong>{' '}
                    {parcel.owner?.fullName || 'Unassigned'}
                  </div>
                  {parcel.owner?.phone && (
                    <div>
                      <strong>Phone:</strong> {parcel.owner.phone}
                    </div>
                  )}
                  <div>
                    <strong>Affected:</strong> {parcel.affectedAreaGuntha} Guntha (
                    {parcel.affectedAreaSqm} sq.m)
                  </div>
                  <div>
                    <strong>Impact:</strong> {parcel.affectedPercentage}% (
                    {parcel.impactSeverity.replace(/_/g, ' ')})
                  </div>
                </div>
              </Popup>
            </Polygon>
          ));
        })}

        {/* Proposed Road Centerline (Highway Dashed Line) */}
        {centerlinePositions.length >= 2 && (
          <>
            <Polyline
              positions={centerlinePositions}
              interactive={false}
              pathOptions={{
                color: '#0F292E',
                weight: 6,
                opacity: 0.75,
              }}
            />
            <Polyline
              positions={centerlinePositions}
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

        {/* Waypoint Markers (Draggable for Officers/Admins) */}
        {waypoints.map((pt, idx) => (
          <Marker
            key={`wp-${idx}`}
            position={[pt.lat, pt.lng]}
            draggable={canEdit}
            icon={createWaypointIcon(
              idx,
              idx === 0,
              waypoints.length > 1 && idx === waypoints.length - 1
            )}
            eventHandlers={{
              dragstart() {
                isDraggingRef.current = true;
              },
              dragend(e) {
                isDraggingRef.current = false;
                lastDragEndAtRef.current = Date.now();
                if (!canEdit || !onUpdateWaypoint) return;
                const pos = e.target.getLatLng();
                onUpdateWaypoint(idx, {
                  lat: Number(pos.lat.toFixed(6)),
                  lng: Number(pos.lng.toFixed(6)),
                });
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -14]}>
              <span className="font-mono text-[11px]">
                WP {idx + 1} ({pt.lat.toFixed(5)}, {pt.lng.toFixed(5)})
              </span>
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
    </div>
  );
};
