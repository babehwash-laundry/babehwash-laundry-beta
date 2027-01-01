export const THEME_STORAGE_KEY = 'babehwash-laundry-beta:theme'

export type StoredTheme = 'light' | 'dark'

/** Reads the persisted UI theme preference safely from Web Storage. */
export function readStoredTheme(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): StoredTheme | null {
  if (!storage) return null
  try {
    const savedTheme = storage.getItem(THEME_STORAGE_KEY)
    return savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : null
  } catch {
    return null
  }
}
