import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  Marker,
  Polygon,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import {
  area,
  bbox,
  difference,
  featureCollection,
  intersect,
  polygon,
} from '@turf/turf';
import type { Feature, MultiPolygon, Polygon as GeoPolygon } from 'geojson';
import {
  FullscreenToggleButton,
  MapLayerMode,
  MapLayerToggle,
  MapSizeInvalidator,
  MapTileLayers,
} from './PropertyMap';

export interface ComputedPartitionGeometry {
  buyerBoundary: [number, number][];
  buyerAreaSqm: number;
  sellerBoundary: [number, number][];
  sellerAreaSqm: number;
}

interface PartitionSplitMapProps {
  parentBoundary: [number, number][];
  parentSurveyNumber: string;
  readOnly?: boolean;
  buyerBoundary?: [number, number][];
  sellerBoundary?: [number, number][];
  buyerSurveyLabel?: string;
  sellerSurveyLabel?: string;
  onPartitionComputed?: (result: ComputedPartitionGeometry | null) => void;
  height?: string;
}

function toGeoPoly(pts: [number, number][]): Feature<GeoPolygon> | null {
  if (!Array.isArray(pts) || pts.length < 3) return null;
  const ring: [number, number][] = pts.map(([lat, lng]) => [lng, lat]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }
  try {
    const p = polygon([ring]);
    return area(p) > 0.5 ? p : null;
  } catch {
    return null;
  }
}

function extractLargestRingLatLng(
  feat: Feature<GeoPolygon | MultiPolygon> | null
): { ring: [number, number][]; sqMeters: number } | null {
  if (!feat || !feat.geometry) return null;
  const toLatLng = (coords: number[][]): [number, number][] =>
    coords
      .slice(0, -1)
      .map(([lng, lat]) => [Number(lat.toFixed(6)), Number(lng.toFixed(6))]);

  if (feat.geometry.type === 'Polygon') {
    const ring = toLatLng(feat.geometry.coordinates[0] || []);
    if (ring.length < 3) return null;
    return { ring, sqMeters: Number(area(feat).toFixed(2)) };
  }

  if (feat.geometry.type === 'MultiPolygon') {
    let bestRing: [number, number][] = [];
    let bestArea = 0;
    for (const polyCoords of feat.geometry.coordinates) {
      try {
        const single = polygon(polyCoords);
        const a = area(single);
        if (a > bestArea) {
          bestArea = a;
          bestRing = toLatLng(polyCoords[0] || []);
        }
      } catch {
        // Ignore degenerate island
      }
    }
    if (bestRing.length < 3) return null;
    return { ring: bestRing, sqMeters: Number(bestArea.toFixed(2)) };
  }

  return null;
}

const createCutHandleIcon = (index: number) =>
  L.divIcon({
    className: 'geotrust-corner-handle',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:#0EA5E9;color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-family:'Space Mono',monospace;font-size:11px;font-weight:700;">${index + 1}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

const FitParentBounds: React.FC<{ parentBoundary: [number, number][] }> = ({
  parentBoundary,
}) => {
  const map = useMap();
  useEffect(() => {
    if (parentBoundary.length >= 3) {
      map.fitBounds(L.latLngBounds(parentBoundary), {
        padding: [36, 36],
        maxZoom: 18,
      });
    }
  }, [map, parentBoundary]);
  return null;
};

const ClickBridge: React.FC<{
  enabled: boolean;
  onAddCorner: (pt: [number, number]) => void;
  isDraggingRef: React.MutableRefObject<boolean>;
  lastDragEndAtRef: React.MutableRefObject<number>;
}> = ({ enabled, onAddCorner, isDraggingRef, lastDragEndAtRef }) => {
  useMapEvents({
    click(e) {
      if (!enabled) return;
      if (isDraggingRef.current) return;
      if (Date.now() - lastDragEndAtRef.current < 220) return;
      onAddCorner([
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      ]);
    },
  });
  return null;
};

export const PartitionSplitMap: React.FC<PartitionSplitMapProps> = ({
  parentBoundary,
  parentSurveyNumber,
  readOnly = false,
  buyerBoundary: propBuyerBoundary,
  sellerBoundary: propSellerBoundary,
  buyerSurveyLabel = 'Buyer Slice',
  sellerSurveyLabel = 'Seller Retained',
  onPartitionComputed,
  height = '380px',
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cutCorners, setCutCorners] = useState<[number, number][]>([]);

  const isDraggingRef = useRef(false);
  const lastDragEndAtRef = useRef(0);

  const parentPoly = useMemo(() => toGeoPoly(parentBoundary), [parentBoundary]);

  const computed = useMemo<ComputedPartitionGeometry | null>(() => {
    if (readOnly) return null;
    if (!parentPoly || cutCorners.length < 3) return null;

    const cutPoly = toGeoPoly(cutCorners);
    if (!cutPoly) return null;

    try {
      const buyerRaw = intersect(featureCollection([parentPoly, cutPoly]));
      const buyerExtracted = extractLargestRingLatLng(
        buyerRaw as Feature<GeoPolygon | MultiPolygon> | null
      );
      if (!buyerExtracted || buyerExtracted.sqMeters < 1) return null;

      const buyerClosed = toGeoPoly(buyerExtracted.ring);
      if (!buyerClosed) return null;

      const sellerRaw = difference(featureCollection([parentPoly, buyerClosed]));
      const sellerExtracted = extractLargestRingLatLng(
        sellerRaw as Feature<GeoPolygon | MultiPolygon> | null
      );
      if (!sellerExtracted || sellerExtracted.sqMeters < 1) return null;

      return {
        buyerBoundary: buyerExtracted.ring,
        buyerAreaSqm: buyerExtracted.sqMeters,
        sellerBoundary: sellerExtracted.ring,
        sellerAreaSqm: sellerExtracted.sqMeters,
      };
    } catch {
      return null;
    }
  }, [readOnly, parentPoly, cutCorners]);

  useEffect(() => {
    if (!readOnly && onPartitionComputed) {
      onPartitionComputed(computed);
    }
  }, [readOnly, computed, onPartitionComputed]);

  const applyPresetSplit = (direction: 'VERTICAL' | 'HORIZONTAL') => {
    if (!parentPoly) return;
    const [minLng, minLat, maxLng, maxLat] = bbox(parentPoly);
    const padLat = (maxLat - minLat) * 0.15;
    const padLng = (maxLng - minLng) * 0.15;

    if (direction === 'VERTICAL') {
      const midLng = (minLng + maxLng) / 2;
      setCutCorners([
        [Number((minLat - padLat).toFixed(6)), Number((minLng - padLng).toFixed(6))],
        [Number((maxLat + padLat).toFixed(6)), Number((minLng - padLng).toFixed(6))],
        [Number((maxLat + padLat).toFixed(6)), Number(midLng.toFixed(6))],
        [Number((minLat - padLat).toFixed(6)), Number(midLng.toFixed(6))],
      ]);
    } else {
      const midLat = (minLat + maxLat) / 2;
      setCutCorners([
        [Number(midLat.toFixed(6)), Number((minLng - padLng).toFixed(6))],
        [Number((maxLat + padLat).toFixed(6)), Number((minLng - padLng).toFixed(6))],
        [Number((maxLat + padLat).toFixed(6)), Number((maxLng + padLng).toFixed(6))],
        [Number(midLat.toFixed(6)), Number((maxLng + padLng).toFixed(6))],
      ]);
    }
  };

  const displayBuyer = readOnly ? propBuyerBoundary || [] : computed?.buyerBoundary || [];
  const displaySeller = readOnly
    ? propSellerBoundary || []
    : computed?.sellerBoundary || [];

  const center: [number, number] =
    parentBoundary.length > 0 ? parentBoundary[0] : [18.5204, 73.8567];

  return (
    <div className="flex flex-col gap-2">
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPresetSplit('VERTICAL')}
              className="px-3 py-1 rounded-full bg-soft-sky dark:bg-soft-sky/15 text-on-soft-sky dark:text-soft-sky font-label text-xs hover:opacity-90"
            >
              50/50 Vertical Split
            </button>
            <button
              type="button"
              onClick={() => applyPresetSplit('HORIZONTAL')}
              className="px-3 py-1 rounded-full bg-soft-sky dark:bg-soft-sky/15 text-on-soft-sky dark:text-soft-sky font-label text-xs hover:opacity-90"
            >
              50/50 Horizontal Split
            </button>
            <button
              type="button"
              disabled={cutCorners.length === 0}
              onClick={() => setCutCorners((p) => p.slice(0, -1))}
              className="px-2.5 py-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs disabled:opacity-40"
            >
              Undo Cut Pt
            </button>
            <button
              type="button"
              disabled={cutCorners.length === 0}
              onClick={() => setCutCorners([])}
              className="px-2.5 py-1 rounded-full border border-on-soft-coral/35 text-on-soft-coral dark:text-soft-coral font-label text-xs disabled:opacity-40"
            >
              Reset Split
            </button>
          </div>
          <span className="font-mono text-[11px] text-light-on-surface-variant">
            Click 3+ points or use 50/50 preset &amp; drag handles
          </span>
        </div>
      )}

      <div
        style={isFullscreen ? { height: '100vh', width: '100vw' } : { height }}
        className={`${
          isFullscreen
            ? 'fixed inset-0 z-[9999] w-screen h-screen rounded-none'
            : 'relative w-full rounded-xl border border-light-outline dark:border-dark-outline'
        } overflow-hidden bg-soft-sage/40 dark:bg-dark-surface`}
      >
        <MapLayerToggle
          mode={layerMode}
          onChange={setLayerMode}
          showLabels={showLabels}
          onToggleLabels={() => setShowLabels((p) => !p)}
        />
        <FullscreenToggleButton
          isFullscreen={isFullscreen}
          onToggle={() => setIsFullscreen((p) => !p)}
        />

        <MapContainer
          center={center}
          zoom={17}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
        >
          <MapSizeInvalidator isFullscreen={isFullscreen} />
          <MapTileLayers mode={layerMode} showLabels={showLabels} />
          <FitParentBounds parentBoundary={parentBoundary} />
          <ClickBridge
            enabled={!readOnly}
            onAddCorner={(pt) => setCutCorners((p) => [...p, pt])}
            isDraggingRef={isDraggingRef}
            lastDragEndAtRef={lastDragEndAtRef}
          />

          {/* Parent Parcel Outline */}
          {parentBoundary.length >= 3 && (
            <Polygon
              positions={parentBoundary}
              pathOptions={{
                color: '#10B981',
                fillOpacity: 0.08,
                weight: 2.5,
                dashArray: '6, 5',
              }}
            >
              <Tooltip direction="top">Parent Survey {parentSurveyNumber}</Tooltip>
            </Polygon>
          )}

          {/* Buyer Allocated Sub-Parcel */}
          {displayBuyer.length >= 3 && (
            <Polygon
              positions={displayBuyer}
              pathOptions={{
                color: '#0284C7',
                fillColor: '#0EA5E9',
                fillOpacity: 0.42,
                weight: 3,
              }}
            >
              <Tooltip permanent direction="center" className="geotrust-parcel-label">
                <span>{buyerSurveyLabel}</span>
              </Tooltip>
            </Polygon>
          )}

          {/* Seller Retained Sub-Parcel */}
          {displaySeller.length >= 3 && (
            <Polygon
              positions={displaySeller}
              pathOptions={{
                color: '#D97706',
                fillColor: '#F59E0B',
                fillOpacity: 0.34,
                weight: 3,
              }}
            >
              <Tooltip permanent direction="center" className="geotrust-parcel-label">
                <span>{sellerSurveyLabel}</span>
              </Tooltip>
            </Polygon>
          )}

          {/* Draggable Cut Handles */}
          {!readOnly &&
            cutCorners.map((pt, idx) => (
              <Marker
                key={`cut-${idx}`}
                position={pt}
                draggable={true}
                icon={createCutHandleIcon(idx)}
                eventHandlers={{
                  dragstart() {
                    isDraggingRef.current = true;
                  },
                  dragend(e) {
                    isDraggingRef.current = false;
                    lastDragEndAtRef.current = Date.now();
                    const pos = e.target.getLatLng();
                    setCutCorners((prev) =>
                      prev.map((c, i) =>
                        i === idx
                          ? [
                              Number(pos.lat.toFixed(6)),
                              Number(pos.lng.toFixed(6)),
                            ]
                          : c
                      )
                    );
                  },
                }}
              />
            ))}
        </MapContainer>
      </div>
    </div>
  );
};
