import React, { useEffect, useMemo, useRef } from 'react';
import {
  Marker,
  Polygon,
  Polyline,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { buffer, lineString, polygon } from '@turf/turf';
import {
  AcquisitionParcelImpact,
  AcquisitionSelectionMode,
  GeoJsonPolygonGeometry,
  RoadWaypoint,
} from '../../types';
import { useSharedMapCanvasRenderer } from './BaseParcelMap';

interface AcquisitionDrawLayerProps {
  selectionMode: AcquisitionSelectionMode;
  waypoints: RoadWaypoint[];
  widthMeters: number;
  acquisitionPolygon?: GeoJsonPolygonGeometry | null;
  affectedParcels: AcquisitionParcelImpact[];
  canEdit: boolean;
  focusedParcelId?: string | null;
  focusTrigger?: number;
  onAddPoint?: (pt: RoadWaypoint) => void;
  onUpdatePoint?: (index: number, pt: RoadWaypoint) => void;
}

export function geoJsonGeometryToLeafletPolygons(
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
    mode === 'CORRIDOR'
      ? isFirst
        ? 'S'
        : isLast
        ? 'E'
        : String(index + 1)
      : String(index + 1);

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
  const cbRef = useRef(onAddPoint);
  cbRef.current = onAddPoint;

  useMapEvents({
    click(e) {
      if (!canEdit || !cbRef.current) return;
      if (isDraggingRef.current) return;
      if (Date.now() - lastDragEndAtRef.current < 220) return;

      cbRef.current({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
};

const FocusParcelSync: React.FC<{
  focusedParcel: AcquisitionParcelImpact | null;
  focusTrigger?: number;
  sliceLayerRefs: React.MutableRefObject<Record<string, L.Polygon | null>>;
}> = ({ focusedParcel, focusTrigger, sliceLayerRefs }) => {
  const map = useMap();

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

export const AcquisitionDrawLayer: React.FC<AcquisitionDrawLayerProps> = React.memo(({
  selectionMode,
  waypoints,
  widthMeters,
  acquisitionPolygon,
  affectedParcels,
  canEdit,
  focusedParcelId,
  focusTrigger,
  onAddPoint,
  onUpdatePoint,
}) => {
  const canvasRenderer = useSharedMapCanvasRenderer();
  const isDraggingRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const sliceLayerRefs = useRef<Record<string, L.Polygon | null>>({});

  // Render simple visual preview of drawn corridor/polygon (zero parcel intersection runs here!)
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

  const focusedParcel = useMemo(
    () => affectedParcels.find((p) => p.propertyId === focusedParcelId) || null,
    [affectedParcels, focusedParcelId]
  );

  const linePositions = useMemo<[number, number][]>(
    () => waypoints.map((w) => [w.lat, w.lng]),
    [waypoints]
  );

  return (
    <>
      <ClickBridge
        canEdit={canEdit}
        onAddPoint={onAddPoint}
        isDraggingRef={isDraggingRef}
        lastDragEndAtRef={lastDragEndAtRef}
      />

      <FocusParcelSync
        focusedParcel={focusedParcel}
        focusTrigger={focusTrigger}
        sliceLayerRefs={sliceLayerRefs}
      />

      {/* Proposed Government Acquisition Zone */}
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
            ...(canvasRenderer ? { renderer: canvasRenderer } : {}),
          }}
        />
      ))}

      {/* Pre-computed Crimson Intersection Slices from explicit Analyze Alignment */}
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
              ...(canvasRenderer ? { renderer: canvasRenderer } : {}),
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
                  {parcel.affectedAreaGuntha} Guntha • {parcel.affectedPercentage}%)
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
            pathOptions={{
              color: '#0F292E',
              weight: 6,
              opacity: 0.75,
              ...(canvasRenderer ? { renderer: canvasRenderer } : {}),
            }}
          />
          <Polyline
            positions={linePositions}
            interactive={false}
            pathOptions={{
              color: '#FDE047',
              weight: 3,
              dashArray: '10, 8',
              opacity: 0.95,
              ...(canvasRenderer ? { renderer: canvasRenderer } : {}),
            }}
          />
        </>
      )}

      {/* Draggable Waypoint / Corner Markers */}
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
        />
      ))}
    </>
  );
});
