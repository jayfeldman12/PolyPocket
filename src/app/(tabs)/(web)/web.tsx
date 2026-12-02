/**
 * The web: everyone as a node, one line per connected pair (docs/SPEC.md §8.3).
 *
 * Positions are saved: the automatic layout is recorded the first time someone appears, so
 * adding people never reshuffles the ones already there.
 *
 * Coordinates: nodes live in "world" space (Me starts at the origin). The canvas is a
 * zero-size view at the viewport's top-left, transformed by translate(tx, ty) · scale(s)
 * around its own origin, so a world point w appears at t + s·w. One gesture layer on the
 * viewport handles everything (hit testing is done here in world space):
 *  - drag a person to move them,
 *  - "Rearrange" forgets every position and lays the web out again,
 *  - drag empty space to pan, pinch to zoom around the fingers,
 *  - tap a person to highlight their connections, tap a line to list that pair's connections.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G } from 'react-native-svg';

import { Avatar } from '@/components/Avatar';
import { AppText, Button, Card, EmptyState, IconButton } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { clearWebPositions, getWebData, saveWebPositions } from '@/db/repo/connections';
import { PairCard, openProfile } from '@/features/web/PairCard';
import { WebViewport } from '@/features/web/WebViewport';
import { NODE_RADIUS as R, PairLine } from '@/features/web/PairLine';
import { distanceToSegment } from '@/lib/web/geometry';
import { buildWebGraph, neighbors, type Point } from '@/lib/web/graph';
import { layoutWeb } from '@/lib/web/layout';
import { radius, space, useTheme } from '@/theme';

const FIT_PAD = 70; // world units kept around the web when fitting it to the screen
const LINE_HIT = 16; // screen points either side of a line that count as tapping it
const NAME_W = 100;

type Selection = { kind: 'node'; id: string } | { kind: 'pair'; key: string } | null;

function boundsOf(points: Iterable<Point>) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  if (minX === Infinity) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

export default function WebScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const data = useDbQuery(() => getWebData());
  const graph = useMemo(() => buildWebGraph(data), [data]);
  const layout = useMemo(() => layoutWeb(graph, R), [graph]);
  const [selection, setSelection] = useState<Selection>(null);
  const [drag, setDrag] = useState<{ id: string; at: Point } | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number } | null>(null);
  const [fitRequest, setFitRequest] = useState(0);

  const pos = (id: string): Point => (drag?.id === id ? drag.at : (layout.get(id) ?? { x: 0, y: 0 }));
  const bounds = boundsOf(graph.nodes.map((n) => pos(n.id)));

  // Record automatic placements so they stay put from now on.
  useEffect(() => {
    const fresh = graph.nodes.filter((n) => !n.saved);
    if (fresh.length > 0) saveWebPositions(new Map(fresh.map((n) => [n.id, layout.get(n.id) ?? { x: 0, y: 0 }])), { notify: false });
  }, [graph, layout]);

  // View transform (screen = t + s · world): tracked by `view`, rendered from shared values.
  const s = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const [view] = useState(() => new WebViewport({ s, tx, ty }));
  const canvasStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: s.get() }],
  }));

  // Fit the whole web on screen when first shown and after rearranging.
  const boundsRef = useRef(bounds);
  useLayoutEffect(() => {
    boundsRef.current = bounds;
  });
  useEffect(() => {
    if (viewport) view.fit(viewport.w, viewport.h, boundsRef.current, FIT_PAD);
  }, [viewport, fitRequest, view]);

  const onViewportLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!viewport || viewport.w !== width || viewport.h !== height) setViewport({ w: width, h: height });
  };

  // --- Hit testing (world coordinates) -----------------------------------------------------
  const hitNode = (w: Point): string | null => {
    for (let i = graph.nodes.length - 1; i >= 0; i--) {
      const id = graph.nodes[i].id;
      const p = pos(id);
      if (Math.abs(w.x - p.x) <= R + 6 && w.y >= p.y - R - 6 && w.y <= p.y + R + 22) return id;
    }
    return null;
  };
  const hitPair = (w: Point): string | null => {
    let best: string | null = null;
    let bestD = LINE_HIT / view.scale;
    for (const p of graph.pairs) {
      const d = distanceToSegment(w, pos(p.a), pos(p.b));
      if (d < bestD) {
        best = p.key;
        bestD = d;
      }
    }
    return best;
  };

  // --- Gestures ----------------------------------------------------------------------------
  const pan = Gesture.Pan()
    .runOnJS(true)
    .onBegin((e) => {
      const id = hitNode(view.toWorld(e.x, e.y));
      if (id) view.beginDrag(id, pos(id));
      view.startPan();
    })
    .onChange((e) => {
      if (view.dragging) {
        const moved = view.dragTo(e.translationX, e.translationY);
        if (moved) setDrag(moved);
      } else view.panBy(e.changeX, e.changeY, e.numberOfPointers);
    })
    .onEnd((e) => {
      // The end event carries the final translation even if some moves were coalesced.
      if (view.dragging) view.dragTo(e.translationX, e.translationY);
    })
    .onFinalize(() => {
      const moved = view.endDrag();
      if (moved) saveWebPositions(new Map([[moved.id, moved.at]]));
      setDrag(null);
    });

  // A second finger turns any drag into a pinch (the person goes back where they were).
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart((e) => {
      if (view.beginPinch(e.focalX, e.focalY, e.scale, e.numberOfPointers)) setDrag(null);
    })
    .onUpdate((e) => view.pinchTo(e.scale, e.focalX, e.focalY, e.numberOfPointers))
    .onFinalize(() => view.endPinch());

  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e, success) => {
      if (!success) return;
      const w = view.toWorld(e.x, e.y);
      const id = hitNode(w);
      if (id) {
        setSelection((cur) => (cur?.kind === 'node' && cur.id === id ? null : { kind: 'node', id }));
        return;
      }
      const key = hitPair(w);
      if (key) setSelection((cur) => (cur?.kind === 'pair' && cur.key === key ? null : { kind: 'pair', key }));
      else setSelection(null);
    });

  const gesture = Gesture.Simultaneous(pinch, Gesture.Race(pan, tap));

  // --- Highlighting ------------------------------------------------------------------------
  const selectedNode = selection?.kind === 'node' ? graph.nodes.find((n) => n.id === selection.id) : undefined;
  const selectedPair = selection?.kind === 'pair' ? graph.pairs.find((p) => p.key === selection.key) : undefined;
  const lit: Set<string> | null = selectedNode
    ? neighbors(graph.edges, selectedNode.id)
    : selectedPair
      ? new Set([selectedPair.a, selectedPair.b])
      : null;
  const pairLit = (a: string, b: string, key: string) =>
    selectedNode ? a === selectedNode.id || b === selectedNode.id : selectedPair ? key === selectedPair.key : true;
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));

  const rearrange = () =>
    Alert.alert('Rearrange the web?', 'Everyone is laid out again automatically, including people you’ve moved.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Rearrange',
        onPress: () => {
          clearWebPositions();
          setFitRequest((n) => n + 1);
        },
      },
    ]);

  if (graph.nodes.length <= 1) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top }}>
        <EmptyState
          emoji="🕸️"
          title="Your web is empty"
          body="Add people, then connect them from their Info tab. Labels marked as relationships link them to you."
        />
      </View>
    );
  }

  // Svg covers the web's bounds (plus room for labels); world coordinates inside.
  const svgPad = R * 4;
  const svgBox = {
    left: bounds.minX - svgPad,
    top: bounds.minY - svgPad,
    width: bounds.maxX - bounds.minX + svgPad * 2,
    height: bounds.maxY - bounds.minY + svgPad * 2,
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top }}>
      <GestureDetector gesture={gesture}>
        <View style={styles.viewport} onLayout={onViewportLayout} collapsable={false}>
          <Animated.View style={[styles.canvas, canvasStyle]}>
            <Svg style={[styles.abs, svgBox]} width={svgBox.width} height={svgBox.height} pointerEvents="none">
              <G transform={`translate(${-svgBox.left} ${-svgBox.top})`}>
                {graph.pairs.map((p) => {
                  const on = pairLit(p.a, p.b, p.key);
                  return (
                    <PairLine
                      key={p.key}
                      pair={p}
                      a={pos(p.a)}
                      b={pos(p.b)}
                      dim={!on}
                      selected={selectedPair?.key === p.key}
                      colors={{
                        fallback: t.textMuted,
                        halo: t.background,
                        badgeBg: t.surface,
                        badgeFg: t.text,
                        highlight: t.border,
                      }}
                    />
                  );
                })}
              </G>
            </Svg>
            {graph.pairs.map((p) => {
              // Invisible targets so screen readers can reach lines too.
              const a = pos(p.a);
              const b = pos(p.b);
              const na = nodeById.get(p.a);
              const nb = nodeById.get(p.b);
              const labels = p.edges
                .flatMap((e) => [e.ab?.name, e.ba?.name])
                .filter(Boolean)
                .join(', ');
              return (
                <View
                  key={p.key}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={`${na?.isSelf ? 'You' : na?.name} and ${nb?.isSelf ? 'you' : nb?.name}${labels ? `: ${labels}` : ''}`}
                  accessibilityHint="Shows their connections"
                  accessibilityActions={[{ name: 'activate' }]}
                  onAccessibilityAction={() => setSelection({ kind: 'pair', key: p.key })}
                  style={[styles.abs, styles.lineTarget, { left: (a.x + b.x) / 2 - 12, top: (a.y + b.y) / 2 - 12 }]}
                />
              );
            })}
            {graph.nodes.map((n) => {
              const p = pos(n.id);
              const dim = !!lit && !lit.has(n.id);
              const isSelected = selectedNode?.id === n.id;
              return (
                  <View
                    key={n.id}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={n.isSelf ? `${n.name} (you)` : n.name}
                    accessibilityState={{ selected: isSelected }}
                    accessibilityActions={[{ name: 'activate' }]}
                    onAccessibilityAction={() => setSelection({ kind: 'node', id: n.id })}
                    style={[
                      styles.abs,
                      styles.node,
                      { left: p.x - NAME_W / 2, top: p.y - R - 3, opacity: dim ? 0.25 : 1 },
                      drag?.id === n.id && styles.dragging,
                    ]}>
                    <View
                      style={[
                        styles.ring,
                        { borderColor: isSelected ? t.text : n.isSelf ? t.accent : 'transparent' },
                      ]}>
                      <Avatar name={n.name} emoji={n.emoji} photoFile={n.avatarThumb} focus={n.avatarFocus} size={R * 2} />
                    </View>
                    <Text numberOfLines={1} style={[styles.name, { color: t.text, backgroundColor: t.background }]}>
                      {n.isSelf ? 'You' : n.name}
                    </Text>
                  </View>
              );
            })}
          </Animated.View>
        </View>
      </GestureDetector>

      <View style={[styles.toolbar, { top: insets.top + space.sm }]} pointerEvents="box-none">
        <View style={{ flex: 1 }} pointerEvents="none">
          <AppText variant="small" color="muted">
            Drag people to move them · tap a line for details
          </AppText>
        </View>
        <View style={[styles.toolButton, { backgroundColor: t.surface, borderColor: t.border }]}>
          <IconButton icon="rearrange" label="Rearrange automatically" onPress={rearrange} size={20} color={t.accent} />
        </View>
      </View>

      {(selectedNode || selectedPair) && (
        <View style={[styles.cardWrap, { bottom: insets.bottom + 90 }]} pointerEvents="box-none">
          {selectedNode ? (
            <Card style={styles.nodeCard}>
              <Avatar
                name={selectedNode.name}
                emoji={selectedNode.emoji}
                photoFile={selectedNode.avatarThumb}
                focus={selectedNode.avatarFocus}
                size={44}
              />
              <AppText variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                {selectedNode.isSelf ? `${selectedNode.name} (you)` : selectedNode.name}
              </AppText>
              <Button title="Open" kind="secondary" onPress={() => openProfile(selectedNode)} />
            </Card>
          ) : selectedPair ? (
            <PairCard
              pair={selectedPair}
              {...(pos(selectedPair.a).x <= pos(selectedPair.b).x
                ? { a: nodeById.get(selectedPair.a)!, b: nodeById.get(selectedPair.b)! }
                : { a: nodeById.get(selectedPair.b)!, b: nodeById.get(selectedPair.a)! })}
              onClose={() => setSelection(null)}
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden' },
  canvas: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, transformOrigin: [0, 0, 0] },
  abs: { position: 'absolute' },
  lineTarget: { width: 24, height: 24 },
  node: { width: NAME_W, alignItems: 'center', gap: 2 },
  dragging: { transform: [{ scale: 1.08 }] },
  ring: { borderWidth: 3, borderRadius: R + 3 },
  name: { fontSize: 12, fontWeight: '600', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden', maxWidth: NAME_W },
  toolbar: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  toolButton: { borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  cardWrap: { position: 'absolute', left: space.lg, right: space.lg },
  nodeCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
});
