import React, { useMemo, useState } from 'react';
import {
  adminService,
  BulkPlotImportPayloadItem,
  BulkPlotImportResult,
} from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import { calculateGeodesicAreaSqMeters } from '../../utils/geoArea';

interface BulkPlotImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

interface ParsedPreviewRow {
  rowNum: number;
  valid: boolean;
  error?: string;
  areaSqm: number;
  item: BulkPlotImportPayloadItem;
}

const SAMPLE_CSV_CONTENT = [
  'surveyNumber,village,taluka,district,landUseType,occupancyClass,khataNumber,ownerEmail,verificationStatus,encumbranceStatus,north,south,east,west,coordinates',
  '"IMP-201/A","Kharadi East","Haveli","Pune","NA_RESIDENTIAL","CLASS_I","KH-8101","priya.kulkarni@citizen.in","APPROVED","CLEAR","Kharadi 18m DP Road","Mula-Mutha Buffer","IT Park Phase 2","Plot IMP-200","18.5540,73.9480;18.5540,73.9491;18.5532,73.9491;18.5532,73.9480"',
  '"IMP-202/B","Indira Nagar","Nashik","Nashik","AGRICULTURAL_BAGAYAT","CLASS_I","KH-8102","vikram.sonawane@citizen.in","SUBMITTED","BANK_MORTGAGE","Gangapur Link Canal","Farm Access Track","Survey IMP-203","Open Corridor","19.9742,73.7652;19.9742,73.7664;19.9733,73.7664;19.9733,73.7652"',
].join('\n');

const SAMPLE_GEOJSON_CONTENT = JSON.stringify(
  {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          surveyNumber: 'GEO-301/1',
          village: 'Wagholi Sector',
          taluka: 'Haveli',
          district: 'Pune',
          landUseType: 'NA_COMMERCIAL',
          occupancyClass: 'CLASS_I',
          khataNumber: 'KH-8201',
          ownerEmail: 'amit.patil@citizen.in',
          verificationStatus: 'APPROVED',
          encumbranceStatus: 'CLEAR',
          chaturseem: {
            north: 'Nagar Highway Service Road',
            south: 'Open Commercial Buffer',
            east: 'Sector C Lane',
            west: 'Wagholi Link Approach',
          },
        },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [73.9721, 18.5812],
              [73.9732, 18.5812],
              [73.9732, 18.5804],
              [73.9721, 18.5804],
              [73.9721, 18.5812],
            ],
          ],
        },
      },
      {
        type: 'Feature',
        properties: {
          surveyNumber: 'GEO-302/2',
          village: 'Pathardi Phata',
          taluka: 'Nashik',
          district: 'Nashik',
          landUseType: 'NA_RESIDENTIAL',
          occupancyClass: 'CLASS_I',
          khataNumber: 'KH-8202',
          ownerEmail: 'kavita.baviskar@citizen.in',
          verificationStatus: 'SUBMITTED',
          encumbranceStatus: 'CLEAR',
          chaturseem: {
            north: 'Pathardi 12m Road',
            south: 'Adjoining Survey Plot',
            east: 'Municipal Open Space',
            west: 'NH Service Lane',
          },
        },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [73.7582, 19.9541],
              [73.7593, 19.9541],
              [73.7593, 19.9533],
              [73.7582, 19.9533],
              [73.7582, 19.9541],
            ],
          ],
        },
      },
    ],
  },
  null,
  2
);

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseCoordinateField(raw: string): [number, number][] {
  const trimmed = (raw || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (pt): pt is [number, number] =>
              Array.isArray(pt) &&
              pt.length >= 2 &&
              Number.isFinite(Number(pt[0])) &&
              Number.isFinite(Number(pt[1]))
          )
          .map((pt) => [Number(pt[0]), Number(pt[1])]);
      }
    } catch {
      return [];
    }
  }

  return trimmed
    .split(';')
    .map((pair) => pair.trim().split(/[\s,]+/))
    .filter((parts) => parts.length >= 2)
    .map((parts) => [Number(parts[0]), Number(parts[1])] as [number, number])
    .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
}

function normalizeGeoJsonRingToLatLng(ring: unknown): [number, number][] {
  if (!Array.isArray(ring)) return [];
  const pts: [number, number][] = [];
  for (const coord of ring) {
    if (!Array.isArray(coord) || coord.length < 2) continue;
    const lng = Number(coord[0]);
    const lat = Number(coord[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      pts.push([Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
    }
  }
  if (
    pts.length >= 2 &&
    pts[0][0] === pts[pts.length - 1][0] &&
    pts[0][1] === pts[pts.length - 1][1]
  ) {
    pts.pop();
  }
  return pts;
}

function buildPreviewRow(
  rowNum: number,
  item: BulkPlotImportPayloadItem
): ParsedPreviewRow {
  const coords = Array.isArray(item.coordinates) ? item.coordinates : [];
  if (!item.surveyNumber?.trim()) {
    return {
      rowNum,
      valid: false,
      error: 'Missing surveyNumber',
      areaSqm: 0,
      item,
    };
  }
  if (coords.length < 3) {
    return {
      rowNum,
      valid: false,
      error: 'At least 3 polygon vertices required',
      areaSqm: 0,
      item,
    };
  }
  const areaSqm = calculateGeodesicAreaSqMeters(coords);
  if (!Number.isFinite(areaSqm) || areaSqm < 1) {
    return {
      rowNum,
      valid: false,
      error: 'Zero or degenerate polygon area',
      areaSqm: 0,
      item,
    };
  }
  return {
    rowNum,
    valid: true,
    areaSqm,
    item,
  };
}

export const BulkPlotImportModal: React.FC<BulkPlotImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const [fileName, setFileName] = useState<string>('');
  const [rows, setRows] = useState<ParsedPreviewRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<BulkPlotImportResult | null>(null);

  const validItems = useMemo(
    () => rows.filter((r) => r.valid).map((r) => r.item),
    [rows]
  );

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setParseError(null);
    setResult(null);

    try {
      const content = await file.text();
      const lowerName = file.name.toLowerCase();

      if (lowerName.endsWith('.geojson') || lowerName.endsWith('.json')) {
        const parsed = JSON.parse(content);
        const features =
          parsed?.type === 'FeatureCollection' && Array.isArray(parsed.features)
            ? parsed.features
            : Array.isArray(parsed)
            ? parsed
            : parsed?.type === 'Feature'
            ? [parsed]
            : null;

        if (!features || features.length === 0) {
          setParseError('GeoJSON file contains no FeatureCollection or Feature polygons.');
          setRows([]);
          return;
        }

        const previewRows: ParsedPreviewRow[] = features.map(
          (feat: any, idx: number) => {
            const props = feat?.properties || {};
            const geom = feat?.geometry || {};
            const rawRing =
              geom.type === 'Polygon'
                ? geom.coordinates?.[0]
                : geom.type === 'MultiPolygon'
                ? geom.coordinates?.[0]?.[0]
                : [];
            const coordinates = normalizeGeoJsonRingToLatLng(rawRing);

            const verif = String(props.verificationStatus || 'SUBMITTED')
              .trim()
              .toUpperCase();
            const enc = String(props.encumbranceStatus || 'CLEAR')
              .trim()
              .toUpperCase();

            const item: BulkPlotImportPayloadItem = {
              surveyNumber: String(props.surveyNumber || '').trim(),
              village: String(props.village || 'Pune').trim(),
              taluka: props.taluka ? String(props.taluka).trim() : undefined,
              district: String(props.district || 'Pune').trim(),
              landUseType: String(props.landUseType || 'NA_RESIDENTIAL').trim(),
              occupancyClass: String(props.occupancyClass || 'CLASS_I').trim(),
              khataNumber: props.khataNumber ? String(props.khataNumber).trim() : undefined,
              ownerEmail: props.ownerEmail ? String(props.ownerEmail).trim() : undefined,
              verificationStatus: verif === 'APPROVED' ? 'APPROVED' : 'SUBMITTED',
              encumbranceStatus:
                enc === 'BANK_MORTGAGE' || enc === 'COURT_STAY' ? enc : 'CLEAR',
              chaturseem:
                props.chaturseem && typeof props.chaturseem === 'object'
                  ? props.chaturseem
                  : {
                      north: props.north ? String(props.north) : undefined,
                      south: props.south ? String(props.south) : undefined,
                      east: props.east ? String(props.east) : undefined,
                      west: props.west ? String(props.west) : undefined,
                    },
              coordinates,
            };

            return buildPreviewRow(idx + 1, item);
          }
        );

        setRows(previewRows);
        return;
      }

      // Parse CSV
      const lines = content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      if (lines.length < 2) {
        setParseError('CSV must include a header row and at least one plot row.');
        setRows([]);
        return;
      }

      const headers = splitCsvLine(lines[0]).map((h) => h.trim());
      const colIndex = (name: string) =>
        headers.findIndex((h) => h.toLowerCase() === name.toLowerCase());

      const idxSurvey = colIndex('surveyNumber');
      const idxVillage = colIndex('village');
      const idxTaluka = colIndex('taluka');
      const idxDistrict = colIndex('district');
      const idxLandUse = colIndex('landUseType');
      const idxOccupancy = colIndex('occupancyClass');
      const idxKhata = colIndex('khataNumber');
      const idxOwner = colIndex('ownerEmail');
      const idxVerif = colIndex('verificationStatus');
      const idxEnc = colIndex('encumbranceStatus');
      const idxNorth = colIndex('north');
      const idxSouth = colIndex('south');
      const idxEast = colIndex('east');
      const idxWest = colIndex('west');
      const idxCoords = colIndex('coordinates');

      if (idxSurvey === -1 || idxCoords === -1) {
        setParseError('CSV header must contain at least "surveyNumber" and "coordinates" columns.');
        setRows([]);
        return;
      }

      const previewRows: ParsedPreviewRow[] = lines.slice(1).map((line, i) => {
        const cols = splitCsvLine(line);
        const get = (idx: number) => (idx >= 0 ? (cols[idx] || '').trim() : '');
        const verifRaw = get(idxVerif).toUpperCase();
        const encRaw = get(idxEnc).toUpperCase();

        const item: BulkPlotImportPayloadItem = {
          surveyNumber: get(idxSurvey),
          village: get(idxVillage) || 'Pune',
          taluka: get(idxTaluka) || undefined,
          district: get(idxDistrict) || 'Pune',
          landUseType: get(idxLandUse) || 'NA_RESIDENTIAL',
          occupancyClass: get(idxOccupancy) || 'CLASS_I',
          khataNumber: get(idxKhata) || undefined,
          ownerEmail: get(idxOwner) || undefined,
          verificationStatus: verifRaw === 'APPROVED' ? 'APPROVED' : 'SUBMITTED',
          encumbranceStatus:
            encRaw === 'BANK_MORTGAGE' || encRaw === 'COURT_STAY'
              ? encRaw
              : 'CLEAR',
          chaturseem: {
            north: get(idxNorth) || undefined,
            south: get(idxSouth) || undefined,
            east: get(idxEast) || undefined,
            west: get(idxWest) || undefined,
          },
          coordinates: parseCoordinateField(get(idxCoords)),
        };

        return buildPreviewRow(i + 1, item);
      });

      setRows(previewRows);
    } catch (err: any) {
      setParseError(err?.message || 'Unable to parse uploaded CSV / GeoJSON file.');
      setRows([]);
    }
  };

  const handleImport = async () => {
    if (validItems.length === 0) return;
    setImporting(true);
    try {
      const res = await adminService.bulkImportParcels(validItems);
      if (res.success && res.data) {
        setResult(res.data);
        showToast(
          `Bulk import complete: ${res.data.createdCount} added, ${res.data.skippedCount} skipped.`,
          res.data.createdCount > 0 ? 'success' : 'warning'
        );
        if (res.data.createdCount > 0) {
          onSuccess?.();
        }
      }
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || 'Bulk plot import failed.',
        'error'
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1150] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-import-title"
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl p-gutter-lg flex flex-col gap-gutter-md"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 pb-3 border-b border-light-outline dark:border-dark-outline">
          <div>
            <span className="font-mono text-xs uppercase tracking-wider text-deep-emerald dark:text-luminous-mint font-semibold">
              ADMIN REGISTRY BATCH IMPORTER
            </span>
            <h2 id="bulk-import-title" className="font-headline text-headline-md mt-0.5">
              Bulk Import Land Parcels (CSV / GeoJSON)
            </h2>
            <p className="font-body text-xs text-light-on-surface-variant mt-1">
              Validates polygons with Turf.js overlap protection, mints 14-digit ULPINs for approved records, creates 7/12 PDF hashes, and anchors ledger blocks.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk import modal"
            className="w-8 h-8 rounded-full border border-light-outline-variant flex items-center justify-center hover:bg-light-surface dark:hover:bg-dark-surface"
          >
            &times;
          </button>
        </header>

        {/* Template Downloads & Upload Control */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  'geotrust_sample_plots.csv',
                  SAMPLE_CSV_CONTENT,
                  'text/csv;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant hover:border-mint-emerald font-label text-xs"
            >
              <span className="material-symbols-outlined text-sm text-deep-emerald dark:text-luminous-mint" aria-hidden="true">
                download
              </span>
              <span>Download Sample CSV Template</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  'geotrust_sample_plots.geojson',
                  SAMPLE_GEOJSON_CONTENT,
                  'application/geo+json;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant hover:border-mint-emerald font-label text-xs"
            >
              <span className="material-symbols-outlined text-sm text-deep-emerald dark:text-luminous-mint" aria-hidden="true">
                download
              </span>
              <span>Download Sample GeoJSON Template</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold cursor-pointer shadow-sm hover:opacity-95">
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              upload_file
            </span>
            <span>{fileName ? `Loaded: ${fileName}` : 'Choose .CSV or .GeoJSON'}</span>
            <input
              type="file"
              accept=".csv,.geojson,.json"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>

        {parseError && (
          <div className="rounded-xl bg-soft-coral/70 border border-on-soft-coral/35 p-3 text-xs text-on-soft-coral">
            {parseError}
          </div>
        )}

        {/* Validation Preview Table */}
        {rows.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-label font-semibold">
                Parsed Preview ({rows.length} rows • {validItems.length} valid)
              </span>
              <span className="font-mono text-light-on-surface-variant">
                Batch limit: 200 plots
              </span>
            </div>

            <div className="overflow-x-auto max-h-64 rounded-xl border border-light-outline dark:border-dark-outline">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-light-surface dark:bg-dark-surface border-b border-light-outline dark:border-dark-outline font-label uppercase text-[11px] text-light-on-surface-variant sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Survey No.</th>
                    <th className="py-2.5 px-3">Village / District</th>
                    <th className="py-2.5 px-3">Area</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline dark:divide-dark-outline">
                  {rows.map((r) => (
                    <tr key={r.rowNum}>
                      <td className="py-2 px-3 font-mono">{r.rowNum}</td>
                      <td className="py-2 px-3 font-mono font-semibold">
                        {r.item.surveyNumber || '—'}
                      </td>
                      <td className="py-2 px-3">
                        {r.item.village}, {r.item.district}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums">
                        {r.areaSqm > 0
                          ? `${Math.round(r.areaSqm).toLocaleString('en-IN')} m² (${(
                              r.areaSqm / 4046.8564224
                            ).toFixed(2)} ac)`
                          : '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px]">
                        {r.item.verificationStatus} • {r.item.encumbranceStatus}
                      </td>
                      <td className="py-2 px-3">
                        {r.valid ? (
                          <span className="px-2 py-0.5 rounded-full bg-soft-sage text-on-soft-sage font-label text-[11px]">
                            ✓ Ready ({r.item.coordinates.length} pts)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-soft-coral text-on-soft-coral font-label text-[11px]">
                            ✕ {r.error}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Server Summary */}
        {result && (
          <div className="rounded-xl bg-soft-sage/50 dark:bg-luminous-mint/10 border border-mint-emerald/35 p-3.5 text-xs flex flex-col gap-1.5">
            <div className="font-label font-semibold text-deep-emerald dark:text-luminous-mint">
              Import Result: {result.createdCount} Created • {result.skippedCount} Skipped
            </div>
            {result.errors.length > 0 && (
              <ul className="list-disc pl-4 font-mono text-[11px] text-light-on-surface-variant max-h-28 overflow-y-auto">
                {result.errors.map((errText, idx) => (
                  <li key={idx}>{errText}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <footer className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline dark:border-dark-outline">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-light-outline-variant font-label text-xs"
          >
            Close
          </button>
          <button
            type="button"
            disabled={importing || validItems.length === 0}
            onClick={handleImport}
            className="px-5 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm disabled:opacity-45"
          >
            {importing
              ? 'Importing Plots...'
              : `Import ${validItems.length} Valid Plot${validItems.length === 1 ? '' : 's'}`}
          </button>
        </footer>
      </div>
    </div>
  );
};
