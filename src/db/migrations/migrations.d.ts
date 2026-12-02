// Types for the Drizzle-generated migrations.js (which drizzle-kit regenerates; this file it leaves alone).
declare const migrations: {
  journal: {
    entries: { idx: number; when: number; tag: string; breakpoints: boolean }[];
  };
  migrations: Record<string, string>;
};
export default migrations;
