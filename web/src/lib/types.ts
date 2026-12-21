export type Ports = {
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

export type Info = {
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

export type BiubinEvent = {
  id: string;
  seq: number;
  at: string;
  protocol: string;
  kind: string;
  summary: string;
};

export type TabId = 'http' | 'ws' | 'graphql' | 'sse' | 'mqtt';

export type Tone = 'ok' | 'warn' | 'err' | 'muted';

export function formatAddress(
  info: Info | null,
  protocol: string,
  fallbackHost: string,
  fallbackPort: number,
): string {
  return (
    info?.advertised_addresses?.[protocol] ??
    `${info?.advertise_host ?? fallbackHost}:${info?.ports[protocol as keyof Ports] ?? fallbackPort}`
  );
}

export function stateTone(state: string): Tone {
  if (state === 'connected') return 'ok';
  if (state === 'connecting') return 'warn';
  if (state.startsWith('error')) return 'err';
  return 'muted';
}

export function statusTone(code: number | null): Tone {
  if (code === null) return 'muted';
  if (code >= 200 && code < 300) return 'ok';
  if (code >= 300 && code < 400) return 'warn';
  return 'err';
}

export function protocolClass(protocol: string): string {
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
