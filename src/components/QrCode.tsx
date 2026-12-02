/** A QR code for a string, drawn with react-native-svg (always dark on white, so cameras read it). */
import createQr from 'qrcode-generator';
import Svg, { Path, Rect } from 'react-native-svg';

/** Modules of empty border around the code, as the QR spec asks. */
const QUIET = 4;

export function QrCode({ value, size, accessibilityLabel }: { value: string; size: number; accessibilityLabel: string }) {
  const qr = createQr(0, 'L');
  qr.addData(value, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z`;
    }
  }
  const total = n + QUIET * 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`} accessible accessibilityLabel={accessibilityLabel}>
      <Rect x={0} y={0} width={total} height={total} fill="#FFFFFF" />
      <Path d={d} fill="#000000" />
    </Svg>
  );
}
