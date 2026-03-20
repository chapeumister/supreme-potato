interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetector {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}

declare const BarcodeDetector: {
  prototype: BarcodeDetector;
  new (options?: { formats?: string[] }): BarcodeDetector;
};

interface Window {
  BarcodeDetector: typeof BarcodeDetector;
}
