<script lang="ts">
  import type { WsSession } from '../lib/clients.svelte';
  import { stateTone } from '../lib/types';

  interface Props {
    session: WsSession;
    url: string;
    onCopy: (value: string) => void;
  }

  let { session, url, onCopy }: Props = $props();
</script>

<article class="playground-stage">
  <div class="stage-controls">
    <div class="panel-heading">
      <div><p class="eyebrow">WEBSOCKET</p><h2>Frame echo</h2></div>
      <span class="pill tone-{stateTone(session.state)}"><span class="pill-dot"></span>{session.state}</span>
    </div>
    <label>Message <input bind:value={session.message} onkeydown={(e) => e.key === 'Enter' && session.send()} /></label>
    <p class="muted">Endpoint: <code>{url}</code></p>
    <div class="button-row">
      <button onclick={() => session.connect(url)} disabled={!!session.socket}>connect</button>
      <button onclick={() => session.send()} disabled={session.state !== 'connected'}>send</button>
      <button class="secondary" onclick={() => session.disconnect()} disabled={!session.socket}>close</button>
    </div>
  </div>
  <div class="stage-output">
    <div class="console-header">
      <div class="console-meta">
        <span class="console-title">Frames</span>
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
      <div class="console-empty">Connect to <code>/ws/echo</code> and send a frame to see round-trip replies.</div>
    {/if}
  </div>
</article>
