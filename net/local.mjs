// Development only. Each process owns its own ephemeral rooms.
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'

export function openDB() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('./0000_rooms.sql', import.meta.url), 'utf8'))
  const statements = new Map()
  return {
    prepare(sql) {
      let stmt = statements.get(sql)
      if (!stmt) {
        stmt = db.prepare(sql)
        statements.set(sql, stmt)
      }
      return {
        bind(...values) {
          return {
            async all() {
              return { results: stmt.all(...values) }
            },
            async run() {
              return { meta: stmt.run(...values) }
            },
          }
        },
      }
    },
    close() {
      statements.clear()
      db.close()
    },
  }
}
