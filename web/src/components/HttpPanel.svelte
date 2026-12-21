<script lang="ts">
  import type { HttpSession } from '../lib/clients.svelte';
  import { statusTone } from '../lib/types';

  interface Props {
    session: HttpSession;
    onCopy: (value: string) => void;
  }

  let { session, onCopy }: Props = $props();

  let url = $derived(`${window.location.origin}${session.path}`);
</script>

<article class="playground-stage">
  <div class="stage-controls">
    <div class="panel-heading">
      <div><p class="eyebrow">HTTP</p><h2>Echo a request</h2></div>
      <span class="method">GET</span>
    </div>
    <label>Path <input bind:value={session.path} onkeydown={(e) => e.key === 'Enter' && session.call(url)} /></label>
    <p class="muted">Resolved URL: <code>{url}</code></p>
    <div class="button-row">
      <button onclick={() => session.call(url)} disabled={session.busy}>{session.busy ? 'calling…' : 'call endpoint'}</button>
      <button class="secondary" onclick={() => onCopy(`curl ${url}`)}>copy curl</button>
    </div>
  </div>
  <div class="stage-output">
    <div class="console-header">
      <div class="console-meta">
        <span class="console-title">Response</span>
        {#if session.status !== null}
          <span class="pill tone-{statusTone(session.status)}">{session.status}</span>
        {/if}
        {#if session.durationMs !== null}
          <span class="console-metric">{session.durationMs} ms</span>
        {/if}
      </div>
      {#if session.result}
        <div class="console-actions">
          <button class="micro-btn" onclick={() => onCopy(session.result)}>copy</button>
          <button class="micro-btn" onclick={() => session.clear()}>clear</button>
        </div>
      {/if}
    </div>
    {#if session.result}
      <pre>{session.result}</pre>
    {:else}
      <div class="console-empty">Send a request to inspect status headers and echoed JSON payload.</div>
    {/if}
  </div>
</article>
