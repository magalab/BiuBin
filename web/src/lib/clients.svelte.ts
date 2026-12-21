import mqtt, { type MqttClient } from 'mqtt';

export class HttpSession {
  busy = $state(false);
  path = $state('/anything/from-the-browser?source=biubin');
  result = $state('');
  status = $state<number | null>(null);
  durationMs = $state<number | null>(null);

  async call(url: string) {
    this.busy = true;
    this.result = '';
    this.status = null;
    this.durationMs = null;
    const started = performance.now();
    try {
      const response = await fetch(url);
      this.status = response.status;
      this.durationMs = Math.round(performance.now() - started);
      const text = await response.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // non-JSON response body
      }
      this.result = `${response.status} ${response.statusText}\n${formatted}`;
    } catch (error) {
      this.durationMs = Math.round(performance.now() - started);
      this.result = error instanceof Error ? error.message : 'request failed';
    } finally {
      this.busy = false;
    }
  }

  clear() {
    this.result = '';
    this.status = null;
    this.durationMs = null;
  }
}

export class GraphqlSession {
  busy = $state(false);
  query = $state('{ echo(input: { message: "hello from GraphQL", repeat: 2 }) { message repeated } }');
  variables = $state('{}');
  result = $state('');
  status = $state<number | null>(null);
  durationMs = $state<number | null>(null);

  async call() {
    this.busy = true;
    this.result = '';
    this.status = null;
    this.durationMs = null;
    const started = performance.now();
    try {
      const parsedVariables = JSON.parse(this.variables) as Record<string, unknown>;
      const response = await fetch('/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: this.query, variables: parsedVariables }),
      });
      this.status = response.status;
      this.durationMs = Math.round(performance.now() - started);
      this.result = `${response.status} ${response.statusText}\n${JSON.stringify(await response.json(), null, 2)}`;
    } catch (error) {
      this.durationMs = Math.round(performance.now() - started);
      this.result = error instanceof Error ? error.message : 'GraphQL request failed';
    } finally {
      this.busy = false;
    }
  }

  clear() {
    this.result = '';
    this.status = null;
    this.durationMs = null;
  }
}

export class WsSession {
  socket = $state<WebSocket | null>(null);
  state = $state('disconnected');
  message = $state('hello from the browser');
  messages = $state<string[]>([]);

  connect(url: string) {
    if (this.socket) return;
    const ws = new WebSocket(url);
    this.socket = ws;
    this.state = 'connecting';
    ws.onopen = () => {
      this.state = 'connected';
    };
    ws.onmessage = (event) => {
      this.messages = [
        `${new Date().toLocaleTimeString()}  ${String(event.data)}`,
        ...this.messages,
      ].slice(0, 20);
    };
    ws.onerror = () => {
      this.state = 'error';
    };
    ws.onclose = () => {
      this.state = 'disconnected';
      this.socket = null;
    };
  }

  send() {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(this.message);
    }
  }

  disconnect() {
    this.socket?.close(1000, 'browser closed');
    this.socket = null;
    this.state = 'disconnected';
  }

  clear() {
    this.messages = [];
  }
}

export class SseSession {
  source = $state<EventSource | null>(null);
  state = $state('stopped');
  messages = $state<string[]>([]);

  start() {
    if (this.source) return;
    this.messages = [];
    const sse = new EventSource('/sse/ticker?interval_ms=500&count=8');
    this.source = sse;
    this.state = 'connecting';
    sse.onopen = () => {
      this.state = 'connected';
    };
    const recordMessage = (event: MessageEvent<string>) => {
      this.messages = [`${event.lastEventId || '-'}  ${event.data}`, ...this.messages].slice(0, 20);
    };
    sse.onmessage = recordMessage;
    sse.addEventListener('tick', recordMessage as EventListener);
    sse.onerror = () => {
      this.state = 'stopped';
      sse.close();
      this.source = null;
    };
  }

  stop() {
    this.source?.close();
    this.source = null;
    this.state = 'stopped';
  }

  clear() {
    this.messages = [];
  }
}

export class MqttSession {
  client = $state<MqttClient | null>(null);
  state = $state('disconnected');
  topic = $state('biubin/browser/demo');
  payload = $state('hello over MQTT');
  qos = $state<0 | 1 | 2>(0);
  retain = $state(false);
  messages = $state<string[]>([]);

  connect(url: string, enabled: boolean) {
    if (this.client || !enabled) return;
    this.messages = [];
    this.state = 'connecting';
    const client = mqtt.connect(url, {
      clientId: `biubin-web-${Math.random().toString(16).slice(2)}`,
      reconnectPeriod: 0,
      clean: true,
    });
    this.client = client;
    client.on('connect', () => {
      this.state = 'connected';
      client.subscribe(this.topic);
    });
    client.on('message', (topic, payload) => {
      this.messages = [`${topic}  ${payload.toString()}`, ...this.messages].slice(0, 20);
    });
    client.on('error', (error) => {
      this.state = `error: ${error.message}`;
      client.end(true);
      this.client = null;
    });
    client.on('close', () => {
      this.state = 'disconnected';
      this.client = null;
    });
  }

  publish() {
    if (!this.client || this.state !== 'connected') return;
    this.client.publish(this.topic, this.payload, { qos: this.qos, retain: this.retain });
  }

  disconnect() {
    this.client?.end(true);
    this.client = null;
    this.state = 'disconnected';
  }

  clear() {
    this.messages = [];
  }
}
