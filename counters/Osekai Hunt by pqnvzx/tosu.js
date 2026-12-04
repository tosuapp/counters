// Only the command socket is needed. This overlay never subscribes to game
// state or /websocket/v2, so no high-frequency game payload is requested.
export function connectSettings(onSettings, onStatus) {
  const folder =
    window.COUNTER_PATH ||
    decodeURIComponent(location.pathname.replace(/\/index\.html$/, '').replace(/^\/+|\/+$/g, ''));
  let socket;
  let reconnectTimer;
  let stopped = false;
  let retryDelay = 1000;

  function connect() {
    socket = new WebSocket(
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/websocket/commands?l=${encodeURIComponent(folder)}`
    );
    socket.onopen = () => {
      retryDelay = 1000;
      onStatus('');
      // No game fields are used; the commands endpoint has no state stream.
      socket.send(`applyFilters:${JSON.stringify([])}`);
      socket.send(`getSettings:${encodeURIComponent(folder)}`);
    };
    socket.onmessage = (event) => {
      try {
        const { command, message } = JSON.parse(event.data);
        if (message?.error) throw new Error(message.error);
        if (command === 'getSettings' && message && typeof message === 'object') {
          onSettings(message);
        }
      } catch (error) {
        onStatus(`Settings: ${error.message}`);
      }
    };
    socket.onclose = () => {
      if (stopped) return;
      onStatus('Reconnecting to tosu settings…');
      reconnectTimer = setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 15000);
    };
    socket.onerror = () => socket.close();
  }

  connect();
  window.addEventListener('pagehide', () => {
    stopped = true;
    clearTimeout(reconnectTimer);
    socket?.close();
  });

  return {
    async saveTarget(medalId) {
      // Saving only this field preserves unrelated settings changed in tosu.
      const response = await fetch(
        `/api/counters/settings/${folder.split('/').map(encodeURIComponent).join('/')}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([{ uniqueID: 'selectedMedalId', value: medalId }]),
          signal: AbortSignal.timeout(5000)
        }
      );
      if (!response.ok) throw new Error('Could not save the selected medal in tosu.');
      const result = await response.json();
      if (result.error) throw new Error(result.error);
    }
  };
}
