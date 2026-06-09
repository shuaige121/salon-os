/**
 * Camera + scanner orchestration for /m/clock.
 *
 * Primary path: BarcodeDetector API (Chrome/Edge; Safari 17+ when served
 * under https://). Fallback: `@zxing/library` BrowserMultiFormatReader.
 *
 * Both paths emit a single `onResult(text)` callback; caller is responsible
 * for teardown via the returned dispose function.
 *
 * KNOWN LIMITS (tech debt):
 *   - iOS Safari < 17 doesn't ship BarcodeDetector → we always go ZXing there.
 *   - BarcodeDetector doesn't expose confidence; we accept the first hit.
 *   - No torch/zoom control; iPhone SE cameras are OK for 300px POS QR.
 */

export interface ScannerHandle {
  dispose: () => void;
  usingFallback: boolean;
}

declare global {
  interface Window {
    BarcodeDetector?: {
      new (opts?: { formats?: string[] }): {
        detect(src: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
      };
      getSupportedFormats(): Promise<string[]>;
    };
  }
}

export async function startScanner(
  video: HTMLVideoElement,
  onResult: (text: string) => void,
  onError: (err: unknown) => void
): Promise<ScannerHandle> {
  let disposed = false;
  let stream: MediaStream | null = null;
  // Request rear camera first; allow any camera if rear isn't available.
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    });
  } catch (e) {
    onError(e);
    return { dispose: () => undefined, usingFallback: false };
  }
  video.srcObject = stream;
  video.setAttribute('playsinline', 'true');
  await video.play().catch(() => undefined);

  // Try native BarcodeDetector — but only if it actually supports qr_code.
  // BarcodeDetector can exist (e.g. on Android) while NOT supporting qr_code, in
  // which case detect() never returns a hit and the tick loop runs forever with
  // no result AND never falls through to the working ZXing path.
  let nativeQr = false;
  if (typeof window !== 'undefined' && window.BarcodeDetector) {
    try {
      nativeQr = (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code');
    } catch {
      nativeQr = false;
    }
  }
  if (nativeQr) {
    const detector = new window.BarcodeDetector!({ formats: ['qr_code'] });
    const tick = async () => {
      if (disposed) return;
      try {
        const detections = await detector.detect(video);
        if (detections.length > 0 && detections[0]?.rawValue) {
          onResult(detections[0].rawValue);
          return;
        }
      } catch {
        // Some browsers throw intermittently; just try again.
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return {
      usingFallback: false,
      dispose: () => {
        disposed = true;
        stream?.getTracks().forEach((tr) => tr.stop());
      }
    };
  }

  // Fallback: ZXing. Dynamic import keeps the happy path slim.
  const zxing = await import('@zxing/library');
  const reader = new zxing.BrowserMultiFormatReader();
  reader
    // Reuse the stream we already acquired. decodeFromVideoDevice(null, …) calls
    // getUserMedia AGAIN, orphaning the first stream and (on iOS Safari — the
    // exact platform this fallback exists for) failing with "device in use".
    .decodeFromStream(stream, video, (result) => {
      if (disposed) return;
      if (result) onResult(result.getText());
    })
    .catch((e) => {
      if (!disposed) onError(e);
    });

  return {
    usingFallback: true,
    dispose: () => {
      disposed = true;
      reader.reset();
      stream?.getTracks().forEach((tr) => tr.stop());
    }
  };
}
