import React, { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { User, Role, UserActivityResponse } from '../types';
import { KycBadge } from '../components/common/KycBadge';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const REGION_OPTIONS = [
  'Pune',
  'Nashik',
  'Mumbai',
  'Thane',
  'Nagpur',
  'Kolhapur',
  'Chhatrapati Sambhajinagar',
];

const ROLE_FILTERS: { key: 'ALL' | Role; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'USER', label: 'Citizens' },
  { key: 'VERIFICATION_OFFICER', label: 'Officers' },
  { key: 'ADMIN', label: 'Admins' },
];

export const AdminUsersPage: React.FC = () => {
  const { showToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [pendingRoles, setPendingRoles] = useState<Record<string, Role>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [roleToast, setRoleToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL');
  const [loading, setLoading] = useState(true);

  // User/Officer Activity Drawer State
  const [activityData, setActivityData] = useState<UserActivityResponse | null>(
    null
  );
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [inspectingUser, setInspectingUser] = useState<User | null>(null);
  const [drawerRegion, setDrawerRegion] = useState('');
  const [savingRegion, setSavingRegion] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await api.get('/admin/users');
      if (res.data.data) {
        setUsers(res.data.data);
        const initialRoles: Record<string, Role> = {};
        res.data.data.forEach((u: User) => {
          initialRoles[u.id] = u.role;
        });
        setPendingRoles(initialRoles);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (userId: string, fullName: string, newRole: Role) => {
    setUpdatingId(userId);
    setRoleToast(null);
    try {
      await api.patch(`/admin/users/${userId}/role`, { role: newRole });
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
      );
      setRoleToast(`${fullName} updated to ${newRole}`);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to update user role', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleOpenActivity = async (target: User) => {
    setInspectingUser(target);
    setDrawerRegion(target.assignedRegion || 'Pune');
    setActivityData(null);
    setLoadingActivity(true);
    try {
      const res = await api.get(`/admin/users/${target.id}/activity`);
      if (res.data?.data) {
        setActivityData(res.data.data);
        setDrawerRegion(res.data.data.user?.assignedRegion || 'Pune');
      }
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Failed to load user activity logs',
        'error'
      );
    } finally {
      setLoadingActivity(false);
    }
  };

  const handleSaveUserRegion = async (userId: string, fullName: string) => {
    setSavingRegion(true);
    try {
      const res = await api.patch(`/admin/users/${userId}/region`, {
        assignedRegion: drawerRegion,
      });
      const updatedRegion = res.data?.data?.assignedRegion ?? drawerRegion;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, assignedRegion: updatedRegion } : u
        )
      );
      setActivityData((prev) =>
        prev
          ? { ...prev, user: { ...prev.user, assignedRegion: updatedRegion } }
          : prev
      );
      setRoleToast(`${fullName} jurisdiction set to ${updatedRegion}`);
      showToast(`Jurisdiction updated to ${updatedRegion}.`, 'success');
    } catch (err: any) {
      showToast(
        err.response?.data?.message || 'Failed to update officer region',
        'error'
      );
    } finally {
      setSavingRegion(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
      const matchesQuery =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [users, searchQuery, roleFilter]);

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const getRoleStyles = (role: Role) => {
    if (role === 'VERIFICATION_OFFICER') {
      return {
        avatar: 'bg-soft-sky dark:bg-soft-sky/20 text-on-soft-sky dark:text-soft-sky',
        badge: 'bg-soft-sky dark:bg-soft-sky/20 text-on-soft-sky dark:text-soft-sky',
      };
    }
    if (role === 'ADMIN') {
      return {
        avatar: 'bg-warm-sand dark:bg-warm-gold/20 text-on-warm-sand dark:text-warm-gold',
        badge: 'bg-warm-sand dark:bg-warm-gold/20 text-on-warm-sand dark:text-warm-gold',
      };
    }
    return {
      avatar: 'bg-soft-sage dark:bg-luminous-mint/20 text-on-soft-sage dark:text-luminous-mint',
      badge: 'bg-soft-sage dark:bg-luminous-mint/20 text-on-soft-sage dark:text-luminous-mint',
    };
  };

  if (loading) return <LoadingSpinner message="Loading user directory..." />;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Header & Filter Bar */}
      <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            User Management
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Manage registered citizens, verification officers, and role permissions
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-sm shrink-0">
          <div className="relative w-full sm:w-56">
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or email..."
              aria-label="Search by name or email"
              className="w-full pl-10 pr-3 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5" role="group" aria-label="Filter users by role">
            {ROLE_FILTERS.map((rf) => {
              const isSelected = roleFilter === rf.key;
              const count =
                rf.key === 'ALL'
                  ? users.length
                  : users.filter((u) => u.role === rf.key).length;
              return (
                <button
                  key={rf.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setRoleFilter(rf.key)}
                  className={`px-3 py-2 rounded-full font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                    isSelected
                      ? 'bg-forest-slate dark:bg-dark-primary text-on-forest-slate dark:text-dark-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-forest-slate dark:hover:border-dark-on-surface'
                  }`}
                >
                  {rf.key === 'ALL' ? `All (${count})` : rf.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Users Directory Card */}
      <section className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-[0_8px_24px_-8px_rgba(15,41,46,0.06)] dark:shadow-none p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-2.5">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Users Directory ({filteredUsers.length})
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              RBAC ENABLED
            </span>
          </div>

          {roleToast && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 text-on-soft-sage dark:text-luminous-mint font-label text-label-sm"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                check_circle
              </span>
              <span>{roleToast}</span>
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline dark:border-dark-outline">
                <th
                  scope="col"
                  className="py-3 pr-2 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  User
                </th>
                <th
                  scope="col"
                  className="py-3 px-2 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Email
                </th>
                <th
                  scope="col"
                  className="py-3 px-2 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Status
                </th>
                <th
                  scope="col"
                  className="py-3 px-2 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Current Role
                </th>
                <th
                  scope="col"
                  className="py-3 px-2 font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Change Role
                </th>
                <th
                  scope="col"
                  className="py-3 pl-2 text-right font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline dark:divide-dark-outline">
              {filteredUsers.map((u) => {
                const styles = getRoleStyles(u.role);
                const selectedRole = pendingRoles[u.id] || u.role;
                return (
                  <tr
                    key={u.id}
                    className="hover:bg-light-surface/70 dark:hover:bg-dark-surface/50 transition-colors"
                  >
                    <td className="py-gutter-md pr-2 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${styles.avatar}`}
                        >
                          <span className="font-label text-label-sm font-bold">
                            {getInitials(u.fullName)}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                            {u.fullName}
                          </span>
                          {u.phone && (
                            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {u.phone}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-gutter-md px-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      {u.email}
                    </td>
                    <td className="py-gutter-md px-2 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-deep-emerald dark:text-luminous-mint">
                        <span className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint" aria-hidden="true" />
                        <span>{u.isActive === false ? 'Inactive' : 'Active'}</span>
                      </span>
                    </td>
                    <td className="py-gutter-md px-2 whitespace-nowrap">
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full font-mono text-mono-sm ${styles.badge}`}
                        >
                          {u.role}
                        </span>
                        {u.role === 'VERIFICATION_OFFICER' && (
                          <span className="font-mono text-[11px] text-deep-emerald dark:text-luminous-mint">
                            Region: {u.assignedRegion || 'All Regions'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-gutter-md px-2">
                      <select
                        aria-label={`Change role for ${u.fullName}`}
                        value={selectedRole}
                        onChange={(e) =>
                          setPendingRoles({ ...pendingRoles, [u.id]: e.target.value as Role })
                        }
                        className="w-full min-w-[160px] rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald"
                      >
                        <option value="USER">USER</option>
                        <option value="VERIFICATION_OFFICER">VERIFICATION_OFFICER</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                    <td className="py-gutter-md pl-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenActivity(u)}
                          className="px-3 py-1.5 rounded-full bg-soft-sage/75 dark:bg-luminous-mint/15 border border-mint-emerald/35 text-on-soft-sage dark:text-luminous-mint font-label text-label-sm hover:opacity-90"
                        >
                          Inspect Logs &amp; Activity
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === u.id || selectedRole === u.role}
                          onClick={() => handleRoleChange(u.id, u.fullName, selectedRole)}
                          className="px-3.5 py-1.5 rounded-full bg-forest-slate dark:bg-dark-primary text-on-forest-slate dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity duration-state-change disabled:opacity-45"
                        >
                          {updatingId === u.id ? 'Saving...' : 'Update'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pt-gutter-md border-t border-light-outline dark:border-dark-outline flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            shield_lock
          </span>
          <p className="font-body text-body-sm">
            All role changes are recorded in the platform Security Audit Log.
          </p>
        </div>
      </section>

      {/* User & Officer Activity Inspector Drawer */}
      {inspectingUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1150] flex items-center justify-center p-3 sm:p-6 bg-forest-slate/75 backdrop-blur-sm overflow-y-auto"
          onClick={() => setInspectingUser(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl p-gutter-lg flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-outline dark:border-dark-outline">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    {inspectingUser.fullName}
                  </h3>
                  <KycBadge
                    verified={activityData?.user?.isKycVerified ?? inspectingUser.isKycVerified}
                    compact
                  />
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline font-mono text-[11px]">
                    {inspectingUser.role}
                  </span>
                </div>
                <p className="font-mono text-xs text-light-on-surface-variant mt-0.5">
                  {inspectingUser.email}{' '}
                  {inspectingUser.phone ? `• ${inspectingUser.phone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingUser(null)}
                className="w-8 h-8 rounded-full border border-light-outline-variant flex items-center justify-center hover:bg-light-surface"
              >
                &times;
              </button>
            </header>

            {inspectingUser.role === 'VERIFICATION_OFFICER' && (
              <div className="rounded-xl bg-soft-sage/40 dark:bg-luminous-mint/5 border border-mint-emerald/30 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="font-label text-deep-emerald dark:text-luminous-mint block">
                    Officer Jurisdiction Region
                  </strong>
                  <span className="text-light-on-surface-variant">
                    Used by the AI Regional Officer Matching engine during assignment.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={drawerRegion}
                    onChange={(e) => setDrawerRegion(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant font-mono"
                  >
                    {REGION_OPTIONS.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={savingRegion}
                    onClick={() =>
                      handleSaveUserRegion(inspectingUser.id, inspectingUser.fullName)
                    }
                    className="px-3.5 py-1.5 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald font-label font-semibold disabled:opacity-50"
                  >
                    {savingRegion ? 'Saving...' : 'Save Region'}
                  </button>
                </div>
              </div>
            )}

            {loadingActivity ? (
              <LoadingSpinner message="Loading user & officer activity trail..." />
            ) : activityData ? (
              <div className="flex flex-col gap-gutter-md text-xs">
                {inspectingUser.role === 'VERIFICATION_OFFICER' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3.5 flex flex-col gap-2">
                      <h4 className="font-headline text-title-sm">
                        Assigned Land Applications ({activityData.assignedApplications.length})
                      </h4>
                      {activityData.assignedApplications.length === 0 ? (
                        <p className="text-light-on-surface-variant">No assigned applications.</p>
                      ) : (
                        <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                          {activityData.assignedApplications.map((a) => (
                            <div
                              key={a.id}
                              className="flex items-center justify-between gap-2 p-2 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline"
                            >
                              <span className="font-mono">
                                {a.applicationNumber} • Survey {a.property?.surveyNumber} ({a.property?.district})
                              </span>
                              <StatusBadge status={a.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3.5 flex flex-col gap-2">
                      <h4 className="font-headline text-title-sm">
                        Bandhkam Scrutiny Permits ({activityData.assignedPermits.length})
                      </h4>
                      {activityData.assignedPermits.length === 0 ? (
                        <p className="text-light-on-surface-variant">No Bandhkam permits reviewed.</p>
                      ) : (
                        <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                          {activityData.assignedPermits.map((bp) => (
                            <div
                              key={bp.id}
                              className="flex items-center justify-between gap-2 p-2 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline"
                            >
                              <span className="font-mono truncate">
                                {bp.permitNumber} • {bp.projectTitle}
                              </span>
                              <StatusBadge status={bp.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3.5 flex flex-col gap-2">
                      <h4 className="font-headline text-title-sm">
                        Registered Properties ({activityData.ownedProperties.length})
                      </h4>
                      {activityData.ownedProperties.length === 0 ? (
                        <p className="text-light-on-surface-variant">No registered properties.</p>
                      ) : (
                        <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                          {activityData.ownedProperties.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 p-2 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline"
                            >
                              <span className="font-mono">
                                Survey {p.surveyNumber} • {p.ulpin || 'ULPIN Pending'}
                              </span>
                              <StatusBadge status={p.encumbranceStatus || 'CLEAR'} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3.5 flex flex-col gap-2">
                      <h4 className="font-headline text-title-sm">
                        Bandhkam Applications ({activityData.submittedPermits.length})
                      </h4>
                      {activityData.submittedPermits.length === 0 ? (
                        <p className="text-light-on-surface-variant">No building permits.</p>
                      ) : (
                        <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                          {activityData.submittedPermits.map((bp) => (
                            <div
                              key={bp.id}
                              className="flex items-center justify-between gap-2 p-2 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline"
                            >
                              <span className="font-mono truncate">
                                {bp.permitNumber} • {bp.projectTitle}
                              </span>
                              <StatusBadge status={bp.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline p-3.5 flex flex-col gap-2">
                  <h4 className="font-headline text-title-sm">
                    Chronological AuditLog Trail ({activityData.auditLogs.length})
                  </h4>
                  {activityData.auditLogs.length === 0 ? (
                    <p className="text-light-on-surface-variant">No AuditLog events recorded yet.</p>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-light-outline dark:divide-dark-outline font-mono text-[11px]">
                      {activityData.auditLogs.map((log) => (
                        <div
                          key={log.id}
                          className="py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-deep-emerald dark:text-luminous-mint">
                              {log.action}
                            </span>
                            <span className="text-light-on-surface-variant">
                              {log.entityType} {log.entityId ? `(${log.entityId.slice(0, 8)}...)` : ''}
                            </span>
                          </div>
                          <span className="text-light-on-surface-variant tabular-nums">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
