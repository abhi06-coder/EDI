import React, { useCallback, useMemo } from 'react';
import type L from 'leaflet';
import {
  AcquisitionParcelImpact,
  AcquisitionSelectionMode,
  GeoJsonPolygonGeometry,
  NearbyBoundary,
  RegionParcelCount,
  RoadWaypoint,
  ViewportBoundsQuery,
} from '../../types';
import {
  ParcelWithMeta,
  precomputeParcelMeta,
} from '../../hooks/useViewportParcels';
import { BaseParcelMap } from './BaseParcelMap';
import { ParcelPolygonLayer } from './ParcelPolygonLayer';
import { AcquisitionDrawLayer } from './AcquisitionDrawLayer';
import { FlyTarget } from './MapLocationSearch';

interface AcquisitionMapProps {
  selectionMode: AcquisitionSelectionMode;
  waypoints: RoadWaypoint[];
  widthMeters: number;
  acquisitionPolygon?: GeoJsonPolygonGeometry | null;
  nearbyParcels: NearbyBoundary[];
  viewportParcels?: ParcelWithMeta<NearbyBoundary>[];
  regionCounts?: RegionParcelCount[];
  currentZoom?: number;
  visibleBounds?: ViewportBoundsQuery | null;
  loadingParcels?: boolean;
  onViewportChange?: (bounds: ViewportBoundsQuery, zoom: number) => void;
  externalFlyTarget?: FlyTarget | null;
  minParcelZoom?: number;
  affectedParcels: AcquisitionParcelImpact[];
  canEdit: boolean;
  focusedParcelId?: string | null;
  focusTrigger?: number;
  onAddPoint?: (pt: RoadWaypoint) => void;
  onUpdatePoint?: (index: number, pt: RoadWaypoint) => void;
  onUndoPoint?: () => void;
  height?: string;
}

export const AcquisitionMap: React.FC<AcquisitionMapProps> = ({
  selectionMode,
  waypoints,
  widthMeters,
  acquisitionPolygon,
  nearbyParcels,
  viewportParcels,
  regionCounts = [],
  currentZoom,
  visibleBounds = null,
  loadingParcels = false,
  onViewportChange,
  externalFlyTarget = null,
  minParcelZoom = 1,
  affectedParcels,
  canEdit,
  focusedParcelId,
  focusTrigger,
  onAddPoint,
  onUpdatePoint,
  height = '540px',
}) => {
  const activeParcelMetas = useMemo(() => {
    if (viewportParcels) return viewportParcels;
    return precomputeParcelMeta(nearbyParcels);
  }, [nearbyParcels, viewportParcels]);

  const affectedIds = useMemo(
    () => new Set(affectedParcels.map((p) => p.propertyId)),
    [affectedParcels]
  );

  const getParcelStyle = useCallback(
    (parcel: NearbyBoundary, _isSelected: boolean): L.PathOptions => {
      if (affectedIds.has(parcel.id)) {
        return {
          color: '#F59E0B',
          fillColor: '#F59E0B',
          fillOpacity: 0.45,
          weight: 2.5,
          dashArray: '5, 5',
        };
      }
      return {
        color: '#34D399',
        fillColor: '#10B981',
        fillOpacity: 0.45,
        weight: 2.5,
      };
    },
    [affectedIds]
  );

  const fitParcels = useMemo(
    () =>
      activeParcelMetas.map((m) => ({
        district: m.item.district,
        village: m.item.village,
        coords: m.coords,
        centroid: m.centroid,
        bbox: m.bbox,
      })),
    [activeParcelMetas]
  );

  const initialCenter: [number, number] = useMemo(() => {
    if (waypoints.length > 0) return [waypoints[0].lat, waypoints[0].lng];
    if (regionCounts.length > 0) return [19.25, 74.2];
    const first = activeParcelMetas.find((p) => p.centroid);
    return first?.centroid || [19.25, 74.2];
  }, [activeParcelMetas, regionCounts, waypoints]);

  const initialZoom = waypoints.length > 0 ? 15 : canEdit ? 8 : 8;

  const legendHud = (
    <>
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
    </>
  );

  return (
    <BaseParcelMap
      center={initialCenter}
      zoom={initialZoom}
      height={height}
      minParcelZoom={minParcelZoom}
      currentZoom={currentZoom}
      parcelCountInView={activeParcelMetas.length}
      loadingParcels={loadingParcels}
      regionCounts={regionCounts}
      fitParcels={fitParcels}
      onViewportChange={onViewportChange}
      externalFlyTarget={externalFlyTarget}
      bottomLeftHud={legendHud}
    >
      <ParcelPolygonLayer
        parcels={activeParcelMetas}
        zoom={currentZoom ?? initialZoom}
        visibleBounds={visibleBounds}
        minRenderZoom={1}
        inlineLabelZoom={15}
        getPolygonStyle={getParcelStyle}
      />

      <AcquisitionDrawLayer
        selectionMode={selectionMode}
        waypoints={waypoints}
        widthMeters={widthMeters}
        acquisitionPolygon={acquisitionPolygon}
        affectedParcels={affectedParcels}
        canEdit={canEdit}
        focusedParcelId={focusedParcelId}
        focusTrigger={focusTrigger}
        onAddPoint={onAddPoint}
        onUpdatePoint={onUpdatePoint}
      />
    </BaseParcelMap>
  );
};
