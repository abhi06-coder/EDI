import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { propertyService } from '../services/propertyService';
import { PropertyMap } from '../components/map/PropertyMap';
import { Property } from '../types';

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const payload = {
        ...formData,
        area: parseFloat(formData.area),
        latitude: formData.latitude ? parseFloat(formData.latitude) : null,
        longitude: formData.longitude ? parseFloat(formData.longitude) : null,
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

      {/* Asymmetric 2-Column Layout (68% Form / 32% Live Preview) */}
      <div className="grid grid-cols-1 lg:grid-cols-[68fr_32fr] gap-gutter-lg items-start">
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg md:p-gutter-xl">
          {error && (
            <div className="mb-gutter-md p-3.5 rounded bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/30 text-on-soft-coral dark:text-soft-coral font-body text-body-sm">
              {error}
            </div>
          )}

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
                Cancel
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-gutter-lg py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50"
              >
                <span>{loading ? 'Saving...' : 'Register Parcel'}</span>
              </button>
            </div>
          </form>
        </section>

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
                />
              </svg>
              <div className="absolute top-[46%] left-[50%] -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                <span className="absolute w-8 h-8 rounded-full bg-luminous-mint/35 animate-ping" />
                <span className="relative w-4 h-4 rounded-full bg-luminous-mint border-2 border-dark-surface shadow-md" />
              </div>
              <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-forest-slate/90 border border-on-forest-slate/15">
                <span className="material-symbols-outlined text-body-sm text-luminous-mint" aria-hidden="true">
                  location_on
                </span>
                <span className="font-mono text-mono-sm text-on-forest-slate tabular-nums">
                  Enter GPS or Use Device
                </span>
              </div>
            </div>
          )}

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
          </div>
        </aside>
      </div>
    </div>
  );
};
