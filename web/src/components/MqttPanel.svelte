<script lang="ts">
  import type { MqttSession } from '../lib/clients.svelte';
  import { stateTone } from '../lib/types';

  interface Props {
    session: MqttSession;
    url: string;
    enabled: boolean;
    onCopy: (value: string) => void;
  }

  let { session, url, enabled, onCopy }: Props = $props();
</script>

<article class="playground-stage">
  <div class="stage-controls">
    <div class="panel-heading">
      <div><p class="eyebrow">MQTT OVER WEBSOCKET</p><h2>Publish / subscribe</h2></div>
      <span class="pill tone-{enabled ? stateTone(session.state) : 'muted'}">
        <span class="pill-dot"></span>{enabled ? session.state : 'disabled'}
      </span>
    </div>
    <label>Topic <input bind:value={session.topic} /></label>
    <label>Payload <input bind:value={session.payload} onkeydown={(e) => e.key === 'Enter' && session.publish()} /></label>
    <div class="inline-fields">
      <label>QoS
        <select bind:value={session.qos}>
          <option value={0}>0</option>
          <option value={1}>1</option>
          <option value={2}>2</option>
        </select>
      </label>
      <label class="check"><input type="checkbox" bind:checked={session.retain} /> retain</label>
    </div>
    <div class="button-row">
      <button onclick={() => session.connect(url, enabled)} disabled={!enabled || !!session.client}>connect</button>
      <button onclick={() => session.publish()} disabled={session.state !== 'connected'}>publish</button>
      <button class="secondary" onclick={() => session.disconnect()} disabled={!session.client}>close</button>
    </div>
    <p class="muted">Enable MQTT with <code>BIUBIN_MQTT_ENABLED=true</code>; the browser panel uses the anonymous WS listener.</p>
  </div>
  <div class="stage-output">
    <div class="console-header">
      <div class="console-meta">
        <span class="console-title">Messages</span>
        <span class="console-metric">{session.messages.length} received</span>
      </div>
      {#if session.messages.length}
        <div class="console-actions">
          <button class="micro-btn" onclick={() => onCopy(session.messages.join('\n'))}>copy</button>
          <button class="micro-btn" onclick={() => session.clear()}>clear</button>
        </div>
      {/if}
    </div>
    {#if session.messages.length}
      <pre>{session.messages.join('\n')}</pre>
    {:else}
      <div class="console-empty">Connect to the MQTT WebSocket broker and publish a message to verify delivery.</div>
    {/if}
  </div>
</article>
