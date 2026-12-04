import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { propertyService } from '../services/propertyService';
import { BoundaryPickerMap } from '../components/map/PropertyMap';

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
          Provide official parcel information, GIS coordinates, and parcel boundary polygon
        </p>
      </header>

      <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg">
        {error && (
          <div className="mb-gutter-md p-gutter-md rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label className={labelClass}>Survey / Plot Number *</label>
              <input
                type="text"
                name="surveyNumber"
                required
                value={formData.surveyNumber}
                onChange={handleChange}
                placeholder="e.g. 142/A-2"
                className={inputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className={labelClass}>Property Type *</label>
              <select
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

            <div className="flex flex-col gap-1.5">
              <label className={labelClass}>Total Area *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                name="area"
                required
                value={formData.area}
                onChange={handleChange}
                placeholder="e.g. 2.45"
                className={inputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className={labelClass}>Area Unit *</label>
              <select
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
            <label className={labelClass}>Full Physical Address *</label>
            <textarea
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
              <label className={labelClass}>Village / Town</label>
              <input
                type="text"
                name="village"
                value={formData.village}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={labelClass}>District *</label>
              <input
                type="text"
                name="district"
                required
                value={formData.district}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={labelClass}>State *</label>
              <input
                type="text"
                name="state"
                required
                value={formData.state}
                onChange={handleChange}
                className={inputClass}
              />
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
                  className={inputClass}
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
                  className={inputClass}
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
                  Click corners directly on the map below, or enter/paste boundary coordinates manually (min 3 points).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteBox(!showPasteBox)}
                  className="px-3 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  {showPasteBox ? 'Hide Paste' : 'Paste Coordinates'}
                </button>
                <button
                  type="button"
                  disabled={boundaryPoints.length === 0}
                  onClick={() => setBoundaryPoints((prev) => prev.slice(0, -1))}
                  className="px-3 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface disabled:opacity-40"
                >
                  Undo Point
                </button>
                <button
                  type="button"
                  disabled={boundaryPoints.length === 0}
                  onClick={() => setBoundaryPoints([])}
                  className="px-3 py-1 rounded-full bg-soft-coral/60 dark:bg-soft-coral/15 border border-on-soft-coral/30 font-label text-label-sm text-on-soft-coral dark:text-soft-coral disabled:opacity-40"
                >
                  Clear Boundary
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
              onAddPoint={(pt) => setBoundaryPoints((prev) => [...prev, pt])}
              height="320px"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm items-end">
              <div className="flex flex-col gap-1">
                <label className={labelClass}>Corner Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={cornerLat}
                  onChange={(e) => setCornerLat(e.target.value)}
                  placeholder="18.5204"
                  className={inputClass}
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
                  className={inputClass}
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
                {boundaryPoints.map((pt, idx) => (
                  <span
                    key={`${pt[0]}-${pt[1]}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface border border-mint-emerald/30 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    #{idx + 1}: {pt[0]}, {pt[1]}
                    <button
                      type="button"
                      onClick={() =>
                        setBoundaryPoints((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-on-soft-coral dark:text-soft-coral font-bold ml-1"
                    >
                      &times;
                    </button>
                  </span>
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
              disabled={loading}
              className="px-gutter-lg py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 disabled:opacity-50"
            >
              {loading ? 'Saving...' : 'Register Parcel'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
