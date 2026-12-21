<script lang="ts">
  import type { SseSession } from '../lib/clients.svelte';
  import { stateTone } from '../lib/types';

  interface Props {
    session: SseSession;
    onCopy: (value: string) => void;
  }

  let { session, onCopy }: Props = $props();
</script>

<article class="playground-stage">
  <div class="stage-controls">
    <div class="panel-heading">
      <div><p class="eyebrow">SERVER-SENT EVENTS</p><h2>Watch a ticker</h2></div>
      <span class="pill tone-{stateTone(session.state)}"><span class="pill-dot"></span>{session.state}</span>
    </div>
    <p class="muted">A finite stream makes reconnect and cancellation behavior easy to inspect.</p>
    <p class="muted">Stream: <code>/sse/ticker?interval_ms=500&amp;count=8</code></p>
    <div class="button-row">
      <button onclick={() => session.start()} disabled={!!session.source}>start</button>
      <button class="secondary" onclick={() => session.stop()} disabled={!session.source}>stop</button>
    </div>
  </div>
  <div class="stage-output">
    <div class="console-header">
      <div class="console-meta">
        <span class="console-title">Event stream</span>
        <span class="console-metric">{session.messages.length} events</span>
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
      <div class="console-empty">Start the ticker stream to watch incoming Server-Sent Events in real time.</div>
    {/if}
  </div>
</article>
