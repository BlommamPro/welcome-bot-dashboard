import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './paths.ts';
import { defaults } from './defaults.ts';

export * from './paths.ts';
export * from './card.ts';

export type Settings = typeof defaults;
export const allowed = new Set(process.env.GUILD_IDS?.split(',').map(id => id.trim()).filter(Boolean));

export function openConfigs(filename: string) {
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS settings (guildId TEXT PRIMARY KEY, body TEXT NOT NULL)');
  const read = db.prepare('SELECT body FROM settings WHERE guildId = ?');
  const write = db.prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT(guildId) DO UPDATE SET body=excluded.body');
  // La tabla original queda intacta. Solo se importan servidores aún sin migrar.
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='GuildConfig'").get()) {
    for (const row of db.prepare('SELECT * FROM GuildConfig WHERE guildId NOT IN (SELECT guildId FROM settings)').all()) {
      const values = Object.entries(defaults).map(([key, fallback]) => {
        const value = row[key] === undefined ? fallback : row[key];
        return [key, typeof fallback === 'boolean' ? Boolean(value) : value];
      });
      write.run(row.guildId, JSON.stringify(Object.fromEntries(values)));
    }
  }
  function get(guildId: string): Settings | undefined {
    const row = read.get(guildId);
    return row && { ...defaults, ...JSON.parse(String(row.body)) };
  }
  function save(guildId: string, changes: Partial<Settings>) {
    const settings = { ...(get(guildId) ?? defaults), ...changes };
    write.run(guildId, JSON.stringify(settings));
    return settings;
  }
  return { get, save, close: () => db.close() };
}

mkdirSync(DATA_DIR, { recursive: true });
export const configs = openConfigs(path.join(DATA_DIR, 'app.db'));
