import { parseProfile } from './medals.js';

export const PROFILE_TTL = 15 * 60 * 1000;
export const CATALOGUE_TTL = 24 * 60 * 60 * 1000;
const memory = new Map();

// Storage survives reloads; Web Locks share the cache between open sources.
async function cachedRequest(key, ttl, url, select, signal) {
  const storageKey = `osekai-hunt:v3:${key}`;
  const load = async () => {
    signal.throwIfAborted();
    let entry = memory.get(storageKey);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && (!entry || saved.savedAt > entry.savedAt)) entry = saved;
    } catch {
      // Private browsing may disable persistent storage.
    }
    const now = Date.now();
    if (entry?.value && now >= entry.savedAt && now - entry.savedAt < ttl) {
      return entry;
    }
    if (entry?.retryAfter > now) {
      throw new Error('Osekai is unavailable. The next retry is in up to 15 minutes.');
    }
    try {
      const response = await fetch(url, { credentials: 'omit', signal });
      if (!response.ok) throw new Error(`Osekai returned HTTP ${response.status}.`);
      const value = select(await response.json());
      entry = { value, savedAt: Date.now() };
    } catch (error) {
      if (signal.aborted) throw error;
      entry = { ...entry, retryAfter: Date.now() + PROFILE_TTL };
      save(storageKey, entry);
      throw error;
    }
    save(storageKey, entry);
    return entry;
  };
  return navigator.locks ? navigator.locks.request(storageKey, { signal }, load) : load();
}

function save(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The in-memory cache still limits requests for this page's lifetime.
  }
}

export async function getProfile(userId, signal) {
  const catalogue = await cachedRequest(
    'catalogue',
    CATALOGUE_TTL,
    'https://inex.osekai.net/api/medals/get_all',
    (response) => {
      const medals = response?.content;
      // Reuse the same catalogue validation as the profile model.
      parseProfile(
        {
          success: response?.success,
          content: {
            User: { id: 1, user_achievements: [] },
            Medals: medals
          }
        },
        1
      );
      return medals;
    },
    signal
  );
  const user = await cachedRequest(
    `user:${userId}`,
    PROFILE_TTL,
    `https://inex.osekai.net/api/profiles/${userId}/osu`,
    (response) => {
      const user = response?.content?.User;
      parseProfile(
        {
          success: response?.success,
          content: {
            User: user,
            Medals: catalogue.value
          }
        },
        userId
      );
      // The profile endpoint also embeds Medals; keep only the user fields.
      return { id: user.id, username: user.username, user_achievements: user.user_achievements };
    },
    signal
  );
  return {
    profile: parseProfile(
      {
        success: true,
        content: {
          User: user.value,
          Medals: catalogue.value
        }
      },
      userId
    ),
    savedAt: user.savedAt
  };
}
