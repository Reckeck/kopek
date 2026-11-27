import { describe, expect, it } from 'vitest'

import { backupWhen, formatSize, lastBackup, newestFirst, totalSize } from './backups'

const copy = (name: string, at: string, size = 100): VaultBackup => ({ name, modified_at: at, size_bytes: size })

describe('backups', () => {
  const list = [copy('a', '2026-11-16T23:00:00'), copy('b', '2026-11-17T23:00:00'), copy('c', '2026-11-12T18:40:00')]

  it('finds the newest copy and sorts newest first', () => {
    expect(lastBackup(list)?.name).toBe('b')
    expect(lastBackup([])).toBeNull()
    expect(newestFirst(list).map((item) => item.name)).toEqual(['b', 'a', 'c'])
  })

  it('adds the sizes up', () => {
    expect(totalSize(list)).toBe(300)
  })

  it('says yesterday and today in words, older days by date', () => {
    const now = new Date('2026-11-18T10:00:00')
    expect(backupWhen('2026-11-17T23:00:00', 'ru', now)).toBe('вчера, 23:00')
    expect(backupWhen('2026-11-18T08:05:00', 'ru', now)).toBe('сегодня, 08:05')
    expect(backupWhen('2026-11-12T18:40:00', 'ru', now)).toBe('12 ноября, 18:40')
  })

  it('formats a size in megabytes', () => {
    expect(formatSize(7.2 * 1024 * 1024, 'en')).toBe('7.2 MB')
  })
})
