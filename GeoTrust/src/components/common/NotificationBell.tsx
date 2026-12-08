import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { notificationService } from '../../services/notificationService';
import { NotificationItem } from '../../types';

export const NotificationBell: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setLoading(true);
      const res = await notificationService.getNotifications();
      if (res.success && Array.isArray(res.data)) {
        setNotifications(res.data);
      }
    } catch {
      // Silently ignore polling failures
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchNotifications();
    if (!isAuthenticated) return undefined;
    const interval = window.setInterval(fetchNotifications, 30_000);
    return () => window.clearInterval(interval);
  }, [fetchNotifications, isAuthenticated]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  if (!isAuthenticated) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const resolveDestination = (n: NotificationItem): string => {
    const text = `${n.title} ${n.message}`.toLowerCase();
    if (text.includes('acquisition') || text.includes('road')) {
      return '/acquisitions';
    }
    if (
      text.includes('bandhkam') ||
      text.includes('building') ||
      text.includes('commencement') ||
      text.includes('occupancy') ||
      text.includes('plinth')
    ) {
      return '/building-permissions';
    }
    if (text.includes('digilocker') || text.includes('kyc')) {
      return '/profile';
    }
    if (text.includes('deletion')) {
      return user?.role === 'VERIFICATION_OFFICER' || user?.role === 'ADMIN'
        ? '/officer/dashboard'
        : '/properties';
    }
    return user?.role === 'VERIFICATION_OFFICER'
      ? '/officer/dashboard'
      : '/applications';
  };

  const handleNotificationClick = async (n: NotificationItem) => {
    if (!n.isRead) {
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
      );
      notificationService.markAsRead(n.id).catch(() => {});
    }
    setOpen(false);
    navigate(resolveDestination(n));
  };

  const handleMarkAsRead = async (
    e: React.MouseEvent,
    id: string
  ) => {
    e.stopPropagation();
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
    );
    try {
      await notificationService.markAsRead(id);
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    try {
      await notificationService.markAllAsRead();
    } catch {
      // Ignore
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchNotifications();
        }}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:border-mint-emerald dark:hover:border-luminous-mint transition-colors shadow-sm"
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          notifications
        </span>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#EF4444] text-white font-mono text-[11px] font-bold flex items-center justify-center shadow">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="In-app notification center"
          className="absolute right-0 mt-2 w-[min(92vw,390px)] max-h-[72vh] rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-2xl z-[1200] flex flex-col overflow-hidden"
        >
          <header className="px-4 py-3 border-b border-light-outline dark:border-dark-outline flex items-center justify-between gap-2 bg-light-surface/70 dark:bg-dark-surface/70">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-title-md text-mint-emerald dark:text-luminous-mint"
                aria-hidden="true"
              >
                notifications_active
              </span>
              <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-soft-sage dark:bg-luminous-mint/15 font-mono text-[11px] text-deep-emerald dark:text-luminous-mint">
                  {unreadCount} new
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAllRead}
                className="font-label text-xs text-deep-emerald dark:text-luminous-mint hover:underline disabled:opacity-50"
              >
                Mark all read
              </button>
            )}
          </header>

          <div className="flex-1 overflow-y-auto divide-y divide-light-outline dark:divide-dark-outline">
            {loading && notifications.length === 0 ? (
              <div className="p-6 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-headline-lg opacity-50" aria-hidden="true">
                  notifications_off
                </span>
                <p className="font-body text-body-sm">
                  You&apos;re all caught up! No notifications yet.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleNotificationClick(n)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNotificationClick(n);
                    }
                  }}
                  className={`p-3.5 cursor-pointer transition-colors hover:bg-light-surface dark:hover:bg-dark-surface/70 flex items-start gap-2.5 ${
                    !n.isRead
                      ? 'bg-soft-sage/30 dark:bg-luminous-mint/5'
                      : ''
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-2 shrink-0 ${
                      !n.isRead
                        ? 'bg-mint-emerald dark:bg-luminous-mint'
                        : 'bg-transparent'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-label text-label-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={(e) => handleMarkAsRead(e, n.id)}
                          title="Mark as read"
                          className="text-[11px] font-label text-deep-emerald dark:text-luminous-mint hover:underline shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 leading-relaxed">
                      {n.message}
                    </p>
                    <p className="font-mono text-[10px] text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/75 mt-1">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
