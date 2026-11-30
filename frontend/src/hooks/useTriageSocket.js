import { useEffect, useRef, useState } from 'react';

export function useTriageSocket({ token = '', enabled = true, onMessage }) {
  const [wsConnected, setWsConnected] = useState(false);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!enabled) return undefined;

    let active = true;
    let ws = null;
    let reconnectTimer = null;

    function connect() {
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const path = token ? `/ws/triage/${encodeURIComponent(token)}/` : '/ws/triage/';

      try {
        ws = new WebSocket(`${proto}//${window.location.host}${path}`);
        ws.onopen = () => {
          if (active) setWsConnected(true);
        };
        ws.onmessage = (e) => {
          try {
            const msg = JSON.parse(e.data);
            if (active && onMessageRef.current) {
              onMessageRef.current(msg);
            }
          } catch {
            // ignore malformed JSON
          }
        };
        ws.onclose = () => {
          if (!active) return;
          setWsConnected(false);
          reconnectTimer = setTimeout(connect, 3500);
        };
      } catch {
        if (active) {
          setWsConnected(false);
          reconnectTimer = setTimeout(connect, 3500);
        }
      }
    }

    connect();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        try {
          ws.onclose = null;
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [token, enabled]);

  return wsConnected;
}
