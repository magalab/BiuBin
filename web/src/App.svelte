<script lang="ts">
  import mqtt, { type MqttClient } from 'mqtt';
  import { onDestroy, onMount } from 'svelte';

  type Ports = {
    http?: number;
    grpc_h2c?: number;
    grpc_tls?: number;
    tcp?: number;
    udp?: number;
    mqtt_tcp?: number;
    mqtt_auth_tcp?: number;
    mqtt_v5?: number;
    mqtt_tls?: number;
    mqtt_ws?: number;
    thrift?: number;
  };

  type Info = {
    name: string;
    version: string;
    bind_host: string;
    advertise_host: string;
    ports: Ports;
    advertised_addresses?: Record<string, string | null>;
    mqtt_enabled: boolean;
    mqtt_tls_enabled: boolean;
    ready: boolean;
  };

  type BiubinEvent = {
    id: string;
    seq: number;
    at: string;
    protocol: string;
    kind: string;
    summary: string;
  };

  type TabId = 'http' | 'ws' | 'graphql' | 'sse' | 'mqtt';

  let activeTab: TabId = 'http';
  let info: Info | null = null;
  let events: BiubinEvent[] = [];
  let loadError = '';
  let copyNotice = '';
  let copyTimer: number | null = null;
  let eventFilter = 'all';

  let busy = false;
  let httpPath = '/anything/from-the-browser?source=biubin';
  let httpResult = '';
  let httpStatus: number | null = null;
  let httpDurationMs: number | null = null;

  let graphqlBusy = false;
  let graphqlQuery = '{ echo(input: { message: "hello from GraphQL", repeat: 2 }) { message repeated } }';
  let graphqlVariables = '{}';
  let graphqlResult = '';
  let graphqlStatus: number | null = null;
  let graphqlDurationMs: number | null = null;

  let ws: WebSocket | null = null;
  let wsState = 'disconnected';
  let wsMessage = 'hello from the browser';
  let wsMessages: string[] = [];

  let sse: EventSource | null = null;
  let sseState = 'stopped';
  let sseMessages: string[] = [];

  let mqttClient: MqttClient | null = null;
  let mqttState = 'disconnected';
  let mqttTopic = 'biubin/browser/demo';
  let mqttPayload = 'hello over MQTT';
  let mqttQos: 0 | 1 | 2 = 0;
  let mqttRetain = false;
  let mqttMessages: string[] = [];

  $: httpUrl = `${window.location.origin}${httpPath}`;
  $: wsUrl = `${window.location.origin.replace(/^http/, 'ws')}/ws/echo`;
  $: mqttUrl = info
    ? `ws://${info.advertised_addresses?.mqtt_ws ?? `${info.advertise_host}:${info.ports.mqtt_ws ?? 8083}`}`
    : 'ws://127.0.0.1:8083';

  $: eventProtocols = ['all', ...Array.from(new Set(events.map((e) => e.protocol.toLowerCase())))];
  $: filteredEvents =
    eventFilter === 'all'
      ? events
      : events.filter((e) => e.protocol.toLowerCase() === eventFilter);

  function address(protocol: string, fallbackHost: string, fallbackPort: number) {
    return info?.advertised_addresses?.[protocol] ?? `${info?.advertise_host ?? fallbackHost}:${info?.ports[protocol as keyof Ports] ?? fallbackPort}`;
  }

  function stateTone(state: string): 'ok' | 'warn' | 'err' | 'muted' {
    if (state === 'connected') return 'ok';
    if (state === 'connecting') return 'warn';
    if (state.startsWith('error')) return 'err';
    return 'muted';
  }

  function statusTone(code: number | null): 'ok' | 'warn' | 'err' | 'muted' {
    if (code === null) return 'muted';
    if (code >= 200 && code < 300) return 'ok';
    if (code >= 300 && code < 400) return 'warn';
    return 'err';
  }

  function protocolClass(protocol: string): string {
    const key = protocol.toLowerCase();
    if (key.includes('http')) return 'proto-http';
    if (key.includes('ws') || key.includes('websocket')) return 'proto-ws';
    if (key.includes('sse')) return 'proto-sse';
    if (key.includes('graphql')) return 'proto-graphql';
    if (key.includes('mqtt')) return 'proto-mqtt';
    if (key.includes('grpc')) return 'proto-grpc';
    if (key.includes('thrift')) return 'proto-thrift';
    if (key.includes('tcp') || key.includes('udp')) return 'proto-socket';
    return 'proto-default';
  }

  async function loadControlPlane() {
    try {
      const [infoResponse, eventsResponse] = await Promise.all([
        fetch('/api/v1/info'),
        fetch('/api/v1/events?limit=20')
      ]);
      if (!infoResponse.ok || !eventsResponse.ok) throw new Error('control plane request failed');
      info = (await infoResponse.json()) as Info;
      events = ((await eventsResponse.json()) as { events: BiubinEvent[] }).events;
      loadError = '';
    } catch (error) {
      loadError = error instanceof Error ? error.message : 'unable to reach biubin';
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      copyNotice = 'copied';
    } catch {
      copyNotice = 'copy unavailable';
    }
    if (copyTimer !== null) window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copyNotice = '';
      copyTimer = null;
    }, 1800);
  }

  async function callHttp() {
    busy = true;
    httpResult = '';
    httpStatus = null;
    httpDurationMs = null;
    const started = performance.now();
    try {
      const response = await fetch(httpUrl);
      httpStatus = response.status;
      httpDurationMs = Math.round(performance.now() - started);
      const text = await response.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // non-JSON response body
      }
      httpResult = `${response.status} ${response.statusText}\n${formatted}`;
    } catch (error) {
      httpDurationMs = Math.round(performance.now() - started);
      httpResult = error instanceof Error ? error.message : 'request failed';
    } finally {
      busy = false;
      await loadControlPlane();
    }
  }

  async function callGraphql() {
    graphqlBusy = true;
    graphqlResult = '';
    graphqlStatus = null;
    graphqlDurationMs = null;
    const started = performance.now();
    try {
      const variables = JSON.parse(graphqlVariables) as Record<string, unknown>;
      const response = await fetch('/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: graphqlQuery, variables })
      });
      graphqlStatus = response.status;
      graphqlDurationMs = Math.round(performance.now() - started);
      graphqlResult = `${response.status} ${response.statusText}\n${JSON.stringify(await response.json(), null, 2)}`;
    } catch (error) {
      graphqlDurationMs = Math.round(performance.now() - started);
      graphqlResult = error instanceof Error ? error.message : 'GraphQL request failed';
    } finally {
      graphqlBusy = false;
      await loadControlPlane();
    }
  }

  function connectWs() {
    if (ws) return;
    ws = new WebSocket(wsUrl);
    wsState = 'connecting';
    ws.onopen = () => (wsState = 'connected');
    ws.onmessage = (event) => {
      wsMessages = [`${new Date().toLocaleTimeString()}  ${String(event.data)}`, ...wsMessages].slice(0, 20);
    };
    ws.onerror = () => (wsState = 'error');
    ws.onclose = () => {
      wsState = 'disconnected';
      ws = null;
    };
  }

  function sendWs() {
    if (ws?.readyState === WebSocket.OPEN) ws.send(wsMessage);
  }

  function disconnectWs() {
    ws?.close(1000, 'browser closed');
    ws = null;
    wsState = 'disconnected';
  }

  function startSse() {
    if (sse) return;
    sseMessages = [];
    sse = new EventSource('/sse/ticker?interval_ms=500&count=8');
    sseState = 'connecting';
    sse.onopen = () => (sseState = 'connected');
    const recordSseMessage = (event: MessageEvent<string>) => {
      sseMessages = [`${event.lastEventId || '-'}  ${event.data}`, ...sseMessages].slice(0, 20);
    };
    sse.onmessage = recordSseMessage;
    sse.addEventListener('tick', recordSseMessage as EventListener);
    sse.onerror = () => {
      sseState = 'stopped';
      sse?.close();
      sse = null;
    };
  }

  function stopSse() {
    sse?.close();
    sse = null;
    sseState = 'stopped';
  }

  function connectMqtt() {
    if (mqttClient || !info?.mqtt_enabled) return;
    mqttMessages = [];
    mqttState = 'connecting';
    mqttClient = mqtt.connect(mqttUrl, {
      clientId: `biubin-web-${Math.random().toString(16).slice(2)}`,
      reconnectPeriod: 0,
      clean: true
    });
    mqttClient.on('connect', () => {
      mqttState = 'connected';
      mqttClient?.subscribe(mqttTopic);
    });
    mqttClient.on('message', (topic, payload) => {
      mqttMessages = [`${topic}  ${payload.toString()}`, ...mqttMessages].slice(0, 20);
    });
    mqttClient.on('error', (error) => {
      mqttState = `error: ${error.message}`;
      mqttClient?.end(true);
      mqttClient = null;
    });
    mqttClient.on('close', () => {
      mqttState = 'disconnected';
      mqttClient = null;
    });
  }

  function publishMqtt() {
    if (!mqttClient || mqttState !== 'connected') return;
    mqttClient.publish(mqttTopic, mqttPayload, { qos: mqttQos, retain: mqttRetain });
  }

  function disconnectMqtt() {
    mqttClient?.end(true);
    mqttClient = null;
    mqttState = 'disconnected';
  }

  onMount(() => {
    void loadControlPlane();
    const timer = window.setInterval(() => void loadControlPlane(), 5000);
    return () => {
      window.clearInterval(timer);
      if (copyTimer !== null) window.clearTimeout(copyTimer);
      disconnectWs();
      stopSse();
      disconnectMqtt();
    };
  });

  onDestroy(() => {
    if (copyTimer !== null) window.clearTimeout(copyTimer);
    disconnectWs();
    stopSse();
    disconnectMqtt();
  });
</script>

<svelte:head>
  <title>biubin · protocol fixture</title>
</svelte:head>

<main>
  <header class="hero">
    <div class="hero-copy">
      <p class="eyebrow">LOCAL-FIRST PROTOCOL FIXTURE</p>
      <div class="brand-lockup">
        <img src="/logo.png" alt="" class="brand-mark" />
        <h1>biubin<span>•</span></h1>
      </div>
      <p class="lede">A small, deterministic playground for clients, SDKs, gateways and proxies.</p>
    </div>
    <div class="status-card" class:ready={info?.ready}>
      <span class="status-dot"></span>
      <div>
        <strong>{info?.ready ? 'ready' : 'starting'}</strong>
        <small>{info ? `v${info.version} · ${info.advertise_host}` : 'loading control plane'}</small>
      </div>
    </div>
  </header>

  {#if loadError}
    <div class="notice error">{loadError}. Is the <code>biubin</code> process running?</div>
  {/if}

  <section class="grid overview">
    <article class="panel wide">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">CONNECTIONS</p>
          <h2>Every protocol, one process</h2>
        </div>
        <span class="pill">{info?.name ?? 'biubin'}</span>
      </div>
      <div class="connection-list">
        <div class="connection-row">
          <span class="connection-label"><span class="proto-dot proto-http"></span>HTTP / WS / SSE / GraphQL</span>
          {#if info}
            <button class="addr-chip" onclick={() => copy(address('http', '127.0.0.1', 8080))} title="Copy address">
              <code>{address('http', '127.0.0.1', 8080)}</code>
            </button>
          {:else}
            <code>—</code>
          {/if}
        </div>
        <div class="connection-row">
          <span class="connection-label"><span class="proto-dot proto-grpc"></span>gRPC h2c / TLS</span>
          {#if info}
            <button class="addr-chip" onclick={() => copy(address('grpc_h2c', '127.0.0.1', 9000))} title="Copy address">
              <code>{address('grpc_h2c', '127.0.0.1', 9000)}</code>
            </button>
          {:else}
            <code>—</code>
          {/if}
        </div>
        <div class="connection-row">
          <span class="connection-label"><span class="proto-dot proto-socket"></span>TCP / UDP</span>
          {#if info}
            <button class="addr-chip" onclick={() => copy(address('tcp', '127.0.0.1', 7000))} title="Copy TCP address">
              <code>{address('tcp', '127.0.0.1', 7000)} / {address('udp', '127.0.0.1', 7001)}</code>
            </button>
          {:else}
            <code>—</code>
          {/if}
        </div>
        <div class="connection-row">
          <span class="connection-label"><span class="proto-dot proto-thrift"></span>Thrift binary</span>
          {#if info}
            <button class="addr-chip" onclick={() => copy(address('thrift', '127.0.0.1', 9090))} title="Copy address">
              <code>{address('thrift', '127.0.0.1', 9090)}</code>
            </button>
          {:else}
            <code>—</code>
          {/if}
        </div>
        <div class="connection-row">
          <span class="connection-label"><span class="proto-dot proto-mqtt"></span>MQTT WebSocket</span>
          {#if info?.mqtt_enabled}
            <button class="addr-chip" onclick={() => copy(mqttUrl)} title="Copy MQTT WebSocket URL">
              <code>{mqttUrl}</code>
            </button>
          {:else}
            <span class="pill tone-muted">disabled by default</span>
          {/if}
        </div>
      </div>
    </article>

    <article class="panel quick-links">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">QUICK LINKS</p>
          <h2>Explore &amp; inspect</h2>
        </div>
      </div>
      <div class="link-stack">
        <a class="link-item" href="/api/v1/info" target="_blank"><span>info API ↗</span></a>
        <a class="link-item" href="/api/v1/capabilities" target="_blank"><span>capabilities ↗</span></a>
        <a class="link-item" href="/openapi" target="_blank"><span>OpenAPI docs ↗</span></a>
        <a class="link-item" href="/graphql" target="_blank"><span>GraphQL endpoint ↗</span></a>
        <button class="link-item link-button" onclick={() => copy(`curl ${window.location.origin}/anything/demo`)}>
          <span>copy curl</span>
          <span class="link-hint">CLI</span>
        </button>
      </div>
    </article>
  </section>

  <section class="playground-shell">
    <div class="playground-bar">
      <div class="playground-intro">
        <p class="eyebrow">PLAYGROUND</p>
        <span class="playground-caption">Interactive browser clients</span>
      </div>
      <div class="tab-list" role="tablist" aria-label="Protocol playground">
        <button
          role="tab"
          aria-selected={activeTab === 'http'}
          class="tab-btn"
          class:active={activeTab === 'http'}
          onclick={() => (activeTab = 'http')}
        >
          <span>HTTP</span>
          <span class="tab-tag">GET</span>
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'ws'}
          class="tab-btn"
          class:active={activeTab === 'ws'}
          onclick={() => (activeTab = 'ws')}
        >
          <span>WebSocket</span>
          <span class="tab-dot tone-{stateTone(wsState)}"></span>
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'graphql'}
          class="tab-btn"
          class:active={activeTab === 'graphql'}
          onclick={() => (activeTab = 'graphql')}
        >
          <span>GraphQL</span>
          <span class="tab-tag">POST</span>
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'sse'}
          class="tab-btn"
          class:active={activeTab === 'sse'}
          onclick={() => (activeTab = 'sse')}
        >
          <span>SSE</span>
          <span class="tab-dot tone-{stateTone(sseState)}"></span>
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'mqtt'}
          class="tab-btn"
          class:active={activeTab === 'mqtt'}
          onclick={() => (activeTab = 'mqtt')}
        >
          <span>MQTT</span>
          <span class="tab-dot tone-{info?.mqtt_enabled ? stateTone(mqttState) : 'muted'}"></span>
        </button>
      </div>
    </div>

    <div role="tabpanel">
    {#if activeTab === 'http'}
      <article class="playground-stage">
        <div class="stage-controls">
          <div class="panel-heading">
            <div><p class="eyebrow">HTTP</p><h2>Echo a request</h2></div>
            <span class="method">GET</span>
          </div>
          <label>Path <input bind:value={httpPath} onkeydown={(e) => e.key === 'Enter' && callHttp()} /></label>
          <p class="muted">Resolved URL: <code>{httpUrl}</code></p>
          <div class="button-row">
            <button onclick={callHttp} disabled={busy}>{busy ? 'calling…' : 'call endpoint'}</button>
            <button class="secondary" onclick={() => copy(`curl ${httpUrl}`)}>copy curl</button>
          </div>
        </div>
        <div class="stage-output">
          <div class="console-header">
            <div class="console-meta">
              <span class="console-title">Response</span>
              {#if httpStatus !== null}
                <span class="pill tone-{statusTone(httpStatus)}">{httpStatus}</span>
              {/if}
              {#if httpDurationMs !== null}
                <span class="console-metric">{httpDurationMs} ms</span>
              {/if}
            </div>
            {#if httpResult}
              <div class="console-actions">
                <button class="micro-btn" onclick={() => copy(httpResult)}>copy</button>
                <button class="micro-btn" onclick={() => { httpResult = ''; httpStatus = null; httpDurationMs = null; }}>clear</button>
              </div>
            {/if}
          </div>
          {#if httpResult}
            <pre>{httpResult}</pre>
          {:else}
            <div class="console-empty">Send a request to inspect status headers and echoed JSON payload.</div>
          {/if}
        </div>
      </article>
    {:else if activeTab === 'ws'}
      <article class="playground-stage">
        <div class="stage-controls">
          <div class="panel-heading">
            <div><p class="eyebrow">WEBSOCKET</p><h2>Frame echo</h2></div>
            <span class="pill tone-{stateTone(wsState)}"><span class="pill-dot"></span>{wsState}</span>
          </div>
          <label>Message <input bind:value={wsMessage} onkeydown={(e) => e.key === 'Enter' && sendWs()} /></label>
          <p class="muted">Endpoint: <code>{wsUrl}</code></p>
          <div class="button-row">
            <button onclick={connectWs} disabled={!!ws}>connect</button>
            <button onclick={sendWs} disabled={wsState !== 'connected'}>send</button>
            <button class="secondary" onclick={disconnectWs} disabled={!ws}>close</button>
          </div>
        </div>
        <div class="stage-output">
          <div class="console-header">
            <div class="console-meta">
              <span class="console-title">Frames</span>
              <span class="console-metric">{wsMessages.length} received</span>
            </div>
            {#if wsMessages.length}
              <div class="console-actions">
                <button class="micro-btn" onclick={() => copy(wsMessages.join('\n'))}>copy</button>
                <button class="micro-btn" onclick={() => (wsMessages = [])}>clear</button>
              </div>
            {/if}
          </div>
          {#if wsMessages.length}
            <pre>{wsMessages.join('\n')}</pre>
          {:else}
            <div class="console-empty">Connect to <code>/ws/echo</code> and send a frame to see round-trip replies.</div>
          {/if}
        </div>
      </article>
    {:else if activeTab === 'graphql'}
      <article class="playground-stage">
        <div class="stage-controls">
          <div class="panel-heading">
            <div><p class="eyebrow">GRAPHQL</p><h2>Run a query</h2></div>
            <span class="method">POST</span>
          </div>
          <label>Query <textarea bind:value={graphqlQuery} rows="4"></textarea></label>
          <label>Variables JSON <input bind:value={graphqlVariables} /></label>
          <div class="button-row">
            <button onclick={callGraphql} disabled={graphqlBusy}>{graphqlBusy ? 'running…' : 'run query'}</button>
            <button class="secondary" onclick={() => copy(`${window.location.origin}/graphql`)}>copy endpoint</button>
          </div>
        </div>
        <div class="stage-output">
          <div class="console-header">
            <div class="console-meta">
              <span class="console-title">Result</span>
              {#if graphqlStatus !== null}
                <span class="pill tone-{statusTone(graphqlStatus)}">{graphqlStatus}</span>
              {/if}
              {#if graphqlDurationMs !== null}
                <span class="console-metric">{graphqlDurationMs} ms</span>
              {/if}
            </div>
            {#if graphqlResult}
              <div class="console-actions">
                <button class="micro-btn" onclick={() => copy(graphqlResult)}>copy</button>
                <button class="micro-btn" onclick={() => { graphqlResult = ''; graphqlStatus = null; graphqlDurationMs = null; }}>clear</button>
              </div>
            {/if}
          </div>
          {#if graphqlResult}
            <pre>{graphqlResult}</pre>
          {:else}
            <div class="console-empty">Execute a query against <code>/graphql</code> to inspect the response payload.</div>
          {/if}
        </div>
      </article>
    {:else if activeTab === 'sse'}
      <article class="playground-stage">
        <div class="stage-controls">
          <div class="panel-heading">
            <div><p class="eyebrow">SERVER-SENT EVENTS</p><h2>Watch a ticker</h2></div>
            <span class="pill tone-{stateTone(sseState)}"><span class="pill-dot"></span>{sseState}</span>
          </div>
          <p class="muted">A finite stream makes reconnect and cancellation behavior easy to inspect.</p>
          <p class="muted">Stream: <code>/sse/ticker?interval_ms=500&amp;count=8</code></p>
          <div class="button-row">
            <button onclick={startSse} disabled={!!sse}>start</button>
            <button class="secondary" onclick={stopSse} disabled={!sse}>stop</button>
          </div>
        </div>
        <div class="stage-output">
          <div class="console-header">
            <div class="console-meta">
              <span class="console-title">Event stream</span>
              <span class="console-metric">{sseMessages.length} events</span>
            </div>
            {#if sseMessages.length}
              <div class="console-actions">
                <button class="micro-btn" onclick={() => copy(sseMessages.join('\n'))}>copy</button>
                <button class="micro-btn" onclick={() => (sseMessages = [])}>clear</button>
              </div>
            {/if}
          </div>
          {#if sseMessages.length}
            <pre>{sseMessages.join('\n')}</pre>
          {:else}
            <div class="console-empty">Start the ticker stream to watch incoming Server-Sent Events in real time.</div>
          {/if}
        </div>
      </article>
    {:else if activeTab === 'mqtt'}
      <article class="playground-stage">
        <div class="stage-controls">
          <div class="panel-heading">
            <div><p class="eyebrow">MQTT OVER WEBSOCKET</p><h2>Publish / subscribe</h2></div>
            <span class="pill tone-{info?.mqtt_enabled ? stateTone(mqttState) : 'muted'}">
              <span class="pill-dot"></span>{info?.mqtt_enabled ? mqttState : 'disabled'}
            </span>
          </div>
          <label>Topic <input bind:value={mqttTopic} /></label>
          <label>Payload <input bind:value={mqttPayload} onkeydown={(e) => e.key === 'Enter' && publishMqtt()} /></label>
          <div class="inline-fields">
            <label>QoS
              <select bind:value={mqttQos}>
                <option value={0}>0</option>
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </label>
            <label class="check"><input type="checkbox" bind:checked={mqttRetain} /> retain</label>
          </div>
          <div class="button-row">
            <button onclick={connectMqtt} disabled={!info?.mqtt_enabled || !!mqttClient}>connect</button>
            <button onclick={publishMqtt} disabled={mqttState !== 'connected'}>publish</button>
            <button class="secondary" onclick={disconnectMqtt} disabled={!mqttClient}>close</button>
          </div>
          <p class="muted">Enable MQTT with <code>BIUBIN_MQTT_ENABLED=true</code>; the browser panel uses the anonymous WS listener.</p>
        </div>
        <div class="stage-output">
          <div class="console-header">
            <div class="console-meta">
              <span class="console-title">Messages</span>
              <span class="console-metric">{mqttMessages.length} received</span>
            </div>
            {#if mqttMessages.length}
              <div class="console-actions">
                <button class="micro-btn" onclick={() => copy(mqttMessages.join('\n'))}>copy</button>
                <button class="micro-btn" onclick={() => (mqttMessages = [])}>clear</button>
              </div>
            {/if}
          </div>
          {#if mqttMessages.length}
            <pre>{mqttMessages.join('\n')}</pre>
          {:else}
            <div class="console-empty">Connect to the MQTT WebSocket broker and publish a message to verify delivery.</div>
          {/if}
        </div>
      </article>
    {/if}
    </div>
  </section>

  <section class="grid docs-events">
    <article class="panel">
      <div class="panel-heading">
        <div><p class="eyebrow">PROTOCOL NOTES</p><h2>Copyable starting points</h2></div>
      </div>
      <div class="doc-row">
        <strong>GraphQL</strong>
        <code>POST /graphql · WS /graphql/ws</code>
        <button class="text-button" onclick={() => copy(`curl -s ${window.location.origin}/graphql -H 'content-type: application/json' --data '{"query":"{ serverInfo { name version } }'}`)}>copy</button>
      </div>
      <div class="doc-row">
        <strong>Thrift</strong>
        <code>thrift://{info ? address('thrift', '127.0.0.1', 9090) : '127.0.0.1:9090'}</code>
        <button class="text-button" onclick={() => copy('thrift/biubin.thrift')}>IDL</button>
      </div>
      <div class="doc-row">
        <strong>Socket</strong>
        <code>TCP line or 4-byte big-endian length prefix</code>
        <button class="text-button" onclick={() => copy(`nc ${info ? address('tcp', '127.0.0.1', 7000) : '127.0.0.1:7000'}`)}>copy</button>
      </div>
      <div class="doc-row">
        <strong>gRPC</strong>
        <code>reflection enabled on h2c and TLS listeners</code>
        <button class="text-button" onclick={() => copy(`grpcurl ${info ? address('grpc_h2c', '127.0.0.1', 9000) : '127.0.0.1:9000'} list`)}>copy</button>
      </div>
    </article>

    <article class="panel events-panel">
      <div class="panel-heading">
        <div><p class="eyebrow">RECENT EVENTS</p><h2>Live fixture activity</h2></div>
        <div class="events-controls">
          <button class="micro-btn" onclick={loadControlPlane} title="Refresh events">refresh</button>
          <span class="pill">{events.length}/200</span>
        </div>
      </div>
      {#if eventProtocols.length > 2}
        <div class="filter-bar">
          {#each eventProtocols as proto}
            <button
              class="filter-chip"
              class:active={eventFilter === proto}
              onclick={() => (eventFilter = proto)}
            >
              {proto}
            </button>
          {/each}
        </div>
      {/if}
      {#if filteredEvents.length}
        <div class="events-list">
          {#each filteredEvents as event (event.id)}
            <div class="event">
              <span class="event-time">{new Date(event.at).toLocaleTimeString()}</span>
              <span class="event-protocol {protocolClass(event.protocol)}">{event.protocol}</span>
              <span class="event-summary">{event.summary || event.kind}</span>
            </div>
          {/each}
        </div>
      {:else}
        <p class="muted">No events yet. Try an endpoint above.</p>
      {/if}
      <a class="small-link" href="/api/v1/events" target="_blank">open raw event feed ↗</a>
    </article>
  </section>

  <footer>biubin is a development and integration-test fixture. Do not expose default credentials or certificates to production.</footer>
</main>

{#if copyNotice}
  <div class="toast" role="status" aria-live="polite">
    <span class="toast-dot" aria-hidden="true"></span>
    <span>{copyNotice}</span>
  </div>
{/if}
