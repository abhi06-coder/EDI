import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { propertyService } from '../services/propertyService';
import { Property } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { PropertyMap } from '../components/map/PropertyMap';

export const PropertiesPage: React.FC = () => {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchProperties();
  }, []);

  const fetchProperties = async () => {
    try {
      const res = await propertyService.getProperties(1, 50);
      if (res.data) {
        setProperties(res.data);
        if (res.data.length > 0) {
          setSelectedProperty(res.data[0]);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this property record?')) return;
    try {
      await propertyService.deleteProperty(id);
      setProperties((prev) => prev.filter((p) => p.id !== id));
      if (selectedProperty?.id === id) setSelectedProperty(null);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete property');
    }
  };

  const filteredProperties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return properties;
    return properties.filter((p) =>
      [p.surveyNumber, p.propertyType, p.district, p.state, p.village, p.address]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [properties, searchQuery]);

  const getTypeBadgeClass = (type: string) => {
    const normalized = type.toUpperCase();
    if (normalized === 'AGRICULTURAL') {
      return 'bg-warm-sand text-on-warm-sand dark:bg-warm-gold/15 dark:text-warm-gold';
    }
    if (normalized === 'COMMERCIAL' || normalized === 'INDUSTRIAL') {
      return 'bg-soft-sky text-on-soft-sky dark:bg-soft-sky/15 dark:text-soft-sky';
    }
    return 'bg-soft-sage text-on-soft-sage dark:bg-luminous-mint/15 dark:text-luminous-mint';
  };

  if (loading) return <LoadingSpinner message="Loading properties..." />;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Header Row */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Property Records
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Manage and view your registered land parcels
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm shrink-0">
          <div className="relative flex items-center">
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Survey No. or Location..."
              aria-label="Search Survey No. or Location"
              className="w-full sm:w-64 pl-10 pr-gutter-md py-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
            />
          </div>

          <Link
            to="/properties/new"
            className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm transition-transform duration-state-change hover:-translate-y-0.5 shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Add New Property</span>
          </Link>
        </div>
      </header>

      {/* Top Hero Map Card */}
      {properties.length > 0 && (
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-title-md text-mint-emerald dark:text-luminous-mint"
                aria-hidden="true"
              >
                public
              </span>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Geographic Distribution
              </h2>
            </div>
            {selectedProperty && selectedProperty.latitude && selectedProperty.longitude ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-soft-sage dark:bg-dark-surface border border-mint-emerald/30 font-mono text-mono-sm text-on-soft-sage dark:text-luminous-mint tabular-nums">
                <span className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint" aria-hidden="true" />
                <span>
                  Survey {selectedProperty.surveyNumber} •{' '}
                  {Number(selectedProperty.latitude).toFixed(4)}° N,{' '}
                  {Number(selectedProperty.longitude).toFixed(4)}° E
                </span>
              </span>
            ) : (
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Satellite • WGS84
              </span>
            )}
          </div>

          <PropertyMap
            properties={filteredProperties}
            height="340px"
            onMarkerClick={(p) => setSelectedProperty(p)}
          />
        </section>
      )}

      {/* Parcels Directory Card */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            Parcels Directory ({filteredProperties.length})
          </h2>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Satellite &amp; OSM WGS84
          </span>
        </header>

        {filteredProperties.length === 0 ? (
          <div className="p-12 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-headline-lg opacity-60" aria-hidden="true">
              home_work
            </span>
            <p className="font-body text-body-md">
              {properties.length === 0
                ? 'No properties registered yet.'
                : 'No properties match your search query.'}
            </p>
            {properties.length === 0 && (
              <Link
                to="/properties/new"
                className="mt-1 font-label text-label-lg text-deep-emerald dark:text-luminous-mint hover:underline"
              >
                Click here to register your first parcel
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline dark:border-dark-outline">
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Survey No.
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Type
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Area
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Location
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    GPS
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant text-right"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline dark:divide-dark-outline">
                {filteredProperties.map((prop) => (
                  <tr
                    key={prop.id}
                    className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50 transition-colors"
                  >
                    <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                      {prop.surveyNumber}
                    </td>
                    <td className="py-4 px-gutter-md whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full font-label text-label-sm ${getTypeBadgeClass(
                          prop.propertyType
                        )}`}
                      >
                        {prop.propertyType}
                      </span>
                    </td>
                    <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                      {prop.area} {prop.areaUnit}
                    </td>
                    <td className="py-4 px-gutter-md font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {prop.district}, {prop.state}
                    </td>
                    <td className="py-4 px-gutter-md font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                      {prop.latitude && prop.longitude
                        ? `${Number(prop.latitude).toFixed(4)}, ${Number(prop.longitude).toFixed(4)}`
                        : 'Not Set'}
                    </td>
                    <td className="py-4 px-gutter-md">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/applications?propertyId=${prop.id}`}
                          className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-sm transition-transform duration-state-change hover:-translate-y-0.5"
                        >
                          Verify
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(prop.id)}
                          aria-label={`Delete parcel ${prop.surveyNumber}`}
                          title="Delete property"
                          className="w-8 h-8 rounded-full inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-on-soft-coral dark:hover:text-soft-coral hover:bg-soft-coral/40 dark:hover:bg-soft-coral/15 transition-colors"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
