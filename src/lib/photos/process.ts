/**
 * Photo import pipeline (docs/SPEC.md §3.4): resize, re-encode to JPEG (which drops EXIF,
 * including GPS), make a thumbnail, and store both under the private photos directory.
 */
import { randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { photoFile } from './storage';

export const MAX_EDGE = 2000;
export const THUMB_EDGE = 256;
const QUALITY = 0.8;

export interface StoredPhoto {
  fileName: string;
  thumbFileName: string;
  width: number;
  height: number;
}

/** Target size that fits within `maxEdge` while keeping aspect ratio. Never upscales. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge || longest === 0) return { width, height };
  const scale = maxEdge / longest;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

async function renderJpeg(uri: string, width: number, height: number, maxEdge: number) {
  const ctx = ImageManipulator.manipulate(uri);
  const target = fitWithin(width, height, maxEdge);
  if (target.width !== width || target.height !== height) {
    // Resize by the long edge only; the other side follows the aspect ratio.
    ctx.resize(width >= height ? { width: target.width } : { height: target.height });
  }
  const image = await ctx.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY });
  return result;
}

/**
 * Processes a picked image (from the library or camera) into app storage.
 * `width`/`height` are the source dimensions reported by the picker.
 */
export async function storePickedImage(uri: string, width: number, height: number): Promise<StoredPhoto> {
  const full = await renderJpeg(uri, width, height, MAX_EDGE);
  const thumb = await renderJpeg(full.uri, full.width, full.height, THUMB_EDGE);

  const id = randomUUID();
  const fileName = `${id}.jpg`;
  const thumbFileName = `${id}_thumb.jpg`;
  new File(full.uri).moveSync(photoFile(fileName));
  new File(thumb.uri).moveSync(photoFile(thumbFileName));

  return { fileName, thumbFileName, width: full.width, height: full.height };
}
