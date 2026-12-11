import React, { useMemo } from 'react';
import { CircleMarker, Polygon, Popup, Tooltip } from 'react-leaflet';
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
  color: '#34D399',
  fillColor: '#10B981',
  fillOpacity: 0.45,
  weight: 2.5,
};

function ParcelPolygonLayerInner<T extends ParcelGeoShape>({
  parcels,
  zoom,
  visibleBounds,
  selectedId = null,
  minRenderZoom = 1,
  inlineLabelZoom = 15,
  maxInlineLabels = 60,
  getPolygonStyle,
  onSelectParcel,
  renderPopup,
}: ParcelPolygonLayerProps<T>) {
  const canvasRenderer = useSharedMapCanvasRenderer();

  const permanentLabelIds = useMemo(() => {
    const ids = new Set<string>();
    if (zoom < inlineLabelZoom) return ids;
    for (const p of parcels) {
      if (isBboxInViewport(p.bbox, visibleBounds)) {
        ids.add(p.item.id);
        if (ids.size >= maxInlineLabels) break;
      }
    }
    return ids;
  }, [inlineLabelZoom, maxInlineLabels, parcels, visibleBounds, zoom]);

  if (zoom < minRenderZoom || parcels.length === 0) {
    return null;
  }

  const showLowZoomDots = zoom < 14;

  return (
    <>
      {parcels.map((entry) => {
        if (entry.coords.length < 3) return null;
        const parcel = entry.item;
        const isSelected = selectedId === parcel.id;
        const style = getPolygonStyle
          ? getPolygonStyle(parcel, isSelected)
          : DEFAULT_PARCEL_STYLE;
        const showPermanentLabel = permanentLabelIds.has(parcel.id);
        const dotColor =
          (typeof style.fillColor === 'string' && style.fillColor.startsWith('#')
            ? style.fillColor
            : undefined) ||
          style.color ||
          '#10B981';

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
              {showPermanentLabel ? (
                <Tooltip
                  key={`perm-${parcel.id}`}
                  permanent
                  direction="center"
                  opacity={0.95}
                >
                  <span className="font-mono text-[10px] font-bold">
                    {parcel.surveyNumber}
                  </span>
                </Tooltip>
              ) : (
                <Tooltip
                  key={`hover-${parcel.id}`}
                  sticky
                  direction="top"
                  opacity={0.92}
                >
                  <span className="font-mono text-[11px] font-semibold">
                    Survey {parcel.surveyNumber}
                  </span>
                </Tooltip>
              )}

              {renderPopup && <Popup>{renderPopup(parcel)}</Popup>}
            </Polygon>

            {/* Crisp Canvas centroid circle marker at low zoom (< 14) so tiny plots stand out clearly */}
            {showLowZoomDots && entry.centroid && (
              <CircleMarker
                center={entry.centroid}
                radius={5}
                pathOptions={{
                  color: '#FFFFFF',
                  weight: 1.5,
                  fillColor: dotColor,
                  fillOpacity: 0.9,
                  ...(canvasRenderer ? { renderer: canvasRenderer } : {}),
                }}
                eventHandlers={
                  onSelectParcel
                    ? {
                        click: () => onSelectParcel(parcel),
                      }
                    : undefined
                }
              />
            )}
          </React.Fragment>
        );
      })}
    </>
  );
}

export const ParcelPolygonLayer = React.memo(
  ParcelPolygonLayerInner
) as typeof ParcelPolygonLayerInner;
