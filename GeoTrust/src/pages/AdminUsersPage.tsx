import React, { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { User, Role } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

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
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full font-mono text-mono-sm ${styles.badge}`}
                      >
                        {u.role}
                      </span>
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
                      <button
                        type="button"
                        disabled={updatingId === u.id || selectedRole === u.role}
                        onClick={() => handleRoleChange(u.id, u.fullName, selectedRole)}
                        className="px-3.5 py-1.5 rounded-full bg-forest-slate dark:bg-dark-primary text-on-forest-slate dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity duration-state-change disabled:opacity-45"
                      >
                        {updatingId === u.id ? 'Saving...' : 'Update'}
                      </button>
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
    </div>
  );
};
