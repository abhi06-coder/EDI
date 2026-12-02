import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { propertyService } from '../services/propertyService';
import { Property } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { PropertyMap } from '../components/map/PropertyMap';

export const PropertiesPage: React.FC = () => {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);

  useEffect(() => {
    fetchProperties();
  }, []);

  const fetchProperties = async () => {
    try {
      const res = await propertyService.getProperties(1, 50);
      if (res.data) setProperties(res.data);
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
      setProperties(properties.filter((p) => p.id !== id));
      if (selectedProperty?.id === id) setSelectedProperty(null);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete property');
    }
  };

  if (loading) return <LoadingSpinner message="Loading properties..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Property Records</h1>
          <p className="text-sm text-gray-500">Manage and view your registered land parcels</p>
        </div>
        <Link
          to="/properties/new"
          className="px-4 py-2 bg-trust hover:bg-trust-light text-white font-semibold rounded-lg text-sm shadow-sm transition"
        >
          + Add New Property
        </Link>
      </div>

      {/* Map view */}
      {properties.length > 0 && (
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <h3 className="font-semibold text-gray-800 text-sm mb-3">Geographic Distribution</h3>
          <PropertyMap
            properties={properties}
            height="350px"
            onMarkerClick={(p) => setSelectedProperty(p)}
          />
        </div>
      )}

      {/* Properties Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <h2 className="font-semibold text-gray-800">Parcels Directory ({properties.length})</h2>
        </div>

        {properties.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <p className="text-base">No properties registered yet.</p>
            <Link to="/properties/new" className="mt-2 inline-block text-trust font-semibold text-sm hover:underline">
              Click here to register your first parcel
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Survey No.</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Area</th>
                  <th className="px-6 py-3">Location</th>
                  <th className="px-6 py-3">GPS</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {properties.map((prop) => (
                  <tr key={prop.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-semibold text-gray-900">{prop.surveyNumber}</td>
                    <td className="px-6 py-4">{prop.propertyType}</td>
                    <td className="px-6 py-4">
                      {prop.area} {prop.areaUnit}
                    </td>
                    <td className="px-6 py-4">
                      {prop.district}, {prop.state}
                    </td>
                    <td className="px-6 py-4 text-xs font-mono">
                      {prop.latitude && prop.longitude
                        ? `${Number(prop.latitude).toFixed(4)}, ${Number(prop.longitude).toFixed(4)}`
                        : 'Not Set'}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => handleDelete(prop.id)}
                        className="text-red-600 hover:text-red-800 text-xs font-semibold"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
