import { eq, isNotNull, or } from 'drizzle-orm';

import { type Focus, focusFrom } from '@/lib/avatarFocus';
import type { Point, WebInput } from '@/lib/web/graph';

import { getDb } from '../client';
import { notifyDataChanged } from '../live';
import { connection, type Label, label, photo, profile } from '../schema';
import { newId, nowIso } from '../util';
import { labelsByProfile, resolveLabels } from './labels';

// ---------------------------------------------------------------------------
// Me (the self profile)

/** The user's own profile id, creating it (named "Me") if needed. Call at startup, not during render. */
export function ensureSelfId(): string {
  const db = getDb();
  const existing = db.select({ id: profile.id }).from(profile).where(eq(profile.kind, 'self')).get();
  if (existing) return existing.id;
  const id = newId();
  db.insert(profile).values({ id, kind: 'self', name: 'Me' }).run();
  return id;
}

export function getSelfId(): string | null {
  return getDb().select({ id: profile.id }).from(profile).where(eq(profile.kind, 'self')).get()?.id ?? null;
}

// ---------------------------------------------------------------------------
// Connections

export interface ProfileSummary {
  id: string;
  kind: 'person' | 'member' | 'self';
  name: string;
  emoji: string | null;
  avatarThumb: string | null;
  avatarFocus: Focus | null;
}

/** A connection seen from one profile: `out` is this → other, `in` is other → this. */
export interface ConnectionView {
  id: string;
  mutual: boolean;
  tentative: boolean;
  other: ProfileSummary;
  outLabel: Label | null;
  inLabel: Label | null;
}

export function profileSummaries(): Map<string, ProfileSummary> {
  const rows = getDb()
    .select({ p: profile, thumb: photo.thumbFileName })
    .from(profile)
    .leftJoin(photo, eq(photo.id, profile.avatarPhotoId))
    .all();
  return new Map(
    rows.map(({ p, thumb }) => [
      p.id,
      {
        id: p.id,
        kind: p.kind,
        name: p.name,
        emoji: p.emoji,
        avatarThumb: thumb,
        avatarFocus: focusFrom(p.avatarFocusX, p.avatarFocusY),
      },
    ]),
  );
}

function labelMap(): Map<string, Label> {
  return new Map(
    getDb()
      .select()
      .from(label)
      .all()
      .map((l) => [l.id, l]),
  );
}

export function listConnectionsFor(profileId: string): ConnectionView[] {
  const rows = getDb()
    .select()
    .from(connection)
    .where(or(eq(connection.aProfileId, profileId), eq(connection.bProfileId, profileId)))
    .orderBy(connection.createdAt, connection.id)
    .all();
  const people = profileSummaries();
  const labels = labelMap();
  const lab = (id: string | null) => (id ? (labels.get(id) ?? null) : null);
  return rows.flatMap((c) => {
    const isA = c.aProfileId === profileId;
    const other = people.get(isA ? c.bProfileId : c.aProfileId);
    if (!other) return [];
    const ab = lab(c.aToBLabelId);
    const ba = lab(c.bToALabelId);
    return [
      {
        id: c.id,
        mutual: c.mutual,
        tentative: c.tentative,
        other,
        outLabel: c.mutual ? ab : isA ? ab : ba,
        inLabel: c.mutual ? ab : isA ? ba : ab,
      },
    ];
  });
}

export interface ConnectionDraft {
  aId: string;
  bId: string;
  mutual: boolean;
  tentative: boolean;
  /** Label name for A→B (or both ways when mutual). Blank = unlabeled. */
  aToB: string;
  bToA: string;
}

export function getConnectionDraft(id: string): (ConnectionDraft & { id: string }) | undefined {
  const c = getDb().select().from(connection).where(eq(connection.id, id)).get();
  if (!c) return undefined;
  const labels = labelMap();
  const name = (lid: string | null) => (lid ? (labels.get(lid)?.name ?? '') : '');
  return {
    id,
    aId: c.aProfileId,
    bId: c.bProfileId,
    mutual: c.mutual,
    tentative: c.tentative,
    aToB: name(c.aToBLabelId),
    bToA: name(c.bToALabelId),
  };
}

export function saveConnection(id: string | null, d: ConnectionDraft): string {
  if (d.aId === d.bId) throw new Error('Pick two different people.');
  const db = getDb();
  const connectionId = id ?? newId();
  db.transaction((tx) => {
    // Both directions at once, so two new labels get different colors.
    const ids = resolveLabels(tx, d.mutual ? [d.aToB] : [d.aToB, d.bToA]);
    const ab = ids.get(d.aToB.trim().toLowerCase());
    const ba = d.mutual ? undefined : ids.get(d.bToA.trim().toLowerCase());
    const values = {
      aProfileId: d.aId,
      bProfileId: d.bId,
      mutual: d.mutual,
      tentative: d.tentative,
      aToBLabelId: ab ?? null,
      bToALabelId: d.mutual ? null : (ba ?? null),
      updatedAt: nowIso(),
    };
    if (id) tx.update(connection).set(values).where(eq(connection.id, id)).run();
    else tx.insert(connection).values({ id: connectionId, ...values }).run();
  });
  notifyDataChanged();
  return connectionId;
}

export function deleteConnection(id: string) {
  getDb().delete(connection).where(eq(connection.id, id)).run();
  notifyDataChanged();
}

export function setLabelIsRelationship(labelId: string, value: boolean) {
  getDb().update(label).set({ isRelationship: value, updatedAt: nowIso() }).where(eq(label.id, labelId)).run();
  notifyDataChanged();
}

export function countConnectionsUsingLabel(labelId: string): number {
  return getDb()
    .select({ id: connection.id })
    .from(connection)
    .where(or(eq(connection.aToBLabelId, labelId), eq(connection.bToALabelId, labelId)))
    .all().length;
}

/** Everything the web view needs (see src/lib/web/graph.ts for how it's turned into a graph). */
export function getWebData(): WebInput {
  const db = getDb();
  const people = profileSummaries();
  const nodes = [...people.values()].filter((p) => p.kind === 'person' || p.kind === 'self');
  const placed = db
    .select({ id: profile.id, x: profile.webX, y: profile.webY })
    .from(profile)
    .where(isNotNull(profile.webX))
    .all();
  return {
    selfId: nodes.find((p) => p.kind === 'self')?.id ?? null,
    nodes,
    personLabels: labelsByProfile(),
    labels: labelMap(),
    connections: db.select().from(connection).orderBy(connection.createdAt, connection.id).all(),
    positions: new Map(placed.flatMap((r) => (r.x != null && r.y != null ? [[r.id, { x: r.x, y: r.y }]] : []))),
  };
}

/**
 * Saves where people sit in the web. `notify: false` is for recording the automatic layout
 * the first time it's shown (nothing the user did, so views needn't refresh and it doesn't
 * count as a change for the backup reminder).
 */
export function saveWebPositions(positions: Map<string, Point>, { notify = true }: { notify?: boolean } = {}) {
  const db = getDb();
  db.transaction((tx) => {
    for (const [id, p] of positions) {
      tx.update(profile)
        .set({ webX: Math.round(p.x), webY: Math.round(p.y) })
        .where(eq(profile.id, id))
        .run();
    }
  });
  if (notify) notifyDataChanged();
}

/** Forgets every placement so the web is arranged automatically again. */
export function clearWebPositions() {
  getDb().update(profile).set({ webX: null, webY: null }).where(isNotNull(profile.webX)).run();
  notifyDataChanged();
}

/** Connections between exactly these two people, oldest first, as seen from `fromId`. */
export function listConnectionsBetween(fromId: string, otherId: string): ConnectionView[] {
  return listConnectionsFor(fromId).filter((c) => c.other.id === otherId);
}
