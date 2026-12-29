import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CheckCircle2,
  RefreshCw,
  ScanBarcode,
  SwitchCamera,
  X,
} from 'lucide-react';

interface CameraOption {
  id: string;
  label: string;
}

interface BarcodeScannerModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  batchCount?: number;
  scannedCount?: number;
  existingCodes?: string[];
  allowContinuousToggle?: boolean;
  continuousMode?: boolean;
  onContinuousModeChange?: (val: boolean) => void;
  onScan: (code: string) => boolean | void;
  onClose: () => void;
}

export function BarcodeScannerModal({
  isOpen,
  title = 'Scan Product ID / Barcode / QR',
  subtitle = 'Point your phone or webcam at the product ID label, barcode, or QR code.',
  batchCount,
  scannedCount = 0,
  existingCodes = [],
  allowContinuousToggle = false,
  continuousMode = false,
  onContinuousModeChange,
  onScan,
  onClose,
}: BarcodeScannerModalProps) {
  const rawId = useId();
  const readerId = `barcode-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('Starting camera...');
  const [lastScanned, setLastScanned] = useState<string>('');
  const [manualInput, setManualInput] = useState<string>('');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastDecodeRef = useRef<{ code: string; ts: number }>({ code: '', ts: 0 });
  const mountedRef = useRef(true);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const stopScanner = async () => {
      const current = scannerRef.current;
      scannerRef.current = null;
      if (!current) return;
      try {
        if (current.isScanning) {
          await current.stop();
        }
      } catch {
        // ignore stop errors when camera never initialized
      }
      try {
        current.clear();
      } catch {
        // ignore clear errors
      }
    };

    const startScanner = async () => {
      setCameraError('');
      setStatusMessage('Requesting camera permission...');
      await stopScanner();

      try {
        let cameraList: CameraOption[] = [];
        try {
          const devices = await Html5Qrcode.getCameras();
          cameraList = devices.map((d, idx) => ({
            id: d.id,
            label: d.label || `Camera ${idx + 1}`,
          }));
        } catch {
          // fallback to facingMode constraint
        }

        if (cancelled || !mountedRef.current) return;
        setCameras(cameraList);

        let chosenId = selectedCameraId;
        if (!chosenId && cameraList.length > 0) {
          const backCam = cameraList.find((c) =>
            /back|rear|environment/i.test(c.label)
          );
          chosenId = (backCam ?? cameraList[cameraList.length - 1]).id;
          setSelectedCameraId(chosenId);
        }

        const readerEl = document.getElementById(readerId);
        if (!readerEl) return;

        const scanner = new Html5Qrcode(readerId, false);
        scannerRef.current = scanner;

        const source: string | MediaTrackConstraints = chosenId
          ? chosenId
          : { facingMode: 'environment' };

        await scanner.start(
          source,
          {
            fps: 10,
            qrbox: { width: 250, height: 140 },
            aspectRatio: 1.5,
          },
          (decodedText) => {
            const clean = decodedText.trim();
            if (!clean) return;
            const now = Date.now();
            if (
              lastDecodeRef.current.code.toLowerCase() === clean.toLowerCase() &&
              now - lastDecodeRef.current.ts < 1800
            ) {
              return;
            }
            lastDecodeRef.current = { code: clean, ts: now };
            setLastScanned(clean);
            const result = onScanRef.current(clean);
            if (result === false) {
              onClose();
            }
          },
          () => {
            // frame-level decode misses are normal
          }
        );

        if (!cancelled && mountedRef.current) {
          setStatusMessage('Camera active — align barcode or QR inside the frame');
        }
      } catch (err) {
        if (cancelled || !mountedRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to access camera. Check browser permissions or enter manually below.';
        setCameraError(
          msg.includes('NotAllowedError') || msg.toLowerCase().includes('permission')
            ? 'Camera permission denied. Allow camera access in browser settings or type the Product ID / code below.'
            : 'Camera unavailable on this device or blocked in preview. You can still type or paste the Product ID / scanned code below.'
        );
        setStatusMessage('');
      }
    };

    const timer = window.setTimeout(() => {
      void startScanner();
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void stopScanner();
    };
  }, [isOpen, selectedCameraId, readerId]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualInput.trim();
    if (!clean) return;
    setLastScanned(clean);
    const keepGoing = onScan(clean);
    setManualInput('');
    if (keepGoing === false) {
      onClose();
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const idx = cameras.findIndex((c) => c.id === selectedCameraId);
    const next = cameras[(idx + 1) % cameras.length];
    setSelectedCameraId(next.id);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {title}
              </h3>
              <p className="text-xs text-slate-500">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Close scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Batch progress bar if scanning multiple units */}
        {typeof batchCount === 'number' && batchCount > 0 && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Scanned Progress: {scannedCount} / {batchCount} units
            </span>
            <span className="font-bold text-emerald-600">
              {Math.max(0, batchCount - scannedCount)} remaining
            </span>
          </div>
        )}

        {/* Camera Viewport */}
        <div className="p-4 space-y-3">
          <div className="relative rounded-lg overflow-hidden bg-slate-950 border border-slate-800 min-h-[220px] flex items-center justify-center">
            <div id={readerId} className="w-full" />
            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-slate-950/95 text-slate-200">
                <Camera className="w-8 h-8 text-amber-400 mb-2" />
                <p className="text-xs font-medium leading-relaxed max-w-xs">
                  {cameraError}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedCameraId((id) => id)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Camera
                </button>
              </div>
            )}
          </div>

          {/* Camera controls & status */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 truncate">
              {statusMessage || (cameraError ? 'Manual input ready' : '')}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {allowContinuousToggle && onContinuousModeChange && (
                <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={continuousMode}
                    onChange={(e) => onContinuousModeChange(e.target.checked)}
                    className="rounded border-slate-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                  />
                  <span>Multi-scan</span>
                </label>
              )}
              {cameras.length > 1 && (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-slate-700 font-semibold hover:bg-slate-100 shrink-0 cursor-pointer"
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
                  Switch Camera
                </button>
              )}
            </div>
          </div>

          {lastScanned && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Last code: <strong className="font-mono">{lastScanned}</strong>
              </span>
            </div>
          )}

          {/* USB Barcode Scanner / Manual Entry Fallback */}
          <form onSubmit={handleManualSubmit} className="pt-1 flex gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Or scan via USB scanner / type Product ID..."
              className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 bg-white text-slate-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <button
              type="submit"
              disabled={!manualInput.trim()}
              className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Use Code
            </button>
          </form>

          {existingCodes.length > 0 && (
            <p className="text-[11px] text-slate-500">
              Entered so far: {existingCodes.filter(Boolean).slice(-4).join(', ')}
            </p>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
