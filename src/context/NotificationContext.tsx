import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  to: string;
  tone: 'alarm' | 'food' | 'exchange' | 'tatkal';
  timestamp: string;
  read: boolean;
}

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  markAllRead: () => void;
  pushNotification: (n: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => void;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      return;
    }
    try {
      const [alarmsRes, foodRes, tatkalRes] = await Promise.all([
        api.get<{ alarms: { id: string; destinationName: string; trainNumber: string; estimatedArrival: string; active: boolean }[] }>('/alarms/my'),
        api.get<{ orders: { id: string; orderCode: string; stationName: string; status: string; coach: string; seatNumber: string }[] }>('/food/orders/my'),
        api.get<{ tokens: { id: string; token: string; trainNumber: string; status: string }[] }>('/tatkal/my'),
      ]);

      const items: AppNotification[] = [];
      for (const a of (alarmsRes.data.alarms || []).filter((x) => x.active).slice(0, 3)) {
        items.push({
          id: `alm-${a.id}`,
          title: `Destination alarm armed · ${a.trainNumber}`,
          message: `Alert before ${a.destinationName} (ETA ${a.estimatedArrival}).`,
          to: '/alarms',
          tone: 'alarm',
          timestamp: 'Active',
          read: false,
        });
      }
      for (const o of (foodRes.data.orders || []).slice(0, 3)) {
        items.push({
          id: `fod-${o.id}`,
          title: `Food order ${o.orderCode}`,
          message: `${o.status.replace(/_/g, ' ')} at ${o.stationName} (Coach ${o.coach}, Seat ${o.seatNumber}).`,
          to: '/food-delivery',
          tone: 'food',
          timestamp: o.status,
          read: o.status === 'DELIVERED_TO_SEAT',
        });
      }
      for (const t of (tatkalRes.data.tokens || []).filter((x) => x.status === 'READY' || x.status === 'WAITING').slice(0, 2)) {
        items.push({
          id: `tkl-${t.id}`,
          title: `Tatkal queue ${t.token}`,
          message: t.status === 'READY' ? `Your turn is ready for train ${t.trainNumber}!` : `Waiting in queue for train ${t.trainNumber}.`,
          to: '/tatkal',
          tone: 'tatkal',
          timestamp: t.status,
          read: false,
        });
      }
      setNotifications(items);
    } catch {
      // Quiet fail when unauthenticated or offline
    }
  }, [user]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  const pushNotification = useCallback((n: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => {
    setNotifications((prev) => [
      {
        ...n,
        id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: 'Just now',
        read: false,
      },
      ...prev.slice(0, 12),
    ]);
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, markAllRead, pushNotification, refreshNotifications }}>
      {children}
    </NotificationContext.Provider>
  );
};

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
