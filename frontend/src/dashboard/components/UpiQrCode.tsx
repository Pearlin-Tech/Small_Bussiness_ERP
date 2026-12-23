import React, { useMemo } from 'react';
import { generateQrSvgString } from '../utils/upiQr';

interface Props {
  value: string;
  size?: number;
  label?: string;
}

/**
 * Renders a real, scannable ISO/IEC 18004 QR code SVG (works with PhonePe, GPay, Paytm, BHIM).
 */
export function UpiQrCode({ value, size = 156, label = 'Scan to pay via UPI' }: Props) {
  const svg = useMemo(() => (value ? generateQrSvgString(value, size) : ''), [value, size]);
  if (!svg) return null;
  return (
    <div
      style={{
        display: 'inline-flex',
        padding: 8,
        background: '#ffffff',
        borderRadius: 12,
        border: '1px solid #e2e8f0',
        lineHeight: 0,
      }}
      aria-label={label}
      // Safe: generated strictly from our own numeric SVG path builder
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
