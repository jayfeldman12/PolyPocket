import { Directory, File, Paths } from 'expo-file-system';

/** `<documents>/photos/`, created on first use. Excluded from device backups (see client.ts). */
export function photosDirectory(): Directory {
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function photoFile(fileName: string): File {
  return new File(photosDirectory(), fileName);
}

export function photoUri(fileName: string): string {
  return photoFile(fileName).uri;
}

export function deletePhotoFiles(...fileNames: string[]) {
  for (const name of fileNames) {
    try {
      const f = photoFile(name);
      if (f.exists) f.delete();
    } catch {
      // Best effort; the startup sweep removes anything left behind.
    }
  }
}
