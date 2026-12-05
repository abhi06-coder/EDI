import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { propertyService } from '../services/propertyService';
import { documentService } from '../services/documentService';
import { transferService } from '../services/transferService';
import {
  DocumentType,
  OwnershipTransfer,
  Property,
  TransferReason,
  TransferType,
} from '../types';
import { KycBadge } from '../components/common/KycBadge';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import {
  ComputedPartitionGeometry,
  PartitionSplitMap,
} from '../components/map/PartitionSplitMap';

const TRANSFER_REASONS: { value: TransferReason; label: string }[] = [
  { value: 'SALE_DEED', label: 'Registered Sale Deed (Kharedi Khat)' },
  { value: 'FAMILY_PARTITION', label: 'Family Partition (Vatni Patra)' },
  { value: 'INHERITANCE_VARAS', label: 'Inheritance / Legal Heir (Varas)' },
  { value: 'GIFT_DEED', label: 'Gift Deed (Bakshis Patra)' },
  { value: 'COURT_DECREE', label: 'Civil / Revenue Court Decree' },
];

const SQ_METERS_PER_GUNTHA = 1011.7141056;

export const TransfersPage: React.FC = () => {
  const { user } = useAuth();
  const isOfficerOrAdmin =
    user?.role === 'VERIFICATION_OFFICER' || user?.role === 'ADMIN';

  const [transfers, setTransfers] = useState<OwnershipTransfer[]>([]);
  const [myProperties, setMyProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    'INITIATE' | 'MY_TRANSFERS' | 'OFFICER_QUEUE'
  >(isOfficerOrAdmin ? 'OFFICER_QUEUE' : 'MY_TRANSFERS');

  // Form state for initiating transfer / partition
  const [propertyId, setPropertyId] = useState('');
  const [transferType, setTransferType] =
    useState<TransferType>('FULL_TRANSFER');
  const [reason, setReason] = useState<TransferReason>('SALE_DEED');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [saleAmount, setSaleAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [buyerSubSurvey, setBuyerSubSurvey] = useState('');
  const [sellerSubSurvey, setSellerSubSurvey] = useState('');
  const [partitionGeo, setPartitionGeo] =
    useState<ComputedPartitionGeometry | null>(null);
  const [files, setFiles] = useState<{ file: File; docType: DocumentType }[]>(
    []
  );
  const [submitting, setSubmitting] = useState(false);

  // Action states
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openingDocId, setOpeningDocId] = useState<string | null>(null);
  const [reviewingDocId, setReviewingDocId] = useState<string | null>(null);
  const [officerRemarksMap, setOfficerRemarksMap] = useState<
    Record<string, string>
  >({});
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [trRes, propRes] = await Promise.all([
        transferService.getAll(),
        user?.role === 'USER'
          ? propertyService.getProperties(1, 100)
          : Promise.resolve({ success: true, data: [] as Property[] }),
      ]);
      if (trRes.success && Array.isArray(trRes.data)) {
        setTransfers(trRes.data);
      }
      if (propRes.success && Array.isArray(propRes.data)) {
        setMyProperties(propRes.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const approvedProperties = useMemo(
    () =>
      myProperties.filter(
        (p) =>
          p.deletionStatus !== 'APPROVED' &&
          !p.isPartitionedArchived &&
          p.applications?.some((a) => a.status === 'APPROVED')
      ),
    [myProperties]
  );

  const selectedProperty = useMemo(
    () => approvedProperties.find((p) => p.id === propertyId) || null,
    [approvedProperties, propertyId]
  );

  useEffect(() => {
    if (selectedProperty) {
      setBuyerSubSurvey(`${selectedProperty.surveyNumber}/A`);
      setSellerSubSurvey(`${selectedProperty.surveyNumber}/B`);
      setPartitionGeo(null);
    }
  }, [selectedProperty?.id]);

  const handleInitiateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBanner(null);

    if (!propertyId) {
      setError('Please select an APPROVED property parcel.');
      return;
    }
    if (!buyerEmail.trim()) {
      setError('Please enter the Buyer/Transferee registered email.');
      return;
    }
    if (files.length === 0) {
      setError('Please attach at least one supporting document (Sale/Partition Deed or 7/12).');
      return;
    }
    if (transferType === 'SPATIAL_PARTITION') {
      if (!partitionGeo) {
        setError(
          'Please draw or use a 50/50 split preset on the map to divide the parent parcel.'
        );
        return;
      }
      if (!buyerSubSurvey.trim() || !sellerSubSurvey.trim()) {
        setError('Please provide distinct sub-survey numbers for both child parcels.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const uploadedIds = await Promise.all(
        files.map(async (f) => {
          const up = await documentService.uploadDocument(
            f.file,
            f.docType,
            propertyId
          );
          return up.data?.id;
        })
      );
      const supportingDocIds = uploadedIds.filter((id): id is string =>
        Boolean(id)
      );

      const res = await transferService.initiate({
        propertyId,
        transferType,
        reason,
        buyerEmail: buyerEmail.trim(),
        saleAmount: saleAmount ? parseFloat(saleAmount) : null,
        remarks: remarks.trim() || undefined,
        supportingDocIds,
        partitionPlan:
          transferType === 'SPATIAL_PARTITION' && partitionGeo
            ? {
                buyerParcel: {
                  surveyNumber: buyerSubSurvey.trim(),
                  boundary: partitionGeo.buyerBoundary,
                  areaSqm: partitionGeo.buyerAreaSqm,
                },
                sellerRetainedParcel: {
                  surveyNumber: sellerSubSurvey.trim(),
                  boundary: partitionGeo.sellerBoundary,
                  areaSqm: partitionGeo.sellerAreaSqm,
                },
              }
            : null,
      });

      if (res.success && res.data) {
        setBanner(
          `Transfer ${res.data.referenceNumber} initiated and sent to Buyer (${buyerEmail.trim()}) for consent.`
        );
        setPropertyId('');
        setBuyerEmail('');
        setSaleAmount('');
        setRemarks('');
        setFiles([]);
        setPartitionGeo(null);
        await loadData();
        setActiveTab('MY_TRANSFERS');
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to initiate ownership transfer.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBuyerRespond = async (id: string, accept: boolean) => {
    setBusyId(id);
    setError(null);
    setBanner(null);
    try {
      const res = await transferService.buyerRespond(id, accept);
      if (res.success) {
        setBanner(
          accept
            ? 'Consent recorded! Transfer is now queued for Verification Officer review.'
            : 'Transfer request declined.'
        );
        await loadData();
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to record buyer response.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDocumentReview = async (
    transferId: string,
    docId: string,
    reviewStatus: 'ACCEPTED' | 'REJECTED'
  ) => {
    setReviewingDocId(docId);
    setError(null);
    try {
      const res = await documentService.reviewDocument(docId, reviewStatus);
      if (res.success && res.data) {
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === transferId
              ? {
                  ...t,
                  supportingDocuments: t.supportingDocuments?.map((d) =>
                    d.id === docId ? { ...d, ...res.data } : d
                  ),
                }
              : t
          )
        );
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to update document status.'
      );
    } finally {
      setReviewingDocId(null);
    }
  };

  const handleOfficerDecision = async (
    id: string,
    decision: 'APPROVED' | 'REJECTED' | 'ADDITIONAL_INFO_REQUIRED'
  ) => {
    setBusyId(id);
    setError(null);
    setBanner(null);
    try {
      const res = await transferService.officerReview(id, {
        decision,
        officerRemarks: officerRemarksMap[id]?.trim() || undefined,
      });
      if (res.success) {
        setBanner(`Transfer marked as ${decision.replace(/_/g, ' ')}.`);
        await loadData();
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Failed to submit officer decision.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenDoc = async (docId: string) => {
    setOpeningDocId(docId);
    try {
      await documentService.openDocument(docId);
    } catch (err: any) {
      setError(err?.message || 'Unable to open document file');
    } finally {
      setOpeningDocId(null);
    }
  };

  const incomingForBuyer = useMemo(
    () =>
      transfers.filter(
        (t) =>
          t.buyerId === user?.id && t.status === 'PENDING_BUYER_ACCEPTANCE'
      ),
    [transfers, user?.id]
  );

  if (loading) {
    return <LoadingSpinner message="Loading ownership transfers..." />;
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <div className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-soft-sage dark:bg-luminous-mint/15 border border-mint-emerald/30 font-label text-label-sm text-on-soft-sage dark:text-luminous-mint">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              swap_horiz
            </span>
            <span>Ferfar / Mutation &amp; Spatial Partitioning</span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Ownership Transfer &amp; Parcel Partitioning
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Multi-party land ownership transfer (Seller → Buyer Consent → Officer Deed &amp; KYC Verification) with GIS Pot-Hissa boundary splitting.
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {!isOfficerOrAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('INITIATE')}
              className={`px-4 py-2 rounded-full font-label text-label-sm transition ${
                activeTab === 'INITIATE'
                  ? 'bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald shadow-sm'
                  : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant'
              }`}
            >
              + Initiate Transfer / Split
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('MY_TRANSFERS')}
            className={`px-4 py-2 rounded-full font-label text-label-sm transition ${
              activeTab === 'MY_TRANSFERS'
                ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint shadow-sm'
                : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant'
            }`}
          >
            {isOfficerOrAdmin
              ? `All Transfers (${transfers.length})`
              : `My & Incoming Transfers (${transfers.length})`}
          </button>
          {isOfficerOrAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('OFFICER_QUEUE')}
              className={`px-4 py-2 rounded-full font-label text-label-sm transition ${
                activeTab === 'OFFICER_QUEUE'
                  ? 'bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald shadow-sm'
                  : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant'
              }`}
            >
              Officer Review Queue (
              {
                transfers.filter(
                  (t) => t.status === 'UNDER_OFFICER_REVIEW'
                ).length
              }
              )
            </button>
          )}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/35 px-gutter-md py-3 text-on-soft-coral dark:text-soft-coral font-body text-body-sm"
        >
          {error}
        </div>
      )}

      {banner && (
        <div
          role="status"
          className="rounded-xl bg-soft-sage/80 dark:bg-luminous-mint/15 border border-mint-emerald/40 px-gutter-md py-3 text-on-soft-sage dark:text-luminous-mint font-body text-body-sm"
        >
          {banner}
        </div>
      )}

      {/* Buyer Consent Alert Banner */}
      {incomingForBuyer.length > 0 && activeTab !== 'MY_TRANSFERS' && (
        <div className="rounded-xl bg-warm-sand/70 dark:bg-warm-gold/15 border border-warm-gold/45 p-gutter-md flex items-center justify-between gap-3">
          <span className="font-body text-body-sm text-on-warm-sand dark:text-warm-gold">
            You have <strong>{incomingForBuyer.length}</strong> incoming ownership transfer request(s) awaiting your Buyer Consent.
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('MY_TRANSFERS')}
            className="px-4 py-1.5 rounded-full bg-forest-slate text-white font-label text-xs"
          >
            Review Incoming
          </button>
        </div>
      )}

      {/* TAB 1: INITIATE TRANSFER / PARTITION (SELLER) */}
      {activeTab === 'INITIATE' && !isOfficerOrAdmin && (
        <form
          onSubmit={handleInitiateSubmit}
          className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-outline dark:border-dark-outline">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Initiate Ownership Transfer or Spatial Partition
              </h2>
              <p className="font-body text-xs text-light-on-surface-variant mt-0.5">
                Only properties with an APPROVED verification status can be transferred or subdivided.
              </p>
            </div>
            <KycBadge verified={user?.isKycVerified} />
          </div>

          {approvedProperties.length === 0 ? (
            <div className="p-8 rounded-xl bg-light-surface dark:bg-dark-surface border border-dashed border-light-outline-variant text-center text-body-sm text-light-on-surface-variant">
              You do not currently have any verified (`APPROVED`) property parcels eligible for transfer.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Select Verified Property *
                  </label>
                  <select
                    required
                    value={propertyId}
                    onChange={(e) => setPropertyId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                  >
                    <option value="">-- Choose an APPROVED parcel --</option>
                    {approvedProperties.map((p) => (
                      <option key={p.id} value={p.id}>
                        Survey {p.surveyNumber} • {p.area} {p.areaUnit} (
                        {p.district})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Transfer Mode *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTransferType('FULL_TRANSFER')}
                      className={`py-2.5 px-3 rounded-lg border font-label text-xs ${
                        transferType === 'FULL_TRANSFER'
                          ? 'bg-soft-sage dark:bg-luminous-mint/15 border-mint-emerald text-on-soft-sage dark:text-luminous-mint font-semibold'
                          : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant'
                      }`}
                    >
                      Full Ownership Transfer
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransferType('SPATIAL_PARTITION')}
                      className={`py-2.5 px-3 rounded-lg border font-label text-xs ${
                        transferType === 'SPATIAL_PARTITION'
                          ? 'bg-soft-sage dark:bg-luminous-mint/15 border-mint-emerald text-on-soft-sage dark:text-luminous-mint font-semibold'
                          : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant'
                      }`}
                    >
                      Spatial Parcel Partition
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Legal Reason *
                  </label>
                  <select
                    value={reason}
                    onChange={(e) =>
                      setReason(e.target.value as TransferReason)
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                  >
                    {TRANSFER_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Buyer / Transferee Registered Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="buyer@example.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Consideration / Sale Amount (₹ Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={saleAmount}
                    onChange={(e) => setSaleAmount(e.target.value)}
                    placeholder="e.g., 2500000"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-body-sm"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Seller Remarks
                  </label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Deed registration no., mutation notes..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
                  />
                </div>
              </div>

              {/* Spatial Partition Map Splitter */}
              {transferType === 'SPATIAL_PARTITION' && selectedProperty && (
                <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-md">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-label text-xs text-[#0284C7] font-semibold block">
                        Buyer Sub-Parcel Survey No. *
                      </label>
                      <input
                        type="text"
                        required
                        value={buyerSubSurvey}
                        onChange={(e) => setBuyerSubSurvey(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-label text-xs text-[#D97706] font-semibold block">
                        Seller Retained Sub-Parcel Survey No. *
                      </label>
                      <input
                        type="text"
                        required
                        value={sellerSubSurvey}
                        onChange={(e) => setSellerSubSurvey(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant font-mono text-xs"
                      />
                    </div>
                  </div>

                  {Array.isArray(selectedProperty.boundary) &&
                  selectedProperty.boundary.length >= 3 ? (
                    <PartitionSplitMap
                      parentBoundary={selectedProperty.boundary}
                      parentSurveyNumber={selectedProperty.surveyNumber}
                      buyerSurveyLabel={`Buyer: ${buyerSubSurvey}`}
                      sellerSurveyLabel={`Seller: ${sellerSubSurvey}`}
                      onPartitionComputed={setPartitionGeo}
                    />
                  ) : (
                    <p className="text-xs text-on-soft-coral">
                      Selected parent property has no GIS polygon boundary. Spatial Partition requires a mapped boundary.
                    </p>
                  )}

                  {partitionGeo && (
                    <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                      <div className="p-2.5 rounded-lg bg-soft-sky/50 dark:bg-soft-sky/10 border border-[#0EA5E9]/40">
                        <span className="block font-semibold text-[#0284C7]">
                          Buyer Slice ({buyerSubSurvey})
                        </span>
                        <span>
                          {partitionGeo.buyerAreaSqm.toLocaleString('en-IN')} sq.m
                          (
                          {(
                            partitionGeo.buyerAreaSqm / SQ_METERS_PER_GUNTHA
                          ).toFixed(2)}{' '}
                          Guntha)
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-warm-sand/50 dark:bg-warm-gold/10 border border-[#F59E0B]/40">
                        <span className="block font-semibold text-[#D97706]">
                          Seller Retained ({sellerSubSurvey})
                        </span>
                        <span>
                          {partitionGeo.sellerAreaSqm.toLocaleString('en-IN')}{' '}
                          sq.m (
                          {(
                            partitionGeo.sellerAreaSqm / SQ_METERS_PER_GUNTHA
                          ).toFixed(2)}{' '}
                          Guntha)
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Supporting Documents Upload */}
              <div className="flex flex-col gap-2">
                <label className="font-label text-label-sm text-light-on-surface-variant">
                  Supporting Legal Documents * (Sale Deed / Partition Deed / Updated 7/12)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer px-4 py-2 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-xs">
                    + Attach Deed / 7/12 PDF or Photo
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) {
                          const added = Array.from(e.target.files).map(
                            (file) => ({
                              file,
                              docType: 'OWNERSHIP_DOCUMENT' as DocumentType,
                            })
                          );
                          setFiles((prev) => [...prev, ...added]);
                        }
                      }}
                    />
                  </label>
                </div>

                {files.length > 0 && (
                  <div className="flex flex-col gap-1.5 mt-1">
                    {files.map((item, idx) => (
                      <div
                        key={`${item.file.name}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-xs"
                      >
                        <span className="font-mono truncate">
                          {item.file.name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={item.docType}
                            onChange={(e) => {
                              const nextType = e.target.value as DocumentType;
                              setFiles((prev) =>
                                prev.map((f, i) =>
                                  i === idx ? { ...f, docType: nextType } : f
                                )
                              );
                            }}
                            className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-[11px]"
                          >
                            <option value="OWNERSHIP_DOCUMENT">
                              Sale / Partition Deed
                            </option>
                            <option value="PROPERTY_RECORD">7/12 Extract</option>
                            <option value="TAX_RECEIPT">Tax Receipt</option>
                            <option value="OTHER">Other / ID</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setFiles((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="text-on-soft-coral font-bold px-1"
                          >
                            &times;
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-light-outline dark:border-dark-outline">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  {submitting
                    ? 'Submitting Transfer...'
                    : 'Submit Transfer & Notify Buyer'}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* TAB 2 & TAB 3: TRANSFER LIST (BUYER CONSENT + OFFICER REVIEW) */}
      {(activeTab === 'MY_TRANSFERS' || activeTab === 'OFFICER_QUEUE') && (
        <div className="flex flex-col gap-gutter-md">
          {(activeTab === 'OFFICER_QUEUE'
            ? transfers.filter((t) => t.status === 'UNDER_OFFICER_REVIEW')
            : transfers
          ).length === 0 ? (
            <div className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-12 text-center text-body-md text-light-on-surface-variant">
              No ownership transfers found in this queue.
            </div>
          ) : (
            (activeTab === 'OFFICER_QUEUE'
              ? transfers.filter((t) => t.status === 'UNDER_OFFICER_REVIEW')
              : transfers
            ).map((tr) => {
              const isBuyerActionable =
                tr.buyerId === user?.id &&
                tr.status === 'PENDING_BUYER_ACCEPTANCE';
              const isOfficerActionable =
                isOfficerOrAdmin &&
                (tr.status === 'UNDER_OFFICER_REVIEW' ||
                  tr.status === 'ADDITIONAL_INFO_REQUIRED');

              return (
                <article
                  key={tr.id}
                  className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-light-outline dark:border-dark-outline">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-title-md font-bold text-light-on-surface dark:text-dark-on-surface">
                        {tr.referenceNumber}
                      </span>
                      <StatusBadge status={tr.status} />
                      <span className="px-2.5 py-0.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline font-mono text-[11px]">
                        {tr.transferType.replace(/_/g, ' ')} •{' '}
                        {tr.reason.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-light-on-surface-variant">
                      Survey {tr.property?.surveyNumber} •{' '}
                      {tr.property?.district}
                    </span>
                  </header>

                  {/* Parties + KYC Badges */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3">
                      <span className="font-label text-[11px] uppercase text-light-on-surface-variant block">
                        Seller / Transferor
                      </span>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <strong className="font-body">
                          {tr.seller?.fullName}
                        </strong>
                        <KycBadge verified={tr.seller?.isKycVerified} compact />
                      </div>
                      <span className="font-mono text-xs text-light-on-surface-variant">
                        {tr.seller?.email}
                      </span>
                    </div>

                    <div className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-3">
                      <span className="font-label text-[11px] uppercase text-light-on-surface-variant block">
                        Buyer / Transferee{' '}
                        {tr.buyerAccepted ? '• Consent Signed' : '• Pending Consent'}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <strong className="font-body">
                          {tr.buyer?.fullName}
                        </strong>
                        <KycBadge verified={tr.buyer?.isKycVerified} compact />
                      </div>
                      <span className="font-mono text-xs text-light-on-surface-variant">
                        {tr.buyer?.email}
                      </span>
                    </div>
                  </div>

                  {/* Partition Map Preview if SPATIAL_PARTITION */}
                  {tr.transferType === 'SPATIAL_PARTITION' &&
                    tr.partitionPlan &&
                    Array.isArray(tr.property?.boundary) &&
                    tr.property.boundary.length >= 3 && (
                      <PartitionSplitMap
                        readOnly
                        parentBoundary={tr.property.boundary}
                        parentSurveyNumber={tr.property.surveyNumber}
                        buyerBoundary={tr.partitionPlan.buyerParcel.boundary}
                        sellerBoundary={
                          tr.partitionPlan.sellerRetainedParcel.boundary
                        }
                        buyerSurveyLabel={`Buyer: ${tr.partitionPlan.buyerParcel.surveyNumber} (${tr.partitionPlan.buyerParcel.areaSqm} sq.m)`}
                        sellerSurveyLabel={`Seller: ${tr.partitionPlan.sellerRetainedParcel.surveyNumber} (${tr.partitionPlan.sellerRetainedParcel.areaSqm} sq.m)`}
                        height="260px"
                      />
                    )}

                  {/* Supporting Documents with Officer Review Buttons */}
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Supporting Legal Documents (
                      {tr.supportingDocuments?.length || 0})
                    </span>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {tr.supportingDocuments?.map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-2.5 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-xs truncate">
                              {doc.fileName}
                            </p>
                            <div className="mt-1 flex items-center gap-1.5">
                              <StatusBadge status={doc.reviewStatus} />
                              <span className="text-[11px] text-light-on-surface-variant">
                                {doc.documentType}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={openingDocId === doc.id}
                              onClick={() => handleOpenDoc(doc.id)}
                              className="px-2.5 py-1 rounded-full border border-light-outline-variant font-label text-[11px] hover:border-mint-emerald"
                            >
                              {openingDocId === doc.id ? '...' : 'View'}
                            </button>
                            {isOfficerActionable && (
                              <>
                                <button
                                  type="button"
                                  disabled={
                                    reviewingDocId === doc.id ||
                                    doc.reviewStatus === 'ACCEPTED'
                                  }
                                  onClick={() =>
                                    handleDocumentReview(
                                      tr.id,
                                      doc.id,
                                      'ACCEPTED'
                                    )
                                  }
                                  className="px-2 py-1 rounded-full bg-soft-sage dark:bg-luminous-mint/15 text-on-soft-sage dark:text-luminous-mint font-label text-[11px] disabled:opacity-45"
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    reviewingDocId === doc.id ||
                                    doc.reviewStatus === 'REJECTED'
                                  }
                                  onClick={() =>
                                    handleDocumentReview(
                                      tr.id,
                                      doc.id,
                                      'REJECTED'
                                    )
                                  }
                                  className="px-2 py-1 rounded-full bg-soft-coral/50 text-on-soft-coral font-label text-[11px] disabled:opacity-45"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {tr.officerRemarks && (
                    <p className="font-body text-xs bg-light-surface dark:bg-dark-surface p-3 rounded-lg border border-light-outline">
                      <strong>Officer Remarks:</strong> {tr.officerRemarks}
                    </p>
                  )}

                  {/* Buyer Acceptance Controls */}
                  {isBuyerActionable && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-light-outline dark:border-dark-outline">
                      <button
                        type="button"
                        disabled={busyId === tr.id}
                        onClick={() => handleBuyerRespond(tr.id, false)}
                        className="px-4 py-2 rounded-full border border-on-soft-coral/35 text-on-soft-coral font-label text-xs"
                      >
                        Decline Transfer
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tr.id}
                        onClick={() => handleBuyerRespond(tr.id, true)}
                        className="px-5 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm"
                      >
                        {busyId === tr.id
                          ? 'Processing...'
                          : 'Accept & Consent to Transfer'}
                      </button>
                    </div>
                  )}

                  {/* Officer Review Controls */}
                  {isOfficerActionable && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-light-outline dark:border-dark-outline">
                      <input
                        type="text"
                        value={officerRemarksMap[tr.id] || ''}
                        onChange={(e) =>
                          setOfficerRemarksMap((prev) => ({
                            ...prev,
                            [tr.id]: e.target.value,
                          }))
                        }
                        placeholder="Officer verification remarks (deed & KYC check)..."
                        className="flex-1 px-3.5 py-2 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-xs"
                      />
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === tr.id}
                          onClick={() =>
                            handleOfficerDecision(
                              tr.id,
                              'ADDITIONAL_INFO_REQUIRED'
                            )
                          }
                          className="px-3.5 py-2 rounded-full bg-warm-sand text-on-warm-sand font-label text-xs"
                        >
                          Request Info
                        </button>
                        <button
                          type="button"
                          disabled={busyId === tr.id}
                          onClick={() => handleOfficerDecision(tr.id, 'REJECTED')}
                          className="px-3.5 py-2 rounded-full bg-soft-coral text-on-soft-coral font-label text-xs"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === tr.id}
                          onClick={() => handleOfficerDecision(tr.id, 'APPROVED')}
                          className="px-4 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm"
                        >
                          {busyId === tr.id
                            ? 'Executing...'
                            : tr.transferType === 'SPATIAL_PARTITION'
                            ? 'Approve & Split Parcels'
                            : 'Approve Ownership Transfer'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
