import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { propertyService } from '../services/propertyService';
import { documentService } from '../services/documentService';
import { BoundaryPickerMap } from '../components/map/PropertyMap';
import { BoundaryOverlapConflict, DocumentType, NearbyBoundary } from '../types';
import {
  AreaUnit,
  calculateGeodesicAreaSqMeters,
  convertAreaUnit,
  formatAreaNumber,
  fromSqMeters,
  toSqMeters,
} from '../utils/geoArea';
import {
  collectConflictingCornerIndices,
  detectClientBoundaryOverlaps,
} from '../utils/spatialOverlap';

export const AddPropertyPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [formData, setFormData] = useState({
    surveyNumber: '',
    propertyType: 'AGRICULTURAL',
    area: '',
    areaUnit: 'ACRES' as AreaUnit,
    address: '',
    village: '',
    taluka: '',
    district: '',
    state: 'Maharashtra',
    pincode: '',
    latitude: '',
    longitude: '',
    khataNumber: '',
    occupancyClass: 'CLASS_I',
    landUseType: 'AGRICULTURAL_DRYLAND',
    chaturseemNorth: '',
    chaturseemSouth: '',
    chaturseemEast: '',
    chaturseemWest: '',
  });

  const [boundaryPoints, setBoundaryPoints] = useState<[number, number][]>([]);
  const [isAreaManuallyOverridden, setIsAreaManuallyOverridden] = useState(false);
  const [nearbyParcels, setNearbyParcels] = useState<NearbyBoundary[]>([]);
  const [serverConflicts, setServerConflicts] = useState<BoundaryOverlapConflict[] | null>(null);
  const [checkingOverlap, setCheckingOverlap] = useState(false);
  const overlapReqIdRef = useRef(0);

  const [cornerLat, setCornerLat] = useState('');
  const [cornerLng, setCornerLng] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queuedDocs, setQueuedDocs] = useState<
    {
      localId: string;
      file: File;
      documentType: DocumentType;
      customLabel: string;
      note: string;
    }[]
  >([]);

  // Load existing registered parcel boundaries from both endpoints for full spatial coverage
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      propertyService.getNearbyBoundaries(),
      propertyService.getProperties(1, 200),
    ]).then(([nearbyRes, ownedRes]) => {
      if (!active) return;
      const parcelMap = new Map<string, NearbyBoundary>();

      const addBoundaryEntry = (item: {
        id: string;
        surveyNumber: string;
        village?: string | null;
        district: string;
        status?: string;
        boundary?: unknown;
      }) => {
        if (!Array.isArray(item.boundary)) return;
        const pts = item.boundary.filter(
          (pt): pt is [number, number] =>
            Array.isArray(pt) &&
            pt.length === 2 &&
            typeof pt[0] === 'number' &&
            typeof pt[1] === 'number' &&
            Number.isFinite(pt[0]) &&
            Number.isFinite(pt[1])
        );
        if (pts.length < 3) return;
        parcelMap.set(item.id, {
          id: item.id,
          surveyNumber: item.surveyNumber,
          village: item.village,
          district: item.district,
          status: item.status || 'REGISTERED',
          boundary: pts,
        });
      };

      if (
        nearbyRes.status === 'fulfilled' &&
        nearbyRes.value.success &&
        Array.isArray(nearbyRes.value.data)
      ) {
        nearbyRes.value.data.forEach(addBoundaryEntry);
      }

      if (
        ownedRes.status === 'fulfilled' &&
        ownedRes.value.success &&
        Array.isArray(ownedRes.value.data)
      ) {
        ownedRes.value.data.forEach(addBoundaryEntry);
      }

      setNearbyParcels(Array.from(parcelMap.values()));
    });

    return () => {
      active = false;
    };
  }, []);

  const clientConflicts = useMemo(() => {
    if (boundaryPoints.length === 0) return [];
    return detectClientBoundaryOverlaps(boundaryPoints, nearbyParcels);
  }, [boundaryPoints, nearbyParcels]);

  // Verify boundary overlap against the backend whenever any corner point changes
  useEffect(() => {
    if (boundaryPoints.length === 0) {
      overlapReqIdRef.current += 1;
      setServerConflicts(null);
      setCheckingOverlap(false);
      return;
    }

    const reqId = ++overlapReqIdRef.current;
    setServerConflicts(null);
    setCheckingOverlap(true);

    const timer = window.setTimeout(async () => {
      try {
        const res = await propertyService.checkBoundaryOverlap(boundaryPoints);
        if (reqId === overlapReqIdRef.current && res.success && res.data) {
          setServerConflicts(res.data.conflicts || []);
        }
      } catch (err) {
        console.error('Server overlap check failed:', err);
      } finally {
        if (reqId === overlapReqIdRef.current) {
          setCheckingOverlap(false);
        }
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [boundaryPoints]);

  const activeConflicts = useMemo(() => {
    if (boundaryPoints.length === 0) return [];
    if (serverConflicts === null) return clientConflicts;
    const merged = new Map<string, BoundaryOverlapConflict>();
    for (const c of clientConflicts) merged.set(c.propertyId, c);
    for (const s of serverConflicts) merged.set(s.propertyId, s);
    return Array.from(merged.values());
  }, [boundaryPoints.length, clientConflicts, serverConflicts]);

  const hasOverlap = activeConflicts.length > 0;
  const conflictingCornerSet = useMemo(
    () => collectConflictingCornerIndices(activeConflicts),
    [activeConflicts]
  );

  const polygonAreaSqMeters = useMemo(() => {
    if (boundaryPoints.length < 3) return null;
    return calculateGeodesicAreaSqMeters(boundaryPoints);
  }, [boundaryPoints]);

  // Auto-populate Total Area & Area Unit whenever polygon changes, unless manually overridden
  useEffect(() => {
    if (boundaryPoints.length >= 3 && polygonAreaSqMeters !== null) {
      if (!isAreaManuallyOverridden) {
        setFormData((prev) => {
          const targetUnit = prev.areaUnit || 'ACRES';
          const converted = fromSqMeters(polygonAreaSqMeters, targetUnit);
          return {
            ...prev,
            area: formatAreaNumber(converted, targetUnit),
            areaUnit: targetUnit,
          };
        });
      }
    } else if (boundaryPoints.length === 0) {
      setIsAreaManuallyOverridden(false);
    }
  }, [boundaryPoints.length, polygonAreaSqMeters, isAreaManuallyOverridden]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;

    if (name === 'area') {
      setIsAreaManuallyOverridden(true);
      setFormData((prev) => ({ ...prev, area: value }));
      return;
    }

    if (name === 'areaUnit') {
      const nextUnit = value as AreaUnit;
      setFormData((prev) => {
        if (!isAreaManuallyOverridden && polygonAreaSqMeters && polygonAreaSqMeters > 0) {
          const converted = fromSqMeters(polygonAreaSqMeters, nextUnit);
          return {
            ...prev,
            areaUnit: nextUnit,
            area: formatAreaNumber(converted, nextUnit),
          };
        }

        const currentVal = parseFloat(prev.area);
        if (!Number.isNaN(currentVal) && currentVal > 0) {
          const converted = convertAreaUnit(currentVal, prev.areaUnit, nextUnit);
          return {
            ...prev,
            areaUnit: nextUnit,
            area: formatAreaNumber(converted, nextUnit),
          };
        }

        return { ...prev, areaUnit: nextUnit };
      });
      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleResetToPolygonArea = () => {
    if (!polygonAreaSqMeters || polygonAreaSqMeters <= 0) return;
    setIsAreaManuallyOverridden(false);
    const acres = fromSqMeters(polygonAreaSqMeters, 'ACRES');
    setFormData((prev) => ({
      ...prev,
      area: formatAreaNumber(acres, 'ACRES'),
      areaUnit: 'ACRES',
    }));
  };

  const handleClearBoundary = () => {
    setBoundaryPoints([]);
    setIsAreaManuallyOverridden(false);
    setFormData((prev) => ({
      ...prev,
      area: '',
      areaUnit: 'ACRES',
    }));
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormData((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
      },
      (err) => {
        showToast('Could not retrieve GPS coordinates: ' + err.message, 'error');
      }
    );
  };

  const handleAddCorner = () => {
    const lat = parseFloat(cornerLat);
    const lng = parseFloat(cornerLng);
    if (
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setError('Corner coordinates must be valid numbers (Lat -90..90, Lng -180..180)');
      return;
    }
    setError(null);
    setBoundaryPoints((prev) => [
      ...prev,
      [Number(lat.toFixed(6)), Number(lng.toFixed(6))],
    ]);
    setCornerLat('');
    setCornerLng('');
  };

  const handleParsePastedCoordinates = () => {
    const lines = pasteInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: [number, number][] = [];

    for (const line of lines) {
      const parts = line.split(/[,\s]+/).filter(Boolean);
      if (parts.length < 2) continue;
      const lat = parseFloat(parts[0]);
      const lng = parseFloat(parts[1]);
      if (
        !Number.isNaN(lat) &&
        !Number.isNaN(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        parsed.push([Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
      }
    }

    if (parsed.length < 3) {
      setError('Paste at least 3 valid "latitude, longitude" lines to form a boundary polygon.');
      return;
    }

    setError(null);
    setBoundaryPoints(parsed);
    setShowPasteBox(false);
    setPasteInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (boundaryPoints.length > 0 && boundaryPoints.length < 3) {
      setError('A parcel boundary polygon needs at least 3 corner points (or clear it).');
      return;
    }

    if (hasOverlap) {
      setError('Encroachment detected: resolve the overlapping parcel boundary before registering.');
      return;
    }

    setLoading(true);
    try {
      const {
        chaturseemNorth,
        chaturseemSouth,
        chaturseemEast,
        chaturseemWest,
        ...restForm
      } = formData;
      const chaturseem =
        chaturseemNorth || chaturseemSouth || chaturseemEast || chaturseemWest
          ? {
              north: chaturseemNorth.trim() || undefined,
              south: chaturseemSouth.trim() || undefined,
              east: chaturseemEast.trim() || undefined,
              west: chaturseemWest.trim() || undefined,
            }
          : null;

      const payload = {
        ...restForm,
        khataNumber: restForm.khataNumber.trim() || undefined,
        chaturseem,
        area: parseFloat(formData.area),
        latitude: formData.latitude ? parseFloat(formData.latitude) : null,
        longitude: formData.longitude ? parseFloat(formData.longitude) : null,
        boundary: boundaryPoints.length >= 3 ? boundaryPoints : null,
      };

      const res = await propertyService.createProperty(payload as any);
      if (res.success && res.data) {
        if (queuedDocs.length > 0) {
          await Promise.allSettled(
            queuedDocs.map((q) =>
              documentService.uploadDocument(
                q.file,
                q.documentType,
                res.data!.id,
                q.customLabel,
                q.note
              )
            )
          );
        }
        showToast('Property parcel registered cleanly!', 'success');
        navigate('/properties');
      } else {
        setError(res.message || 'Failed to create property');
      }
    } catch (err: any) {
      if (err.response?.status === 409 && Array.isArray(err.response?.data?.data?.conflicts)) {
        setServerConflicts(err.response.data.data.conflicts);
      }
      const apiErrors = err.response?.data?.data;
      if (Array.isArray(apiErrors) && apiErrors.length > 0) {
        setError(apiErrors.map((item: any) => item.msg).join(', '));
      } else {
        setError(err.response?.data?.message || 'Submission error');
      }
    } finally {
      setLoading(false);
    }
  };

  const parsedLat = formData.latitude ? parseFloat(formData.latitude) : NaN;
  const parsedLng = formData.longitude ? parseFloat(formData.longitude) : NaN;
  const mapCenter: [number, number] | undefined =
    !Number.isNaN(parsedLat) &&
    !Number.isNaN(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180
      ? [parsedLat, parsedLng]
      : undefined;

  // Compute live unit equivalents from exact polygon sqMeters (if active & un-overridden) or typed numeric area
  const activeSqMeters = useMemo(() => {
    if (!isAreaManuallyOverridden && polygonAreaSqMeters && polygonAreaSqMeters > 0) {
      return polygonAreaSqMeters;
    }
    const typed = parseFloat(formData.area);
    if (!Number.isNaN(typed) && typed > 0) {
      return toSqMeters(typed, formData.areaUnit);
    }
    return 0;
  }, [isAreaManuallyOverridden, polygonAreaSqMeters, formData.area, formData.areaUnit]);

  const inputClass =
    'w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald transition';
  const labelClass =
    'font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';

  return (
    <div className="flex flex-col gap-gutter-lg max-w-5xl mx-auto">
      {/* Header */}
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Register New Property
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Provide official parcel information, satellite GIS coordinates, and parcel boundary polygon
        </p>
      </header>

      <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl">
        {error && (
          <div className="mb-gutter-md p-gutter-md rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="prop-survey" className={labelClass}>
                Survey / Plot Number *
              </label>
              <input
                id="prop-survey"
                type="text"
                name="surveyNumber"
                required
                value={formData.surveyNumber}
                onChange={handleChange}
                placeholder="e.g. 142/A-2"
                className={`${inputClass} font-mono text-mono-sm tabular-nums`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prop-type" className={labelClass}>
                Property Type *
              </label>
              <select
                id="prop-type"
                name="propertyType"
                value={formData.propertyType}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="AGRICULTURAL">Agricultural</option>
                <option value="RESIDENTIAL">Residential</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="INDUSTRIAL">Industrial</option>
                <option value="MIXED_USE">Mixed Use</option>
              </select>
            </div>

            {/* Total Area * with live auto-calc badge */}
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label htmlFor="prop-area" className={labelClass}>
                  Total Area *
                </label>

                {boundaryPoints.length >= 3 && polygonAreaSqMeters !== null && (
                  !isAreaManuallyOverridden ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/35 font-label text-[11px] text-on-soft-sage dark:text-luminous-mint">
                      <span className="w-1.5 h-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint" aria-hidden="true" />
                      <span>Auto-calculated from {boundaryPoints.length}-corner polygon</span>
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-warm-sand dark:bg-warm-gold/15 font-label text-[11px] text-on-warm-sand dark:text-warm-gold">
                        Manual override
                      </span>
                      <button
                        type="button"
                        onClick={handleResetToPolygonArea}
                        className="font-label text-[11px] text-deep-emerald dark:text-luminous-mint hover:underline"
                      >
                        Sync polygon ({formatAreaNumber(fromSqMeters(polygonAreaSqMeters, 'ACRES'), 'ACRES')} ac)
                      </button>
                    </div>
                  )
                )}
              </div>

              <input
                id="prop-area"
                type="number"
                step="any"
                min="0.0001"
                name="area"
                required
                value={formData.area}
                onChange={handleChange}
                placeholder="e.g. 2.45 (or draw polygon below)"
                className={`${inputClass} font-mono text-mono-sm tabular-nums`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prop-unit" className={labelClass}>
                Area Unit *
              </label>
              <select
                id="prop-unit"
                name="areaUnit"
                value={formData.areaUnit}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="ACRES">Acres</option>
                <option value="GUNTHA">Guntha</option>
                <option value="HECTARES">Hectares</option>
                <option value="SQ_METERS">Sq. Meters</option>
                <option value="SQ_FT">Sq. Feet</option>
              </select>
            </div>
          </div>

          {/* Live Unit Conversion Readout */}
          {activeSqMeters > 0 && (
            <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline px-gutter-md py-2.5 flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-body-md text-mint-emerald dark:text-luminous-mint" aria-hidden="true">
                  straighten
                </span>
                <span className="font-label text-label-sm">Live Equivalent Units:</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm tabular-nums">
                <span className="px-2.5 py-0.5 rounded-full bg-soft-sage/80 dark:bg-luminous-mint/15 text-on-soft-sage dark:text-luminous-mint">
                  {formatAreaNumber(fromSqMeters(activeSqMeters, 'ACRES'), 'ACRES')} Acres
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-warm-sand/80 dark:bg-warm-gold/15 text-on-warm-sand dark:text-warm-gold">
                  {formatAreaNumber(fromSqMeters(activeSqMeters, 'GUNTHA'), 'GUNTHA')} Guntha
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-soft-sky/80 dark:bg-soft-sky/15 text-on-soft-sky dark:text-soft-sky">
                  {formatAreaNumber(fromSqMeters(activeSqMeters, 'HECTARES'), 'HECTARES')} Ha
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface">
                  {Number(activeSqMeters.toFixed(2)).toLocaleString()} Sq.m
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface">
                  {Number(fromSqMeters(activeSqMeters, 'SQ_FT').toFixed(2)).toLocaleString()} Sq.ft
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="prop-address" className={labelClass}>
              Full Physical Address *
            </label>
            <textarea
              id="prop-address"
              name="address"
              rows={2}
              required
              value={formData.address}
              onChange={handleChange}
              placeholder="Door / street address..."
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="prop-village" className={labelClass}>
                Village / Town
              </label>
              <input
                id="prop-village"
                type="text"
                name="village"
                value={formData.village}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="prop-district" className={labelClass}>
                District *
              </label>
              <input
                id="prop-district"
                type="text"
                name="district"
                required
                value={formData.district}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="prop-state" className={labelClass}>
                State *
              </label>
              <input
                id="prop-state"
                type="text"
                name="state"
                required
                value={formData.state}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
          </div>

          {/* Indian Revenue Metadata & Chaturseem */}
          <div className="p-gutter-md rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex flex-col gap-gutter-md">
            <div>
              <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Indian Revenue &amp; 7/12 Metadata (Optional)
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Khata No., Bhogvatadar occupancy class, NA zone status, and 4-directional Chaturseem boundaries
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="prop-khata" className={labelClass}>
                  Khata / Account No.
                </label>
                <input
                  id="prop-khata"
                  type="text"
                  name="khataNumber"
                  value={formData.khataNumber}
                  onChange={handleChange}
                  placeholder="e.g. KH-409"
                  className={inputClass}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="prop-occupancy" className={labelClass}>
                  Occupancy Class (Bhogvatadar)
                </label>
                <select
                  id="prop-occupancy"
                  name="occupancyClass"
                  value={formData.occupancyClass}
                  onChange={handleChange}
                  className={inputClass}
                >
                  <option value="CLASS_I">Class I — Free Alienable Tenure</option>
                  <option value="CLASS_II_RESTRICTED">Class II — Collector Permission Required</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="prop-landuse" className={labelClass}>
                  Land Use / Zone
                </label>
                <select
                  id="prop-landuse"
                  name="landUseType"
                  value={formData.landUseType}
                  onChange={handleChange}
                  className={inputClass}
                >
                  <option value="AGRICULTURAL_DRYLAND">Agricultural (Jirayat / Dryland)</option>
                  <option value="AGRICULTURAL_IRRIGATED">Agricultural (Bagayat / Irrigated)</option>
                  <option value="NA_RESIDENTIAL">NA — Residential (Gaothan / R-Zone)</option>
                  <option value="NA_COMMERCIAL">NA — Commercial (C-Zone)</option>
                  <option value="NA_INDUSTRIAL">NA — Industrial (I-Zone)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
              <div className="flex flex-col gap-1">
                <label htmlFor="prop-north" className={labelClass}>
                  North Boundary
                </label>
                <input
                  id="prop-north"
                  type="text"
                  name="chaturseemNorth"
                  value={formData.chaturseemNorth}
                  onChange={handleChange}
                  placeholder="e.g. 18m DP Road"
                  className={inputClass}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="prop-south" className={labelClass}>
                  South Boundary
                </label>
                <input
                  id="prop-south"
                  type="text"
                  name="chaturseemSouth"
                  value={formData.chaturseemSouth}
                  onChange={handleChange}
                  placeholder="e.g. Gat 143/C-1"
                  className={inputClass}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="prop-east" className={labelClass}>
                  East Boundary
                </label>
                <input
                  id="prop-east"
                  type="text"
                  name="chaturseemEast"
                  value={formData.chaturseemEast}
                  onChange={handleChange}
                  placeholder="e.g. Gat 142/B-2"
                  className={inputClass}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="prop-west" className={labelClass}>
                  West Boundary
                </label>
                <input
                  id="prop-west"
                  type="text"
                  name="chaturseemWest"
                  value={formData.chaturseemWest}
                  onChange={handleChange}
                  placeholder="e.g. Panchayat Nala"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* GIS Center Pin */}
          <div className="p-gutter-md rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  GIS Center Pin (Optional — auto-computed if boundary is drawn)
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Provide decimal latitude and longitude for the parcel pin
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  my_location
                </span>
                <span>Use Device GPS</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label className={labelClass}>Latitude (-90 to +90)</label>
                <input
                  type="number"
                  step="any"
                  name="latitude"
                  value={formData.latitude}
                  onChange={handleChange}
                  placeholder="e.g. 18.5204"
                  className={`${inputClass} font-mono text-mono-sm tabular-nums`}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={labelClass}>Longitude (-180 to +180)</label>
                <input
                  type="number"
                  step="any"
                  name="longitude"
                  value={formData.longitude}
                  onChange={handleChange}
                  placeholder="e.g. 73.8567"
                  className={`${inputClass} font-mono text-mono-sm tabular-nums`}
                />
              </div>
            </div>
          </div>

          {/* Parcel Boundary Polygon Drawer & Coordinate Input */}
          <div className="p-gutter-md rounded-xl bg-soft-sage/35 dark:bg-luminous-mint/5 border border-mint-emerald/30 dark:border-luminous-mint/25 flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Parcel Boundary Polygon ({boundaryPoints.length} corners)
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Click corners on the satellite map, drag numbered handles to fine-tune, or paste coordinates (min 3 points).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteBox(!showPasteBox)}
                  className="px-3 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald transition"
                >
                  {showPasteBox ? 'Hide Paste' : 'Paste Coordinates'}
                </button>
                <button
                  type="button"
                  disabled={boundaryPoints.length === 0}
                  onClick={() => setBoundaryPoints((prev) => prev.slice(0, -1))}
                  className="px-3 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface disabled:opacity-40"
                >
                  Undo Last Point
                </button>
                <button
                  type="button"
                  disabled={boundaryPoints.length === 0}
                  onClick={handleClearBoundary}
                  className="px-3 py-1 rounded-full bg-soft-coral/60 dark:bg-soft-coral/15 border border-on-soft-coral/30 font-label text-label-sm text-on-soft-coral dark:text-soft-coral disabled:opacity-40"
                >
                  Clear Points
                </button>
              </div>
            </div>

            {showPasteBox && (
              <div className="p-3 rounded-lg bg-light-surface-container dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex flex-col gap-2">
                <label className={labelClass}>
                  Paste one corner per line as <code>lat, lng</code>
                </label>
                <textarea
                  rows={4}
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  placeholder={'18.5204, 73.8567\n18.5210, 73.8567\n18.5210, 73.8575\n18.5204, 73.8575'}
                  className={`${inputClass} font-mono text-mono-sm`}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleParsePastedCoordinates}
                    className="px-4 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-sm"
                  >
                    Apply Pasted Boundary
                  </button>
                </div>
              </div>
            )}

            <BoundaryPickerMap
              points={boundaryPoints}
              center={mapCenter}
              nearbyParcels={nearbyParcels}
              overlapConflicts={activeConflicts}
              onAddPoint={(pt) => setBoundaryPoints((prev) => [...prev, pt])}
              onUpdatePoint={(index, point) =>
                setBoundaryPoints((prev) =>
                  prev.map((pt, i) =>
                    i === index
                      ? [Number(point.lat.toFixed(6)), Number(point.lng.toFixed(6))]
                      : pt
                  )
                )
              }
              onUndoPoint={() => setBoundaryPoints((prev) => prev.slice(0, -1))}
              height="360px"
            />

            {/* Neighboring Legend / Checking Status */}
            {nearbyParcels.length > 0 && !hasOverlap && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block w-3.5 h-3.5 rounded-sm border-2 border-dashed border-[#F59E0B] bg-[#F59E0B]/15"
                    aria-hidden="true"
                  />
                  <span>
                    {nearbyParcels.length} registered parcel{nearbyParcels.length === 1 ? '' : 's'} shown in amber for spatial boundary reference
                  </span>
                </span>
                {checkingOverlap && (
                  <span className="font-mono text-deep-emerald dark:text-luminous-mint">
                    Verifying spatial boundaries...
                  </span>
                )}
              </div>
            )}

            {/* Boundary Encroachment / Overlap Alert Banner */}
            {hasOverlap && (
              <div
                role="alert"
                className="p-gutter-md rounded-xl bg-soft-coral/90 dark:bg-soft-coral/20 border-2 border-[#EF4444] text-on-soft-coral dark:text-soft-coral flex flex-col gap-2"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-title-lg text-[#EF4444]" aria-hidden="true">
                    warning
                  </span>
                  <h4 className="font-headline text-title-md text-[#EF4444] dark:text-soft-coral">
                    Encroachment Detected
                  </h4>
                </div>
                <p className="font-body text-body-sm">
                  Your parcel boundary encroaches upon {activeConflicts.length} existing registered parcel{activeConflicts.length === 1 ? '' : 's'}. Drag or remove any red corner handle(s) clear of existing plots before registering:
                </p>
                <ul className="flex flex-col gap-1.5 mt-1">
                  {activeConflicts.map((c) => (
                    <li
                      key={c.propertyId}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-light-surface-container/80 dark:bg-dark-surface/80 border border-[#EF4444]/40 font-mono text-mono-sm"
                    >
                      <span>
                        Survey <strong>{c.surveyNumber}</strong>
                        {c.village ? ` • ${c.village}` : ''} • {c.district}
                      </span>
                      <span className="font-bold text-[#EF4444]">
                        {c.overlapAreaSqMeters > 0
                          ? `Overlap: ${c.overlapAreaGuntha} Guntha (${c.overlapAreaSqMeters.toLocaleString()} Sq.m)`
                          : 'Corner falls inside / within 1m of parcel boundary'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm items-end">
              <div className="flex flex-col gap-1">
                <label className={labelClass}>Corner Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={cornerLat}
                  onChange={(e) => setCornerLat(e.target.value)}
                  placeholder="18.5204"
                  className={`${inputClass} font-mono text-mono-sm tabular-nums`}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelClass}>Corner Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={cornerLng}
                  onChange={(e) => setCornerLng(e.target.value)}
                  placeholder="73.8567"
                  className={`${inputClass} font-mono text-mono-sm tabular-nums`}
                />
              </div>
              <button
                type="button"
                onClick={handleAddCorner}
                className="px-4 py-2.5 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-label-sm"
              >
                + Add Corner Point
              </button>
            </div>

            {boundaryPoints.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {boundaryPoints.map((pt, idx) => {
                  const isCornerConflicting = conflictingCornerSet.has(idx);
                  return (
                    <span
                      key={`${pt[0]}-${pt[1]}-${idx}`}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface border font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface ${
                        isCornerConflicting
                          ? 'border-[#EF4444] text-[#EF4444]'
                          : 'border-mint-emerald/30'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                          isCornerConflicting
                            ? 'bg-[#EF4444] text-white'
                            : 'bg-mint-emerald text-on-mint-emerald'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span>
                        {pt[0]}, {pt[1]}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setBoundaryPoints((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove corner ${idx + 1}`}
                        className="text-on-soft-coral dark:text-soft-coral font-bold ml-1"
                      >
                        &times;
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Initial Parcel Supporting Documents (Optional) */}
          <div className="p-gutter-md rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Supporting Revenue Documents (Optional)
                </h3>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Attach 7/12 Extract, Sale Deed, or Tax Receipt with a custom label/note.
                </p>
              </div>
              <label className="cursor-pointer px-4 py-1.5 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-xs font-semibold">
                + Attach File
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      const added = Array.from(e.target.files).map((file) => ({
                        localId: `${Date.now()}-${Math.random()}`,
                        file,
                        documentType: 'PROPERTY_RECORD' as DocumentType,
                        customLabel: '',
                        note: '',
                      }));
                      setQueuedDocs((prev) => [...prev, ...added]);
                    }
                  }}
                />
              </label>
            </div>

            {queuedDocs.length > 0 && (
              <div className="flex flex-col gap-2">
                {queuedDocs.map((item) => (
                  <div
                    key={item.localId}
                    className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline p-2.5 flex flex-col gap-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono truncate font-medium">
                        {item.file.name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={item.documentType}
                          onChange={(e) =>
                            setQueuedDocs((prev) =>
                              prev.map((q) =>
                                q.localId === item.localId
                                  ? {
                                      ...q,
                                      documentType: e.target.value as DocumentType,
                                    }
                                  : q
                              )
                            )
                          }
                          className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-[11px]"
                        >
                          <option value="PROPERTY_RECORD">7/12 Extract</option>
                          <option value="OWNERSHIP_DOCUMENT">Sale Deed</option>
                          <option value="TAX_RECEIPT">Tax Receipt</option>
                          <option value="SURVEY_MAP">Survey Map</option>
                          <option value="NA_ORDER">NA Order</option>
                          <option value="OTHER">Other</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setQueuedDocs((prev) =>
                              prev.filter((q) => q.localId !== item.localId)
                            )
                          }
                          className="text-on-soft-coral font-bold px-1"
                        >
                          &times;
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={item.customLabel}
                        onChange={(e) =>
                          setQueuedDocs((prev) =>
                            prev.map((q) =>
                              q.localId === item.localId
                                ? { ...q, customLabel: e.target.value }
                                : q
                            )
                          )
                        }
                        placeholder="Document Label (e.g., Mutated 7/12 Extract - Page 1)"
                        className="px-2.5 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-[11px]"
                      />
                      <input
                        type="text"
                        value={item.note}
                        onChange={(e) =>
                          setQueuedDocs((prev) =>
                            prev.map((q) =>
                              q.localId === item.localId
                                ? { ...q, note: e.target.value }
                                : q
                            )
                          )
                        }
                        placeholder="Optional Note (e.g., Approved Layout Sketch)"
                        className="px-2.5 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-[11px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline dark:border-dark-outline">
            <Link
              to="/properties"
              className="px-gutter-md py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint-emerald transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading || hasOverlap || checkingOverlap}
              className="px-gutter-lg py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading
                ? 'Saving...'
                : hasOverlap
                ? 'Resolve Overlap to Register'
                : 'Register Parcel'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
