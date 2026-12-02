/**
 * The connection glyph, drawn left (A) to right (B):
 *
 *   mutual:     <-------->        one line, heads both ends
 *   different:  ----------^       top half-arrow A → B (barb above)
 *               _----------       bottom half-arrow B → A (barb below)
 *
 * Tentative connections are dashed (the arrowheads stay solid so they read as arrows).
 */
import { View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme';

export const HALF_ARROW_GAP = 8;

export function HalfArrows({
  width,
  mutual,
  tentative = false,
  topColor,
  bottomColor,
  strokeWidth = 2.5,
  head = 9,
}: {
  width: number;
  mutual: boolean;
  tentative?: boolean;
  topColor: string;
  bottomColor?: string;
  strokeWidth?: number;
  head?: number;
}) {
  const pad = strokeWidth;
  const height = mutual ? head * 2 + pad * 2 : head * 2 + HALF_ARROW_GAP + pad * 2;
  const dash = tentative ? `${strokeWidth * 2.4} ${strokeWidth * 2}` : undefined;
  const line = { strokeWidth, strokeDasharray: dash, strokeLinecap: 'round' as const };
  const barb = { strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

  if (mutual) {
    const y = height / 2;
    return (
      <Svg width={width} height={height}>
        <Line x1={pad} y1={y} x2={width - pad} y2={y} stroke={topColor} {...line} />
        <Path d={`M ${pad + head} ${y - head * 0.7} L ${pad} ${y} L ${pad + head} ${y + head * 0.7}`} stroke={topColor} {...barb} />
        <Path
          d={`M ${width - pad - head} ${y - head * 0.7} L ${width - pad} ${y} L ${width - pad - head} ${y + head * 0.7}`}
          stroke={topColor}
          {...barb}
        />
      </Svg>
    );
  }
  const yTop = pad + head;
  const yBottom = yTop + HALF_ARROW_GAP;
  const bc = bottomColor ?? topColor;
  return (
    <Svg width={width} height={height}>
      {/* A → B, barb on top at the right end */}
      <Line x1={pad} y1={yTop} x2={width - pad} y2={yTop} stroke={topColor} {...line} />
      <Path d={`M ${width - pad} ${yTop} L ${width - pad - head} ${yTop - head * 0.8}`} stroke={topColor} {...barb} />
      {/* B → A, barb underneath at the left end */}
      <Line x1={width - pad} y1={yBottom} x2={pad} y2={yBottom} stroke={bc} {...line} />
      <Path d={`M ${pad} ${yBottom} L ${pad + head} ${yBottom + head * 0.8}`} stroke={bc} {...barb} />
    </Svg>
  );
}

interface GlyphLabel {
  name: string;
  color: string | null;
}

/**
 * A compact connection, for lists: top label, the arrows, bottom label. `top` is the label
 * pointing left → right (or the shared one when mutual).
 */
export function ConnectionGlyph({
  mutual,
  tentative,
  top,
  bottom,
  width = 96,
}: {
  mutual: boolean;
  tentative: boolean;
  top: GlyphLabel | null;
  bottom: GlyphLabel | null;
  width?: number;
}) {
  const t = useTheme();
  const text = (l: GlyphLabel | null) => (
    <AppText variant="small" numberOfLines={1} style={{ color: l?.color ?? t.textSecondary, fontWeight: '600' }}>
      {l?.name ?? ' '}
    </AppText>
  );
  return (
    <View style={{ width, alignItems: 'center' }}>
      {text(top)}
      <HalfArrows
        width={width}
        mutual={mutual}
        tentative={tentative}
        topColor={top?.color ?? t.textMuted}
        bottomColor={bottom?.color ?? t.textMuted}
        head={7}
        strokeWidth={2}
      />
      {!mutual && text(bottom)}
    </View>
  );
}
