import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { KycInitiateResponse, kycService } from '../services/kycService';
import { KycBadge } from '../components/common/KycBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const ProfilePage: React.FC = () => {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [kycSession, setKycSession] = useState<KycInitiateResponse | null>(null);
  const [showKycModal, setShowKycModal] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(true);
  const [otp, setOtp] = useState('');
  const [verifiedName, setVerifiedName] = useState('');
  const [initiating, setInitiating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [fullNameInput, setFullNameInput] = useState(user?.fullName || '');
  const [phoneInput, setPhoneInput] = useState(user?.phone || '');
  const [designationInput, setDesignationInput] = useState(
    user?.designation || ''
  );
  const [employeeBadgeInput, setEmployeeBadgeInput] = useState(
    user?.employeeBadgeId || ''
  );
  const [officeAddressInput, setOfficeAddressInput] = useState(
    user?.officeAddress || ''
  );
  const [regionInput, setRegionInput] = useState(user?.assignedRegion || 'Pune');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    let active = true;
    authService
      .getMe()
      .then((res) => {
        if (active && res.success && res.data) {
          updateUser(res.data);
          setVerifiedName(res.data.fullName || '');
          setFullNameInput(res.data.fullName || '');
          setPhoneInput(res.data.phone || '');
          setDesignationInput(res.data.designation || '');
          setEmployeeBadgeInput(res.data.employeeBadgeId || '');
          setOfficeAddressInput(res.data.officeAddress || '');
          setRegionInput(res.data.assignedRegion || 'Pune');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleStartDigiLocker = async () => {
    setError(null);
    setSuccessMsg(null);
    setInitiating(true);
    try {
      const res = await kycService.initiate();
      if (res.success && res.data) {
        if (res.data.alreadyVerified) {
          setSuccessMsg('Your identity is already DigiLocker verified.');
          return;
        }
        if (res.data.mode === 'DIGILOCKER_OAUTH' && res.data.authUrl) {
          window.location.href = res.data.authUrl;
          return;
        }
        setKycSession(res.data);
        setVerifiedName(res.data.registeredName || user?.fullName || '');
        setOtp(res.data.demoOtp || '482910');
        setConsentAccepted(true);
        setShowKycModal(true);
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Unable to start DigiLocker KYC session.'
      );
    } finally {
      setInitiating(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kycSession?.sessionId) return;
    setError(null);
    setVerifying(true);
    try {
      const res = await kycService.verify({
        sessionId: kycSession.sessionId,
        consentAccepted,
        otp,
        verifiedName: verifiedName.trim() || undefined,
      });
      if (res.success && res.data) {
        updateUser(res.data);
        setShowKycModal(false);
        setSuccessMsg(
          'Citizen Identity attested via DigiLocker! Your Verified badge is now active across properties, building permissions, and officer review queues.'
        );
      } else {
        setError(res.message || 'Verification failed.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'DigiLocker verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const isOfficerOrAdmin =
        user?.role === 'VERIFICATION_OFFICER' || user?.role === 'ADMIN';
      const res = await authService.updateMyProfile({
        fullName: fullNameInput.trim() || undefined,
        phone: phoneInput.trim() || null,
        ...(isOfficerOrAdmin
          ? {
              assignedRegion: regionInput,
              designation: designationInput.trim() || null,
              employeeBadgeId: employeeBadgeInput.trim() || null,
              officeAddress: officeAddressInput.trim() || null,
            }
          : {}),
      });
      if (res.success && res.data) {
        updateUser(res.data);
        setSuccessMsg('Profile & officer details saved successfully.');
        showToast('Profile details saved successfully.', 'success');
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || 'Failed to save profile details.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  if (loadingProfile) {
    return <LoadingSpinner message="Loading profile & KYC status..." />;
  }

  return (
    <div className="flex flex-col gap-gutter-lg max-w-4xl">
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Citizen Profile &amp; DigiLocker e-KYC
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Manage your account identity and DigiLocker attestation for trusted property verification and building permissions.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-soft-coral dark:bg-soft-coral/15 border border-on-soft-coral/35 px-gutter-md py-3 text-on-soft-coral dark:text-soft-coral font-body text-body-sm"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-xl bg-soft-sage/80 dark:bg-luminous-mint/15 border border-mint-emerald/40 px-gutter-md py-3 text-on-soft-sage dark:text-luminous-mint font-body text-body-sm"
        >
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        {/* Account Profile Card */}
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline dark:border-dark-outline">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Account Details
            </h2>
            <KycBadge verified={user?.isKycVerified} />
          </div>

          <form onSubmit={handleSaveProfile} className="flex flex-col gap-3 text-sm">
            <div>
              <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullNameInput}
                onChange={(e) => setFullNameInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-sm"
              />
            </div>
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                Email Address
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                {user?.email}
              </span>
            </div>
            <div>
              <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
              />
            </div>
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                Governance Role
              </span>
              <span className="inline-flex mt-1 px-2.5 py-0.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-deep-emerald dark:text-luminous-mint">
                {user?.role}
              </span>
            </div>
            {(user?.role === 'VERIFICATION_OFFICER' || user?.role === 'ADMIN') && (
              <div className="pt-2 border-t border-light-outline dark:border-dark-outline flex flex-col gap-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="font-label text-xs text-light-on-surface-variant block mb-1">
                      Designation
                    </label>
                    <input
                      type="text"
                      value={designationInput}
                      onChange={(e) => setDesignationInput(e.target.value)}
                      placeholder="e.g. Circle Revenue Officer"
                      className="w-full px-3 py-1.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-xs"
                    />
                  </div>
                  <div>
                    <label className="font-label text-xs text-light-on-surface-variant block mb-1">
                      Employee / Badge ID
                    </label>
                    <input
                      type="text"
                      value={employeeBadgeInput}
                      onChange={(e) => setEmployeeBadgeInput(e.target.value)}
                      placeholder="e.g. MH-REV-4082"
                      className="w-full px-3 py-1.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block mb-1">
                    Office Address
                  </label>
                  <input
                    type="text"
                    value={officeAddressInput}
                    onChange={(e) => setOfficeAddressInput(e.target.value)}
                    placeholder="e.g. Tehsil Office, Mulshi, Pune 412115"
                    className="w-full px-3 py-1.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-xs"
                  />
                </div>
                <div>
                  <label className="font-label text-xs text-light-on-surface-variant block mb-1">
                    Primary Jurisdiction Region
                  </label>
                  <select
                    value={regionInput}
                    onChange={(e) => setRegionInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant text-xs"
                  >
                    <option value="Pune">Pune</option>
                    <option value="Nashik">Nashik</option>
                    <option value="Mumbai">Mumbai</option>
                    <option value="Thane">Thane</option>
                    <option value="Nagpur">Nagpur</option>
                    <option value="Kolhapur">Kolhapur</option>
                    <option value="Chhatrapati Sambhajinagar">
                      Chhatrapati Sambhajinagar
                    </option>
                  </select>
                </div>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2 rounded-full bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint font-label text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-50"
              >
                {savingProfile ? 'Saving Details...' : 'Save Profile Details'}
              </button>
            </div>
          </form>
        </section>

        {/* DigiLocker Verification Card */}
        <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-soft-sage dark:bg-luminous-mint/15 text-deep-emerald dark:text-luminous-mint flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  verified_user
                </span>
              </div>
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Verify Citizen Identity via DigiLocker
                </h2>
                <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Zero-Storage SHA-256 Attestation • OAuth &amp; Sandbox Ready
                </p>
              </div>
            </div>

            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-2 leading-relaxed">
              Linking DigiLocker attests your legal name and consent for land parcel registration, building permissions, and RFCTLARR compensation notices. GeoTrust stores only a non-reversible SHA-256 hash—never raw Aadhaar or PAN digits.
            </p>
          </div>

          {user?.isKycVerified ? (
            <div className="rounded-xl bg-soft-sage/60 dark:bg-luminous-mint/10 border border-mint-emerald/35 p-4 flex flex-col gap-1">
              <div className="flex items-center gap-2 font-label text-label-md text-on-soft-sage dark:text-luminous-mint font-semibold">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  check_circle
                </span>
                <span>Identity Verified ({user.kycProvider || 'DIGILOCKER_SANDBOX'})</span>
              </div>
              {user.kycVerifiedAt && (
                <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Verified on {new Date(user.kycVerifiedAt).toLocaleString()}
                </span>
              )}
            </div>
          ) : (
            <button
              type="button"
              disabled={initiating}
              onClick={handleStartDigiLocker}
              className="w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-3 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-label-lg shadow-sm hover:opacity-95 disabled:opacity-50 transition"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                fingerprint
              </span>
              <span>
                {initiating
                  ? 'Connecting to DigiLocker...'
                  : 'Verify Citizen Identity via DigiLocker'}
              </span>
            </button>
          )}
        </section>
      </div>

      {/* DigiLocker Consent + OTP Sandbox Modal */}
      {showKycModal && kycSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="digilocker-modal-title"
          className="fixed inset-0 z-[1150] flex items-center justify-center p-4 bg-forest-slate/70 backdrop-blur-sm"
          onClick={() => !verifying && setShowKycModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-deep-emerald dark:text-luminous-mint font-semibold">
                  DigiLocker Consent Gateway (Sandbox)
                </span>
                <h3
                  id="digilocker-modal-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface mt-0.5"
                >
                  Authorize Citizen Identity
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !verifying && setShowKycModal(false)}
                aria-label="Close DigiLocker modal"
                className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface dark:hover:bg-dark-surface"
              >
                &times;
              </button>
            </header>

            <div className="rounded-lg bg-soft-sage/50 dark:bg-luminous-mint/10 border border-mint-emerald/30 p-3 text-xs font-body text-light-on-surface dark:text-dark-on-surface">
              OTP sent to registered mobile{' '}
              <strong className="font-mono">{kycSession.maskedPhone}</strong>.
              Sandbox Demo OTP:{' '}
              <strong className="font-mono text-deep-emerald dark:text-luminous-mint">
                {kycSession.demoOtp}
              </strong>
            </div>

            <form onSubmit={handleVerifySubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Name as per DigiLocker Record
                </label>
                <input
                  type="text"
                  required
                  value={verifiedName}
                  onChange={(e) => setVerifiedName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  6-Digit DigiLocker OTP *
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Enter 482910"
                  className="w-full px-3.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald tracking-widest"
                />
              </div>

              <label className="flex items-start gap-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 accent-mint-emerald"
                />
                <span>{kycSession.consentPrompt}</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline dark:border-dark-outline">
                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => setShowKycModal(false)}
                  className="px-4 py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-xs text-light-on-surface-variant"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifying || !consentAccepted}
                  className="px-5 py-2 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  {verifying ? 'Verifying...' : 'Complete e-KYC'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
