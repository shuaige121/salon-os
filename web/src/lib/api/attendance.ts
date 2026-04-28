import { apiFetch } from './client';

export interface AttendanceQrTicketResponse {
  ok: true;
  qr_ticket: {
    id: string;
    expires_at: string;
    ttl_seconds: number;
  };
  qr_payload: string;
  web_url: string;
  deep_link: string;
}

export interface MobileClockResponse {
  ok: true;
  flagged: boolean;
  confidence: number;
  anomaly_count: number;
  attendance_log: Record<string, unknown>;
  attendance_day: Record<string, unknown> | null;
}

export interface PosTerminalResponse {
  ok: true;
  terminal: {
    id: string;
    store_id: string;
    terminal_code: string;
    trust_status: string;
    [key: string]: unknown;
  };
  terminal_secret?: string | null;
  rotated_secret?: boolean;
}

export function createAttendanceQrTicket(input: {
  store_id?: string;
  pos_id: string;
  terminal_id?: string;
  terminal_secret?: string;
  native_snapshot?: Record<string, unknown>;
  locale: string;
  ttl_seconds?: number;
}): Promise<AttendanceQrTicketResponse> {
  return apiFetch<AttendanceQrTicketResponse>('/api/attendance/qr-ticket', {
    method: 'POST',
    body: JSON.stringify(input)
  });
}

export function registerPosTerminal(input: {
  store_id?: string | null;
  terminal_code?: string;
  display_name?: string;
  native_device_fingerprint: string;
  native_snapshot: Record<string, unknown>;
  has_terminal_secret: boolean;
}): Promise<PosTerminalResponse> {
  return apiFetch<PosTerminalResponse>('/api/pos/terminals/register', {
    method: 'POST',
    body: JSON.stringify(input)
  });
}

export function heartbeatPosTerminal(input: {
  terminal_id: string;
  terminal_secret: string;
  native_snapshot: Record<string, unknown>;
}): Promise<PosTerminalResponse> {
  return apiFetch<PosTerminalResponse>('/api/pos/terminals/heartbeat', {
    method: 'POST',
    body: JSON.stringify(input)
  });
}

export function submitMobileClock(input: {
  qr: string;
  device_fingerprint: string;
  device_info: Record<string, unknown>;
  gps: { lat: number; lng: number; accuracy: number } | null;
  event_type?: 'clock_in' | 'clock_out' | 'break_start' | 'break_end';
}): Promise<MobileClockResponse> {
  return apiFetch<MobileClockResponse>('/api/mobile/clock', {
    method: 'POST',
    body: JSON.stringify(input)
  });
}
