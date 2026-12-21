<script lang="ts">
  import { onMount } from 'svelte';
  import EventsPanel from './components/EventsPanel.svelte';
  import GraphqlPanel from './components/GraphqlPanel.svelte';
  import HttpPanel from './components/HttpPanel.svelte';
  import MqttPanel from './components/MqttPanel.svelte';
  import SsePanel from './components/SsePanel.svelte';
  import WsPanel from './components/WsPanel.svelte';
  import {
    GraphqlSession,
    HttpSession,
    MqttSession,
    SseSession,
    WsSession,
  } from './lib/clients.svelte';
  import { formatAddress, stateTone, type BiubinEvent, type Info, type TabId } from './lib/types';

  let activeTab = $state<TabId>('http');
  let info = $state<Info | null>(null);
  let events = $state<BiubinEvent[]>([]);
  let eventStreamState = $state('connecting');
  let loadError = $state('');
  let copyNotice = $state('');

  let copyTimer: number | null = null;
  let eventStream: EventSource | null = null;

  const httpSession = new HttpSession();
  const graphqlSession = new GraphqlSession();
  const wsSession = new WsSession();
  const sseSession = new SseSession();
  const mqttSession = new MqttSession();

  let wsUrl = $derived(`${window.location.origin.replace(/^http/, 'ws')}/ws/echo`);
  let mqttUrl = $derived(
    info
      ? `ws://${info.advertised_addresses?.mqtt_ws ?? `${info.advertise_host}:${info.ports.mqtt_ws ?? 8083}`}`
      : 'ws://127.0.0.1:8083',
  );

  function address(protocol: string, fallbackHost: string, fallbackPort: number) {
    return formatAddress(info, protocol, fallbackHost, fallbackPort);
  }

  function mergeEvents(incoming: BiubinEvent[]) {
    if (incoming.length === 0) return;
    const byId = new Map<string, BiubinEvent>();
    for (const event of events) byId.set(event.id, event);
    for (const event of incoming) byId.set(event.id, event);
    events = Array.from(byId.values())
      .sort((a, b) => b.seq - a.seq)
      .slice(0, 200);
  }

  async function loadControlPlane() {
    try {
      const [infoResponse, eventsResponse] = await Promise.all([
        fetch('/api/v1/info'),
        fetch('/api/v1/events?limit=20'),
      ]);
      if (!infoResponse.ok || !eventsResponse.ok) throw new Error('control plane request failed');
      info = (await infoResponse.json()) as Info;
      mergeEvents(((await eventsResponse.json()) as { events: BiubinEvent[] }).events);
      loadError = '';
    } catch (error) {
      loadError = error instanceof Error ? error.message : 'unable to reach biubin';
    }
  }

  async function refreshInfo() {
    try {
      const infoResponse = await fetch('/api/v1/info');
      if (!infoResponse.ok) throw new Error('control plane request failed');
      info = (await infoResponse.json()) as Info;
      loadError = '';
    } catch (error) {
      loadError = error instanceof Error ? error.message : 'unable to reach biubin';
    }
  }

  function connectEventStream() {
    if (eventStream) return;
    eventStreamState = 'connecting';
    const source = new EventSource('/api/v1/events/stream');
    eventStream = source;
    source.onopen = () => {
      eventStreamState = 'connected';
    };
    source.addEventListener('event', (message) => {
      try {
        const parsed = JSON.parse((message as MessageEvent<string>).data) as BiubinEvent;
        mergeEvents([parsed]);
      } catch {
        // ignore malformed event frames
      }
    });
    source.onerror = () => {
      eventStreamState = source.readyState === EventSource.CLOSED ? 'disconnected' : 'connecting';
    };
  }

  function disconnectEventStream() {
    eventStream?.close();
    eventStream = null;
    eventStreamState = 'disconnected';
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

  function cleanup() {
    if (copyTimer !== null) window.clearTimeout(copyTimer);
    disconnectEventStream();
    wsSession.disconnect();
    sseSession.stop();
    mqttSession.disconnect();
  }

  onMount(() => {
    void loadControlPlane();
    connectEventStream();
    const timer = window.setInterval(() => void refreshInfo(), 10_000);
    return () => {
      window.clearInterval(timer);
      cleanup();
    };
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
          <span class="tab-dot tone-{stateTone(wsSession.state)}"></span>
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
          <span class="tab-dot tone-{stateTone(sseSession.state)}"></span>
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'mqtt'}
          class="tab-btn"
          class:active={activeTab === 'mqtt'}
          onclick={() => (activeTab = 'mqtt')}
        >
          <span>MQTT</span>
          <span class="tab-dot tone-{info?.mqtt_enabled ? stateTone(mqttSession.state) : 'muted'}"></span>
        </button>
      </div>
    </div>

    <div role="tabpanel">
      {#if activeTab === 'http'}
        <HttpPanel session={httpSession} onCopy={copy} />
      {:else if activeTab === 'ws'}
        <WsPanel session={wsSession} url={wsUrl} onCopy={copy} />
      {:else if activeTab === 'graphql'}
        <GraphqlPanel session={graphqlSession} onCopy={copy} />
      {:else if activeTab === 'sse'}
        <SsePanel session={sseSession} onCopy={copy} />
      {:else if activeTab === 'mqtt'}
        <MqttPanel session={mqttSession} url={mqttUrl} enabled={!!info?.mqtt_enabled} onCopy={copy} />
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

    <EventsPanel {events} streamState={eventStreamState} onRefresh={loadControlPlane} />
  </section>

  <footer>biubin is a development and integration-test fixture. Do not expose default credentials or certificates to production.</footer>
</main>

{#if copyNotice}
  <div class="toast" role="status" aria-live="polite">
    <span class="toast-dot" aria-hidden="true"></span>
    <span>{copyNotice}</span>
  </div>
{/if}
