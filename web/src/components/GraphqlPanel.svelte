<script lang="ts">
  import type { GraphqlSession } from '../lib/clients.svelte';
  import { statusTone } from '../lib/types';

  interface Props {
    session: GraphqlSession;
    onCopy: (value: string) => void;
  }

  let { session, onCopy }: Props = $props();
</script>

<article class="playground-stage">
  <div class="stage-controls">
    <div class="panel-heading">
      <div><p class="eyebrow">GRAPHQL</p><h2>Run a query</h2></div>
      <span class="method">POST</span>
    </div>
    <label>Query <textarea bind:value={session.query} rows="4"></textarea></label>
    <label>Variables JSON <input bind:value={session.variables} /></label>
    <div class="button-row">
      <button onclick={() => session.call()} disabled={session.busy}>{session.busy ? 'running…' : 'run query'}</button>
      <button class="secondary" onclick={() => onCopy(`${window.location.origin}/graphql`)}>copy endpoint</button>
    </div>
  </div>
  <div class="stage-output">
    <div class="console-header">
      <div class="console-meta">
        <span class="console-title">Result</span>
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
      <div class="console-empty">Execute a query against <code>/graphql</code> to inspect the response payload.</div>
    {/if}
  </div>
</article>
