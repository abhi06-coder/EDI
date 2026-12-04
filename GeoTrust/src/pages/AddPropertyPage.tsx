import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { propertyService } from '../services/propertyService';
<<<<<<< HEAD
import { PropertyMap } from '../components/map/PropertyMap';
import { Property } from '../types';
=======
import { BoundaryPickerMap } from '../components/map/PropertyMap';
>>>>>>> 4b1c951 (boundary feat)

export const AddPropertyPage: React.FC = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    surveyNumber: '',
    propertyType: 'AGRICULTURAL',
    area: '',
    areaUnit: 'ACRES',
    address: '',
    village: '',
    taluka: '',
    district: '',
    state: 'Maharashtra',
    pincode: '',
    latitude: '',
    longitude: '',
  });

  const [boundaryPoints, setBoundaryPoints] = useState<[number, number][]>([]);
  const [cornerLat, setCornerLat] = useState('');
  const [cornerLng, setCornerLng] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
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
        alert('Could not retrieve GPS coordinates: ' + err.message);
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

    setLoading(true);
    try {
      const payload = {
        ...formData,
        area: parseFloat(formData.area),
        latitude: formData.latitude ? parseFloat(formData.latitude) : null,
        longitude: formData.longitude ? parseFloat(formData.longitude) : null,
        boundary: boundaryPoints.length >= 3 ? boundaryPoints : null,
      };

      const res = await propertyService.createProperty(payload as any);
      if (res.success) {
        navigate('/properties');
      } else {
        setError(res.message || 'Failed to create property');
      }
    } catch (err: any) {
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

<<<<<<< HEAD
  const parsedLat = formData.latitude ? parseFloat(formData.latitude) : NaN;
  const parsedLng = formData.longitude ? parseFloat(formData.longitude) : NaN;
  const hasValidCoords =
    !Number.isNaN(parsedLat) &&
    !Number.isNaN(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const previewProperty: Property[] = hasValidCoords
    ? [
        {
          id: 'preview',
          createdById: 'preview',
          surveyNumber: formData.surveyNumber || 'New Parcel',
          propertyType: formData.propertyType,
          area: formData.area || '0',
          areaUnit: formData.areaUnit,
          address: formData.address || 'Parcel Location',
          district: formData.district || 'District',
          state: formData.state || 'Maharashtra',
          latitude: parsedLat,
          longitude: parsedLng,
          createdAt: '',
          updatedAt: '',
        },
      ]
    : [];

  const inputClass =
    'w-full px-gutter-md py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald transition';
  const labelClass =
    'font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Register New Property
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Provide official parcel information and GIS coordinates
        </p>
      </header>
=======
  const mapCenter: [number, number] | undefined =
    formData.latitude && formData.longitude
      ? [parseFloat(formData.latitude), parseFloat(formData.longitude)]
      : undefined;

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Register New Property</h1>
        <p className="text-sm text-gray-500">
          Provide official parcel information, GPS pin, and optional parcel boundary polygon
        </p>
      </div>
>>>>>>> 4b1c951 (boundary feat)

      {/* Asymmetric 2-Column Layout (68% Form / 32% Live Preview) */}
      <div className="grid grid-cols-1 lg:grid-cols-[68fr_32fr] gap-gutter-lg items-start">
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl">
          {error && (
            <div className="mb-gutter-md p-3.5 rounded bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
              {error}
            </div>
          )}

<<<<<<< HEAD
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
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
=======
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Property Type *
              </label>
              <select
                name="propertyType"
                value={formData.propertyType}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
              >
                <option value="AGRICULTURAL">Agricultural</option>
                <option value="RESIDENTIAL">Residential</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="INDUSTRIAL">Industrial</option>
                <option value="MIXED_USE">Mixed Use</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Total Area *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                name="area"
                required
                value={formData.area}
                onChange={handleChange}
                placeholder="e.g. 2.45"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Area Unit *
              </label>
              <select
                name="areaUnit"
                value={formData.areaUnit}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
              >
                <option value="ACRES">Acres</option>
                <option value="HECTARES">Hectares</option>
                <option value="SQ_FT">Square Feet</option>
                <option value="SQ_METERS">Square Meters</option>
                <option value="GUNTHA">Guntha</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Full Physical Address *
            </label>
            <textarea
              name="address"
              rows={2}
              required
              value={formData.address}
              onChange={handleChange}
              placeholder="Door / street address..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Village / Town</label>
              <input
                type="text"
                name="village"
                value={formData.village}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">District *</label>
              <input
                type="text"
                name="district"
                required
                value={formData.district}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">State *</label>
              <input
                type="text"
                name="state"
                required
                value={formData.state}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-trust"
              />
            </div>
          </div>

          {/* GIS Center Coordinates */}
          <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-semibold text-sm text-gray-800">
                  GIS Center Pin (Optional — auto-computed if boundary is drawn)
                </h4>
                <p className="text-xs text-gray-500">
                  Provide decimal latitude and longitude for the parcel pin
                </p>
>>>>>>> 4b1c951 (boundary feat)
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="prop-area" className={labelClass}>
                  Total Area *
                </label>
                <input
                  id="prop-area"
                  type="number"
                  step="0.01"
                  min="0.01"
                  name="area"
                  required
                  value={formData.area}
                  onChange={handleChange}
                  placeholder="e.g. 2.45"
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
                  <option value="HECTARES">Hectares</option>
                  <option value="SQ_FT">Square Feet</option>
                  <option value="SQ_METERS">Square Meters</option>
                  <option value="GUNTHA">Guntha</option>
                </select>
              </div>
            </div>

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
                  placeholder="e.g. Baner"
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
                  placeholder="e.g. Pune"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="prop-taluka" className={labelClass}>
                  Taluka / Tehsil (Optional)
                </label>
                <input
                  id="prop-taluka"
                  type="text"
                  name="taluka"
                  value={formData.taluka}
                  onChange={handleChange}
                  placeholder="e.g. Haveli"
                  className={inputClass}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="prop-pincode" className={labelClass}>
                  Pincode (Optional)
                </label>
                <input
                  id="prop-pincode"
                  type="text"
                  name="pincode"
                  value={formData.pincode}
                  onChange={handleChange}
                  placeholder="e.g. 411045"
                  className={`${inputClass} font-mono text-mono-sm tabular-nums`}
                />
              </div>
            </div>

            {/* Highlighted GIS Coordinates Card */}
            <div className="rounded-md bg-soft-sage/70 dark:bg-dark-surface border border-mint-emerald/25 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-md text-on-soft-sage dark:text-dark-on-surface">
                    GIS Coordinates (Optional)
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Provide decimal latitude and longitude for OpenStreetMap projection
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-mint-emerald/40 font-label text-label-sm text-deep-emerald dark:text-luminous-mint shadow-sm transition-transform duration-state-change hover:-translate-y-0.5"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    my_location
                  </span>
                  <span>Use Device GPS</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prop-lat" className={labelClass}>
                    Latitude (-90 to +90)
                  </label>
                  <input
                    id="prop-lat"
                    type="number"
                    step="any"
                    name="latitude"
                    value={formData.latitude}
                    onChange={handleChange}
                    placeholder="e.g. 18.5204"
                    className="w-full px-gutter-md py-2.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prop-lng" className={labelClass}>
                    Longitude (-180 to +180)
                  </label>
                  <input
                    id="prop-lng"
                    type="number"
                    step="any"
                    name="longitude"
                    value={formData.longitude}
                    onChange={handleChange}
                    placeholder="e.g. 73.8567"
                    className="w-full px-gutter-md py-2.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs border-t border-light-outline dark:border-dark-outline">
              <Link
                to="/properties"
                className="inline-flex items-center justify-center px-gutter-lg py-2.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
              >
<<<<<<< HEAD
                Cancel
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-gutter-lg py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50"
              >
                <span>{loading ? 'Saving...' : 'Register Parcel'}</span>
=======
                Use Device GPS
>>>>>>> 4b1c951 (boundary feat)
              </button>
            </div>
          </form>
        </section>

<<<<<<< HEAD
        {/* Right Sticky Live Parcel Preview Card */}
        <aside className="rounded-xl bg-forest-slate text-on-forest-slate p-gutter-lg flex flex-col gap-gutter-md shadow-[0_20px_50px_-15px_rgba(15,41,46,0.35)] lg:sticky lg:top-8">
          <div className="flex items-center justify-between gap-gutter-xs">
            <span className="font-label text-label-sm uppercase tracking-wider text-luminous-mint shrink-0">
              PARCEL PREVIEW
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-luminous-mint/15 border border-luminous-mint/35 font-mono text-mono-sm text-luminous-mint shrink-0">
              {hasValidCoords ? '✓ GIS Locked' : 'Ready to Register'}
            </span>
          </div>

          {hasValidCoords ? (
            <PropertyMap
              properties={previewProperty}
              center={[parsedLat, parsedLng]}
              zoom={14}
              height="185px"
            />
          ) : (
            <div className="relative rounded-md overflow-hidden bg-dark-surface border border-dark-outline h-44">
              <svg
                className="w-full h-full"
                viewBox="0 0 360 180"
                fill="none"
                preserveAspectRatio="xMidYMid slice"
                aria-label="Mini live GIS parcel preview"
              >
                <g stroke="#1B3439" strokeWidth="1">
                  <line x1="0" y1="45" x2="360" y2="45" />
                  <line x1="0" y1="90" x2="360" y2="90" />
                  <line x1="0" y1="135" x2="360" y2="135" />
                  <line x1="90" y1="0" x2="90" y2="180" />
                  <line x1="180" y1="0" x2="180" y2="180" />
                  <line x1="270" y1="0" x2="270" y2="180" />
                </g>
                <polygon
                  points="120,48 228,40 245,118 135,130"
                  fill="#10B981"
                  fillOpacity="0.22"
                  stroke="#34D399"
                  strokeWidth="2"
=======
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Latitude (-90 to +90)
                </label>
                <input
                  type="number"
                  step="any"
                  name="latitude"
                  value={formData.latitude}
                  onChange={handleChange}
                  placeholder="e.g. 18.5204"
                  className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-trust"
>>>>>>> 4b1c951 (boundary feat)
                />
              </svg>
              <div className="absolute top-[46%] left-[50%] -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                <span className="absolute w-8 h-8 rounded-full bg-luminous-mint/35 animate-ping" />
                <span className="relative w-4 h-4 rounded-full bg-luminous-mint border-2 border-dark-surface shadow-md" />
              </div>
<<<<<<< HEAD
              <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-forest-slate/90 border border-on-forest-slate/15">
                <span className="material-symbols-outlined text-body-sm text-luminous-mint" aria-hidden="true">
                  location_on
                </span>
                <span className="font-mono text-mono-sm text-on-forest-slate tabular-nums">
                  Enter GPS or Use Device
                </span>
=======
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Longitude (-180 to +180)
                </label>
                <input
                  type="number"
                  step="any"
                  name="longitude"
                  value={formData.longitude}
                  onChange={handleChange}
                  placeholder="e.g. 73.8567"
                  className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-trust"
                />
>>>>>>> 4b1c951 (boundary feat)
              </div>
            </div>
          )}

<<<<<<< HEAD
          <div className="flex flex-col gap-gutter-sm pt-gutter-xs border-t border-on-forest-slate/15">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-dark-on-surface-variant shrink-0">
                Survey No.
              </span>
              <span className="font-mono text-mono-sm text-on-forest-slate tabular-nums truncate">
                {formData.surveyNumber || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-dark-on-surface-variant shrink-0">
                Area
              </span>
              <span className="font-mono text-mono-sm text-on-forest-slate tabular-nums text-right">
                {formData.area || '0'} {formData.areaUnit} • {formData.propertyType}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-dark-on-surface-variant shrink-0">
                Jurisdiction
              </span>
              <span className="font-body text-body-sm text-on-forest-slate text-right">
                {formData.district || 'District'}, {formData.state || 'State'}
              </span>
            </div>
            {hasValidCoords && (
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-dark-on-surface-variant shrink-0">
                  GPS
                </span>
                <span className="font-mono text-mono-sm text-luminous-mint tabular-nums">
                  {parsedLat.toFixed(4)}, {parsedLng.toFixed(4)}
                </span>
              </div>
            )}
=======
          {/* Parcel Boundary Polygon Drawer & Coordinate Input */}
          <div className="p-4 bg-emerald-50/40 border border-emerald-200 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h4 className="font-semibold text-sm text-gray-900">
                  Parcel Boundary Polygon ({boundaryPoints.length} corners)
                </h4>
                <p className="text-xs text-gray-600">
                  Click corners directly on the map below, or enter/paste boundary coordinates manually (min 3 points).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteBox(!showPasteBox)}
                  className="text-xs bg-white border border-gray-300 hover:bg-gray-100 px-2.5 py-1 rounded font-medium text-gray-700"
                >
                  {showPasteBox ? 'Hide Paste' : 'Paste Coordinates'}
                </button>
                <button
                  type="button"
                  disabled={boundaryPoints.length === 0}
                  onClick={() => setBoundaryPoints((prev) => prev.slice(0, -1))}
                  className="text-xs bg-white border border-gray-300 hover:bg-gray-100 px-2.5 py-1 rounded font-medium text-gray-700 disabled:opacity-40"
                >
                  Undo Point
                </button>
                <button
                  type="button"
                  disabled={boundaryPoints.length === 0}
                  onClick={() => setBoundaryPoints([])}
                  className="text-xs bg-white border border-red-200 text-red-600 hover:bg-red-50 px-2.5 py-1 rounded font-medium disabled:opacity-40"
                >
                  Clear Boundary
                </button>
              </div>
            </div>

            {showPasteBox && (
              <div className="p-3 bg-white border border-gray-200 rounded-lg space-y-2">
                <label className="block text-xs font-medium text-gray-700">
                  Paste one corner per line as <code className="bg-gray-100 px-1">lat, lng</code>
                </label>
                <textarea
                  rows={4}
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  placeholder={'18.5204, 73.8567\n18.5210, 73.8567\n18.5210, 73.8575\n18.5204, 73.8575'}
                  className="w-full px-3 py-2 border border-gray-300 rounded text-xs font-mono focus:outline-none focus:ring-2 focus:ring-trust"
                />
                <button
                  type="button"
                  onClick={handleParsePastedCoordinates}
                  className="px-3 py-1.5 bg-trust hover:bg-trust-light text-white text-xs font-semibold rounded"
                >
                  Apply Pasted Boundary
                </button>
              </div>
            )}

            {/* Interactive Map Picker */}
            <BoundaryPickerMap
              points={boundaryPoints}
              center={mapCenter}
              onAddPoint={(pt) => setBoundaryPoints((prev) => [...prev, pt])}
              height="300px"
            />

            {/* Manual Corner Input Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Corner Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={cornerLat}
                  onChange={(e) => setCornerLat(e.target.value)}
                  placeholder="18.5204"
                  className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded text-xs focus:outline-none focus:ring-2 focus:ring-trust"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Corner Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={cornerLng}
                  onChange={(e) => setCornerLng(e.target.value)}
                  placeholder="73.8567"
                  className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded text-xs focus:outline-none focus:ring-2 focus:ring-trust"
                />
              </div>
              <button
                type="button"
                onClick={handleAddCorner}
                className="px-3 py-1.5 bg-navy hover:bg-navy-light text-white text-xs font-semibold rounded h-[32px]"
              >
                + Add Corner Point
              </button>
            </div>

            {/* Corner List */}
            {boundaryPoints.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {boundaryPoints.map((pt, idx) => (
                  <span
                    key={`${pt[0]}-${pt[1]}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-emerald-200 rounded-full text-xs font-mono text-gray-700"
                  >
                    #{idx + 1}: {pt[0]}, {pt[1]}
                    <button
                      type="button"
                      onClick={() =>
                        setBoundaryPoints((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-red-500 hover:text-red-700 font-bold ml-1"
                    >
                      &times;
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => navigate('/properties')}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50 font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2 bg-trust hover:bg-trust-light text-white font-semibold rounded-lg text-sm shadow transition disabled:opacity-50"
            >
              {loading ? 'Saving...' : 'Register Parcel'}
            </button>
>>>>>>> 4b1c951 (boundary feat)
          </div>
        </aside>
      </div>
    </div>
  );
};
