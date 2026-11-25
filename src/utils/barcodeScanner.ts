import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  GlobalHistogramBinarizer,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library';
import jsQR from 'jsqr';

const zxingHints = new Map<DecodeHintType, unknown>();
zxingHints.set(DecodeHintType.POSSIBLE_FORMATS, [
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.QR_CODE,
  BarcodeFormat.CODE_128,
  BarcodeFormat.EAN_13,
]);
zxingHints.set(DecodeHintType.TRY_HARDER, true);

const reader = new MultiFormatReader();
reader.setHints(zxingHints);

function rgbaToGrayscale(data: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const len = width * height;
  const gray = new Uint8ClampedArray(len);
  for (let i = 0, j = 0; i < len; i++, j += 4) {
    // Pondération rapide de luminance (R + 2G + B) / 4
    gray[i] = (data[j] + (data[j + 1] << 1) + data[j + 2]) >> 2;
  }
  return gray;
}

function tryDecodeGrayscale(gray: Uint8ClampedArray, width: number, height: number): string | null {
  const source = new RGBLuminanceSource(gray, width, height);

  try {
    const res = reader.decode(new BinaryBitmap(new HybridBinarizer(source)));
    const text = res.getText()?.trim();
    if (text) return text;
  } catch {
    // Essai avec GlobalHistogramBinarizer (meilleur sur papier ombragé)
  }

  try {
    const res = reader.decode(new BinaryBitmap(new GlobalHistogramBinarizer(source)));
    const text = res.getText()?.trim();
    if (text) return text;
  } catch {
    // Non trouvé
  } finally {
    reader.reset();
  }

  return null;
}

/**
 * Décode un Data Matrix Sonelgaz, un QR Code ou un Code128 depuis un Canvas.
 * Teste l'image complète puis un recadrage central (où est visé le Data Matrix)
 * pour garantir une lecture fiable même sur des factures chargées de texte.
 */
export function decodeBarcodeFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  workCanvas?: HTMLCanvasElement
): string | null {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (!w || !h) return null;

  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  // 1. Pleine image (redimensionnée max 960px pour performance & DataMatrix)
  const fullImg = ctx.getImageData(0, 0, w, h);
  const fullGray = rgbaToGrayscale(fullImg.data, w, h);
  const zxingFull = tryDecodeGrayscale(fullGray, w, h);
  if (zxingFull) return zxingFull;

  // 2. Fallback jsQR rapide sur pleine image
  const qrFull = jsQR(fullImg.data, w, h, { inversionAttempts: 'dontInvert' });
  if (qrFull?.data) return qrFull.data.trim();

  // 3. Recadrage central (60% du côté court) — crucial pour les petits Data Matrix Sonelgaz
  const cropSize = Math.round(Math.min(w, h) * 0.6);
  if (cropSize >= 120) {
    const sx = Math.round((w - cropSize) / 2);
    const sy = Math.round((h - cropSize) / 2);
    const cropCanvas = workCanvas ?? document.createElement('canvas');
    cropCanvas.width = cropSize;
    cropCanvas.height = cropSize;
    const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
    if (cropCtx) {
      cropCtx.drawImage(sourceCanvas, sx, sy, cropSize, cropSize, 0, 0, cropSize, cropSize);
      const cropImg = cropCtx.getImageData(0, 0, cropSize, cropSize);
      const cropGray = rgbaToGrayscale(cropImg.data, cropSize, cropSize);
      const zxingCrop = tryDecodeGrayscale(cropGray, cropSize, cropSize);
      if (zxingCrop) return zxingCrop;

      const qrCrop = jsQR(cropImg.data, cropSize, cropSize, { inversionAttempts: 'attemptBoth' });
      if (qrCrop?.data) return qrCrop.data.trim();
    }
  }

  return null;
}

export interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

export async function createNativeBarcodeDetector(): Promise<NativeBarcodeDetector | null> {
  const Ctor = (
    window as unknown as {
      BarcodeDetector?: {
        new (opts?: { formats: string[] }): NativeBarcodeDetector;
        getSupportedFormats?: () => Promise<string[]>;
      };
    }
  ).BarcodeDetector;

  if (!Ctor) return null;

  const desired = ['data_matrix', 'qr_code', 'code_128', 'code_39', 'ean_13'];
  try {
    if (typeof Ctor.getSupportedFormats === 'function') {
      const supported = await Ctor.getSupportedFormats();
      const usable = desired.filter((fmt) => supported.includes(fmt));
      if (usable.length > 0) {
        return new Ctor({ formats: usable });
      }
      return null;
    }
    return new Ctor({ formats: ['data_matrix', 'qr_code'] });
  } catch {
    return null;
  }
}
