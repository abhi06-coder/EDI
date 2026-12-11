import React, { useMemo } from 'react';
import { Marker, Polygon, Popup, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import { ViewportBoundsQuery } from '../../types';
import {
  isBboxInViewport,
  ParcelGeoShape,
  ParcelWithMeta,
} from '../../hooks/useViewportParcels';
import { useSharedMapCanvasRenderer } from './BaseParcelMap';

interface ParcelPolygonLayerProps<T extends ParcelGeoShape> {
  parcels: ParcelWithMeta<T>[];
  zoom: number;
  visibleBounds: ViewportBoundsQuery | null;
  selectedId?: string | null;
  minRenderZoom?: number;
  inlineLabelZoom?: number;
  maxInlineLabels?: number;
  getPolygonStyle?: (parcel: T, isSelected: boolean) => L.PathOptions;
  onSelectParcel?: (parcel: T) => void;
  renderPopup?: (parcel: T) => React.ReactNode;
}

const DEFAULT_PARCEL_STYLE: L.PathOptions = {
  color: '#10B981',
  fillColor: 'rgba(16, 185, 129, 0.18)',
  fillOpacity: 0.18,
  weight: 2,
};

function createInlineSurveyLabelIcon(surveyNumber: string) {
  const escaped = surveyNumber
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return L.divIcon({
    className: 'geotrust-inline-parcel-label',
    html: `<span style="display:inline-block;padding:1px 7px;border-radius:9999px;background:rgba(15,41,46,0.88);color:#FCD34D;border:1px solid rgba(245,158,11,0.7);font-family:'Space Mono',monospace;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);pointer-events:none;transform:translate(-50%,-50%);">${escaped}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function ParcelPolygonLayerInner<T extends ParcelGeoShape>({
  parcels,
  zoom,
  visibleBounds,
  selectedId = null,
  minRenderZoom = 13,
  inlineLabelZoom = 15,
  maxInlineLabels = 60,
  getPolygonStyle,
  onSelectParcel,
  renderPopup,
}: ParcelPolygonLayerProps<T>) {
  const canvasRenderer = useSharedMapCanvasRenderer();

  const labelParcels = useMemo(() => {
    if (zoom < inlineLabelZoom) return [];
    const inView: ParcelWithMeta<T>[] = [];
    for (const p of parcels) {
      if (!p.centroid) continue;
      if (isBboxInViewport(p.bbox, visibleBounds)) {
        inView.push(p);
        if (inView.length >= maxInlineLabels) break;
      }
    }
    return inView;
  }, [inlineLabelZoom, maxInlineLabels, parcels, visibleBounds, zoom]);

  if (zoom < minRenderZoom || parcels.length === 0) {
    return null;
  }

  return (
    <>
      {parcels.map((entry) => {
        if (entry.coords.length < 3) return null;
        const parcel = entry.item;
        const isSelected = selectedId === parcel.id;
        const style = getPolygonStyle
          ? getPolygonStyle(parcel, isSelected)
          : DEFAULT_PARCEL_STYLE;

        return (
          <React.Fragment key={`parcel-poly-${parcel.id}`}>
            {isSelected && (
              <Polygon
                positions={entry.coords}
                interactive={false}
                pathOptions={{
                  color: '#FFFFFF',
                  fill: false,
                  weight: 6,
                  opacity: 0.9,
                  ...(canvasRenderer ? { renderer: canvasRenderer } : {}),
                }}
              />
            )}

            <Polygon
              positions={entry.coords}
              pathOptions={{
                ...style,
                ...(canvasRenderer ? { renderer: canvasRenderer } : {}),
              }}
              eventHandlers={
                onSelectParcel
                  ? {
                      click: () => onSelectParcel(parcel),
                    }
                  : undefined
              }
            >
              {/* Hover-only sticky tooltip at zoom 13-14; inline centroid labels handle zoom >= 15 */}
              <Tooltip sticky direction="top" opacity={0.92}>
                <span className="font-mono text-[11px] font-semibold">
                  Survey {parcel.surveyNumber}
                </span>
              </Tooltip>

              {renderPopup && <Popup>{renderPopup(parcel)}</Popup>}
            </Polygon>
          </React.Fragment>
        );
      })}

      {/* Viewport-culled inline survey labels rendered strictly at zoom >= 15 */}
      {labelParcels.map((entry) =>
        entry.centroid ? (
          <Marker
            key={`inline-lbl-${entry.item.id}`}
            position={entry.centroid}
            interactive={false}
            icon={createInlineSurveyLabelIcon(entry.item.surveyNumber)}
          />
        ) : null
      )}
    </>
  );
}

export const ParcelPolygonLayer = React.memo(
  ParcelPolygonLayerInner
) as typeof ParcelPolygonLayerInner;
