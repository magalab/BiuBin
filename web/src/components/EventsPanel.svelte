<script lang="ts">
  import { protocolClass, stateTone, type BiubinEvent } from '../lib/types';

  interface Props {
    events: BiubinEvent[];
    streamState: string;
    onRefresh: () => void;
  }

  let { events, streamState, onRefresh }: Props = $props();

  let eventFilter = $state('all');

  let eventProtocols = $derived([
    'all',
    ...Array.from(new Set(events.map((e) => e.protocol.toLowerCase()))),
  ]);

  let filteredEvents = $derived(
    eventFilter === 'all'
      ? events
      : events.filter((e) => e.protocol.toLowerCase() === eventFilter),
  );
</script>

<article class="panel events-panel">
  <div class="panel-heading">
    <div><p class="eyebrow">RECENT EVENTS</p><h2>Live fixture activity</h2></div>
    <div class="events-controls">
      <span class="pill tone-{stateTone(streamState)}" title="Live SSE event stream status">
        <span class="pill-dot"></span>{streamState === 'connected' ? 'live' : streamState}
      </span>
      <button class="micro-btn" onclick={onRefresh} title="Refresh events">refresh</button>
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
