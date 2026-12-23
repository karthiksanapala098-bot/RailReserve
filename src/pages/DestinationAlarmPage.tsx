import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, Clock, Trash2, Volume2 } from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import { RailLoader } from '../components/RailLoader';
import { getTomorrowIso } from '../utils/format';

interface TrackableTrain {
  trainId: string;
  trainNumber: string;
  trainName: string;
  sourceCode: string;
  destinationCode: string;
}

interface AlarmItem {
  id: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  destinationCode: string;
  destinationName: string;
  journeyDate: string;
  alertBeforeMinutes: number;
  pushEnabled: boolean;
  soundEnabled: boolean;
  active: boolean;
  estimatedArrival: string;
}

export const DestinationAlarmPage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const { refreshNotifications, pushNotification } = useNotifications();

  const [trains, setTrains] = useState<TrackableTrain[]>([]);
  const [alarms, setAlarms] = useState<AlarmItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [permission, setPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const [selectedTrainId, setSelectedTrainId] = useState('');
  const [destinationCode, setDestinationCode] = useState('');
  const [stops, setStops] = useState<{ stationCode: string; stationName: string }[]>([]);
  const [journeyDate, setJourneyDate] = useState(getTomorrowIso());
  const [alertBeforeMinutes, setAlertBeforeMinutes] = useState(10);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const tRes = await api.get<{ trains: TrackableTrain[] }>('/tracker/trains');
      const list = tRes.data.trains || [];
      setTrains(list);
      if (list.length > 0 && !selectedTrainId) {
        setSelectedTrainId(list[0].trainId);
      }
      if (user) {
        const aRes = await api.get<{ alarms: AlarmItem[] }>('/alarms/my');
        setAlarms(aRes.data.alarms || []);
      }
    } catch (err) {
      notify({ title: 'Could not load alarm options', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [user, selectedTrainId, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedTrainId) return;
    api
      .get<{ tracking: { stops: { stationCode: string; stationName: string }[] } }>(
        `/tracker/train/${encodeURIComponent(selectedTrainId)}`
      )
      .then((res) => {
        const st = res.data.tracking.stops || [];
        setStops(st);
        if (st.length > 0) setDestinationCode(st[st.length - 1].stationCode);
      })
      .catch(() => setStops([]));
  }, [selectedTrainId]);

  const requestPushPermission = async () => {
    if (typeof Notification === 'undefined') {
      notify({ title: 'Browser notifications unavailable', description: 'In-app alerts will still work.', tone: 'info' });
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    notify({
      title: result === 'granted' ? 'Push notifications enabled' : 'Permission declined',
      description: result === 'granted' ? 'You will receive alerts 10 minutes before arrival.' : 'In-app alerts remain active.',
      tone: result === 'granted' ? 'success' : 'info',
    });
  };

  const triggerTestAlert = (label: string, stationName: string) => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('RailReserve Destination Alarm', {
        body: `${label}: Approaching ${stationName}. Please prepare your luggage.`,
      });
    }
    pushNotification({
      title: label,
      message: `Approaching ${stationName} (demo alarm preview).`,
      to: '/alarms',
      tone: 'alarm',
    });
    notify({ title: label, description: `Approaching ${stationName}.`, tone: 'info' });
  };

  const handleSaveAlarm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify({ title: 'Sign in required', description: 'Please sign in to save destination alarms.', tone: 'info' });
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ alarm: AlarmItem }>('/alarms', {
        trainId: selectedTrainId,
        destinationCode,
        journeyDate,
        alertBeforeMinutes,
        pushEnabled,
        soundEnabled,
      });
      setAlarms((prev) => [res.data.alarm, ...prev]);
      await refreshNotifications();
      notify({
        title: 'Destination alarm armed',
        description: `Alert set ${alertBeforeMinutes} min before ${res.data.alarm.destinationName}.`,
        tone: 'success',
      });
    } catch (err) {
      notify({ title: 'Could not set alarm', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggleAlarmActive = async (alarm: AlarmItem) => {
    try {
      const res = await api.patch<{ alarm: AlarmItem }>(`/alarms/${alarm.id}`, { active: !alarm.active });
      setAlarms((prev) => prev.map((a) => (a.id === alarm.id ? res.data.alarm : a)));
      await refreshNotifications();
    } catch (err) {
      notify({ title: 'Update failed', description: extractApiError(err, 'Try again.'), tone: 'error' });
    }
  };

  const deleteAlarm = async (id: string) => {
    try {
      await api.delete(`/alarms/${id}`);
      setAlarms((prev) => prev.filter((a) => a.id !== id));
      await refreshNotifications();
      notify({ title: 'Alarm removed', tone: 'info' });
    } catch (err) {
      notify({ title: 'Delete failed', description: extractApiError(err, 'Try again.'), tone: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-12">
        <RailLoader label="Preparing destination alarm settings..." />
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
            Smart Wake-Up Alerts · Demo Live Tracking Integration
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white mt-1">
            Smart Destination Alarm
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Receive a notification approximately 10 minutes before your destination and another when arriving at the station, even while multitasking.
          </p>
        </div>

        <button
          type="button"
          onClick={requestPushPermission}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1F3A] hover:border-[#1D4ED8] text-[#0B1F3A] dark:text-white whitespace-nowrap cursor-pointer"
        >
          <Bell className="w-4 h-4 text-[#EA580C]" />
          {permission === 'granted' ? 'Push Notifications Active' : 'Enable Push Notifications'}
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveAlarm}
          className="lg:col-span-5 bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <BellRing className="w-5 h-5 text-[#EA580C]" />
            Configure Arrival Alert
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Select Train</label>
            <select
              value={selectedTrainId}
              onChange={(e) => setSelectedTrainId(e.target.value)}
              className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {trains.map((t) => (
                <option key={t.trainId} value={t.trainId}>
                  {t.trainNumber} · {t.trainName} ({t.sourceCode} → {t.destinationCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Destination Stop
            </label>
            <select
              value={destinationCode}
              onChange={(e) => setDestinationCode(e.target.value)}
              className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {stops.map((s) => (
                <option key={s.stationCode} value={s.stationCode}>
                  {s.stationName} ({s.stationCode})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Journey Date</label>
              <input
                type="date"
                value={journeyDate}
                onChange={(e) => setJourneyDate(e.target.value)}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Alert Lead Time
              </label>
              <select
                value={alertBeforeMinutes}
                onChange={(e) => setAlertBeforeMinutes(Number(e.target.value))}
                className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value={5}>5 min before</option>
                <option value={10}>10 min before</option>
                <option value={15}>15 min before</option>
                <option value={30}>30 min before</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs text-slate-700 dark:text-slate-200">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={pushEnabled} onChange={(e) => setPushEnabled(e.target.checked)} className="accent-[#1D4ED8]" />
              Browser Push Notification
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={soundEnabled} onChange={(e) => setSoundEnabled(e.target.checked)} className="accent-[#EA580C]" />
              <Volume2 className="w-3.5 h-3.5" /> In-App Alert Chime
            </label>
          </div>

          {!user ? (
            <Link
              to="/login?redirect=/alarms"
              className="w-full h-11 rounded-xl bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center justify-center"
            >
              Sign In to Arm Alarm
            </Link>
          ) : (
            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {saving ? 'Saving Alarm...' : 'Activate Destination Alarm'}
            </button>
          )}
        </form>

        {/* Active Alarms List */}
        <div className="lg:col-span-7 space-y-4">
          {alarms.length === 0 ? (
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
              <BellRing className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">No alarms configured yet</h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Choose your train and destination station to get notified before arrival.
              </p>
            </div>
          ) : (
            alarms.map((alarm) => (
              <article
                key={alarm.id}
                className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{alarm.trainNumber}</span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className={alarm.active ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}>
                      {alarm.active ? 'Armed' : 'Paused'}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                    {alarm.destinationName} ({alarm.destinationCode})
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    ETA {alarm.estimatedArrival} · Alert {alarm.alertBeforeMinutes} min prior & on arrival
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => triggerTestAlert('10-Min Pre-Arrival Alert', alarm.destinationName)}
                    className="px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 bg-[#1D4ED8]/10 dark:bg-blue-900/40 rounded-lg cursor-pointer"
                  >
                    Preview Alert
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAlarmActive(alarm)}
                    className="px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    {alarm.active ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAlarm(alarm.id)}
                    aria-label="Delete alarm"
                    className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
