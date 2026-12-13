import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { getApiBase, getSocketBase } from '../config';

const emptyState = {
  systemOnline: false,
  mqttConnected: false,
  lastUpdate: null,
  device: { online: false },
  sensors: {
    mq2: { raw: null, level: null, valid: null },
    mq6: { raw: null, level: null, valid: null },
    flame: { detected: false },
  },
  status: {
    condition: 'UNKNOWN',
    emergency: false,
    mode: 'AUTOMATIC',
    servo: 'CLOSED',
    warmup: false,
  },
  servo: { position: 'CLOSED', emergencyOverride: false, angle: 0 },
  mode: 'AUTOMATIC',
};

function showBrowserNotification(title, body, tag) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, {
      body,
      tag: tag || 'lpg-monitor',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      renotify: true,
    });
    setTimeout(() => n.close(), 6000);
  } catch {
    /* ignore */
  }
}

function playAlertBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 880;
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 180);
  } catch {
    /* ignore */
  }
}

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function useSafetySocket(token = '') {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState(emptyState);
  const [alarms, setAlarms] = useState([]);
  const [commands, setCommands] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [mqSeries, setMqSeries] = useState({ mq2: [], mq6: [], labels: [] });
  const [toast, setToast] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const toastTimer = useRef(null);
  const idRef = useRef(1);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const pushNotification = useCallback((title, message, tone = 'info') => {
    const item = {
      id: idRef.current++,
      title,
      message,
      tone,
      ts: Date.now(),
      read: false,
    };
    setNotifications((prev) => [item, ...prev].slice(0, 40));
  }, []);

  const pushToast = useCallback((message, tone = 'info') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const markNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearNotifications = useCallback(() => setNotifications([]), []);

  useEffect(() => {
    if (!token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnected(false);
      return undefined;
    }

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    const API_URL = getApiBase();
    const SOCKET_URL = getSocketBase();
    if (!API_URL || !SOCKET_URL) {
      setConnected(false);
      return undefined;
    }

    // Guard: never attach Socket.IO to a dead local backend by mistake
    if (/localhost|127\.0\.0\.1/i.test(SOCKET_URL) &&
        String(import.meta.env.VITE_USE_LOCAL_API || '').toLowerCase() !== 'true') {
      console.warn('[LPG] Refusing localhost socket — using cloud API');
    }
    console.info('[LPG] API', API_URL, '| Socket', SOCKET_URL);

    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      timeout: 20000,
      auth: { token },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('getHistory', { limit: 120, alarmLimit: 40, commandLimit: 40 }, (data) => {
        if (!data) return;
        setAlarms(data.alarms || []);
        setCommands(data.commands || []);
        setAnalytics(data.analytics || null);
        seedSeries(data.sensors || []);
      });
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('state', (snap) => {
      setState(snap);
      pushSeries(snap);
    });

    socket.on('alarm', (alarm) => {
      setAlarms((prev) =>
        [{ ...alarm, created_at: new Date().toISOString() }, ...prev].slice(0, 50)
      );
      const critical =
        alarm.severity === 'CRITICAL' ||
        alarm.type === 'GAS_LEAK' ||
        alarm.type === 'FIRE';
      const text = `${alarm.type}: ${alarm.message || alarm.severity || ''}`;
      pushToast(text, critical ? 'danger' : 'warn');
      pushNotification('Alarm', text, critical ? 'danger' : 'warn');
      showBrowserNotification('LPG Monitor', text, `alarm-${alarm.type}`);
      if (critical) playAlertBeep();
      fetch(`${API_URL}/api/analytics`, { headers: authHeaders(tokenRef.current) })
        .then((r) => r.json())
        .then(setAnalytics)
        .catch(() => {});
    });

    socket.on('command', (cmd) => {
      setCommands((prev) =>
        [
          {
            action: cmd.action,
            accepted: cmd.accepted ? 1 : 0,
            reason: cmd.reason,
            created_at: new Date().toISOString(),
            source: 'dashboard',
          },
          ...prev,
        ].slice(0, 50)
      );
      const msg = cmd.accepted ? `${cmd.action} OK` : `${cmd.action} rejected`;
      pushToast(msg, cmd.accepted ? 'info' : 'warn');
      pushNotification('Command', cmd.reason || msg, cmd.accepted ? 'info' : 'warn');
    });

    fetch(`${API_URL}/api/state`, { headers: authHeaders(token) })
      .then((r) => r.json())
      .then(setState)
      .catch(() => {});

    fetch(`${API_URL}/api/analytics`, { headers: authHeaders(token) })
      .then((r) => r.json())
      .then(setAnalytics)
      .catch(() => {});

    fetch(`${API_URL}/api/history/alarms?limit=40`, { headers: authHeaders(token) })
      .then((r) => r.json())
      .then((rows) => setAlarms(rows || []))
      .catch(() => {});

    fetch(`${API_URL}/api/history/commands?limit=40`, { headers: authHeaders(token) })
      .then((r) => r.json())
      .then((rows) => setCommands(rows || []))
      .catch(() => {});

    return () => {
      socket.disconnect();
      socketRef.current = null;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [token, pushToast, pushNotification]);

  const seedSeries = (rows) => {
    const mq2 = [];
    const mq6 = [];
    const labels = [];
    rows.forEach((row) => {
      if (row.sensor === 'mq2') {
        mq2.push(Number(row.raw) || 0);
        labels.push(formatTime(row.created_at));
      }
      if (row.sensor === 'mq6') mq6.push(Number(row.raw) || 0);
    });
    const n = Math.min(40, Math.max(mq2.length, mq6.length));
    setMqSeries({
      labels: labels.slice(-n),
      mq2: mq2.slice(-n),
      mq6: mq6.slice(-n),
    });
  };

  const pushSeries = (snap) => {
    const label = new Date().toLocaleTimeString();
    setMqSeries((prev) => ({
      labels: [...prev.labels, label].slice(-40),
      mq2: [...prev.mq2, Number(snap?.sensors?.mq2?.raw) || 0].slice(-40),
      mq6: [...prev.mq6, Number(snap?.sensors?.mq6?.raw) || 0].slice(-40),
    }));
  };

  const sendCommand = useCallback(
    (action, extra = {}) => {
      const body = { action, source: 'dashboard', ...extra };
      const socket = socketRef.current;
      if (socket && socket.connected) {
        socket.emit('command', body);
        return;
      }
      const API_URL = getApiBase();
      if (!API_URL) {
        pushToast('Backend URL missing', 'danger');
        return;
      }
      fetch(`${API_URL}/api/command`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(tokenRef.current),
        },
        body: JSON.stringify(body),
      })
        .then((r) => r.json())
        .then((result) => {
          pushToast(
            result.accepted ? `${result.action} OK` : `${result.action} rejected`,
            result.accepted ? 'info' : 'warn'
          );
          pushNotification('Command', result.reason || result.action, result.accepted ? 'info' : 'warn');
          return fetch(`${API_URL}/api/state`, { headers: authHeaders(tokenRef.current) })
            .then((r) => r.json())
            .then(setState);
        })
        .catch(() => pushToast('Backend unreachable', 'danger'));
    },
    [pushToast, pushNotification]
  );

  return {
    connected,
    state,
    alarms,
    commands,
    analytics,
    mqSeries,
    toast,
    notifications,
    markNotificationsRead,
    clearNotifications,
    sendCommand,
  };
}

function formatTime(value) {
  try {
    return new Date(value).toLocaleTimeString();
  } catch {
    return String(value || '');
  }
}
