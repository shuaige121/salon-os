import { heartbeatPosTerminal, registerPosTerminal } from './api/attendance';

export interface SalonPosBridge {
  getNativeSnapshot: () => Promise<Record<string, unknown>>;
  getTerminalSecret: () => Promise<string>;
  hasTerminalSecret: () => Promise<boolean>;
  saveTerminalSecret: (secret: string) => Promise<boolean>;
  setAutostart: (enabled: boolean) => Promise<boolean>;
}

declare global {
  interface Window {
    salonPOS?: SalonPosBridge;
  }
}

export async function resolveNativePosTerminal(storeId?: string | null): Promise<{
  terminalId: string;
  terminalSecret: string;
  snapshot: Record<string, unknown>;
} | null> {
  const bridge = typeof window !== 'undefined' ? window.salonPOS : undefined;
  if (!bridge) return null;

  const snapshot = await bridge.getNativeSnapshot();
  const nativeFingerprint = String(snapshot.deviceFingerprint ?? '');
  if (!nativeFingerprint) return null;

  const hasSecret = await bridge.hasTerminalSecret();
  const terminal = await registerPosTerminal({
    ...(storeId ? { store_id: storeId } : {}),
    terminal_code: String(snapshot.hostname ?? 'pos-terminal'),
    display_name: `POS ${String(snapshot.hostname ?? 'terminal')}`,
    native_device_fingerprint: nativeFingerprint,
    native_snapshot: snapshot,
    has_terminal_secret: hasSecret
  });

  if (terminal.terminal_secret) {
    await bridge.saveTerminalSecret(terminal.terminal_secret);
  }

  const terminalSecret = await bridge.getTerminalSecret();
  if (!terminalSecret) return null;

  await heartbeatPosTerminal({
    terminal_id: terminal.terminal.id,
    terminal_secret: terminalSecret,
    native_snapshot: snapshot
  });

  return {
    terminalId: terminal.terminal.id,
    terminalSecret,
    snapshot
  };
}
