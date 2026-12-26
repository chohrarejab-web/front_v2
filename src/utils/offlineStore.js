/**
 * Maw3idi — Offline-Resilient IndexedDB Cache & FIFO Write Queue
 *
 * Keeps the clinic running when Internet (Topnet/Ooredoo/TT) drops:
 * 1. Caches recent GET responses (Agenda, Bureau Docteur, Waiting Room, Caisse, EHR, /auth/me)
 *    scoped per logged-in user so switching accounts never leaks medical data.
 * 2. Queues clinical mutations (check-in, queue transitions, payments/acomptes, notes, intercom)
 *    with deterministic Idempotency-Key headers and replays them FIFO when connectivity returns.
 */

const DB_NAME = 'maw3idi_offline_v1';
const DB_VERSION = 1;
const STORE_CACHE = 'api_cache';
const STORE_QUEUE = 'sync_queue';
const MAX_CACHE_ENTRIES = 160;
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

let dbPromise = null;
let isFlushing = false;
const listeners = new Set();

let currentState = {
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  pendingCount: 0,
  syncing: false,
  lastSyncedCount: 0,
  lastSyncedAt: null,
  lastError: null
};

function notifyListeners() {
  const snapshot = { ...currentState };
  listeners.forEach((fn) => {
    try { fn(snapshot); } catch {}
  });
}

export function subscribeOfflineState(listener) {
  listeners.add(listener);
  listener({ ...currentState });
  return () => listeners.delete(listener);
}

export function getOfflineState() {
  return { ...currentState };
}

function getScopeKey() {
  try {
    const rawUser = localStorage.getItem('sahatn_user') || localStorage.getItem('user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const id = parsed?.id || parsed?.uuid || parsed?.email;
      if (id) return String(id);
    }
    const token = localStorage.getItem('sahatn_token');
    if (token) return `tok_${token.slice(-16)}`;
  } catch {}
  return 'anon';
}

function openDb() {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          const cacheStore = db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
          cacheStore.createIndex('savedAt', 'savedAt', { unique: false });
          cacheStore.createIndex('scope', 'scope', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          const queueStore = db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
          queueStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbReq(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Determine whether a GET endpoint is safe & useful to cache for offline resilience
 */
export function isCacheableGetEndpoint(endpoint = '') {
  const path = String(endpoint || '').split('?')[0];
  if (!path.startsWith('/api/')) return false;
  if (path.startsWith('/api/auth/csrf-token')) return false;
  if (path.startsWith('/api/admin/sql')) return false;
  return (
    path === '/api/auth/me' ||
    path.startsWith('/api/appointments') ||
    path.startsWith('/api/queue') ||
    path.startsWith('/api/doctors') ||
    path.startsWith('/api/secretary') ||
    path.startsWith('/api/ehr') ||
    path.startsWith('/api/documents') ||
    path.startsWith('/api/prescriptions') ||
    path.startsWith('/api/notifications') ||
    path.startsWith('/api/dependents')
  );
}

/**
 * Determine whether a clinical/cabinet mutation can be safely queued offline
 */
export function isQueueableMutation(endpoint = '', method = 'POST', options = {}) {
  if (options?.disableOfflineQueue) return false;
  if (typeof FormData !== 'undefined' && options?.body instanceof FormData) return false;

  const m = String(method || '').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)) return false;

  const path = String(endpoint || '').split('?')[0];
  // Never queue auth, password resets, admin destructive ops, or external messaging tests
  if (path.startsWith('/api/auth/')) return false;
  if (path.startsWith('/api/admin/')) return false;
  if (path.includes('/test')) return false;

  return (
    path.startsWith('/api/appointments') ||
    path.startsWith('/api/queue') ||
    path.startsWith('/api/secretary/checkout') ||
    path.startsWith('/api/secretary/intercom') ||
    path.startsWith('/api/ehr') ||
    path.startsWith('/api/documents') ||
    path.startsWith('/api/prescriptions') ||
    path.startsWith('/api/notifications')
  );
}

export function isNetworkOfflineError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!err) return false;
  if (err.name === 'AbortError') return false;
  if (typeof err.status === 'number' && err.status >= 400 && err.status < 500) return false;
  if (typeof err.status === 'number' && [502, 503, 504].includes(err.status)) return true;
  const msg = String(err.message || '').toLowerCase();
  return (
    err.name === 'TypeError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected')
  );
}

export async function saveCachedGet(endpoint, data) {
  const db = await openDb();
  if (!db) return;
  try {
    const scope = getScopeKey();
    const key = `${scope}::${endpoint}`;
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    const store = tx.objectStore(STORE_CACHE);
    await idbReq(store.put({
      key,
      scope,
      endpoint,
      data,
      savedAt: Date.now()
    }));

    // Light LRU pruning so IndexedDB stays tiny and fast
    const count = await idbReq(store.count());
    if (count > MAX_CACHE_ENTRIES) {
      const idx = store.index('savedAt');
      const allKeys = await idbReq(idx.getAllKeys());
      const toDelete = allKeys.slice(0, count - MAX_CACHE_ENTRIES);
      for (const oldKey of toDelete) {
        store.delete(oldKey);
      }
    }
  } catch (err) {
    console.warn('[OfflineStore] cache write skipped:', err?.message);
  }
}

export async function readCachedGet(endpoint) {
  const db = await openDb();
  if (!db) return null;
  try {
    const scope = getScopeKey();
    const key = `${scope}::${endpoint}`;
    const tx = db.transaction(STORE_CACHE, 'readonly');
    const record = await idbReq(tx.objectStore(STORE_CACHE).get(key));
    if (!record) return null;
    if (Date.now() - record.savedAt > CACHE_MAX_AGE_MS) {
      return null;
    }
    if (record.data && typeof record.data === 'object' && !Array.isArray(record.data)) {
      return {
        ...record.data,
        _fromOfflineCache: true,
        _cachedAt: record.savedAt
      };
    }
    return record.data;
  } catch {
    return null;
  }
}

function generateOfflineId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `off-${crypto.randomUUID()}`;
  }
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function enqueueOfflineMutation({ endpoint, method, body, headers = {}, idempotencyKey }) {
  const db = await openDb();
  const id = generateOfflineId();
  const item = {
    id,
    scope: getScopeKey(),
    endpoint,
    method: String(method || 'POST').toUpperCase(),
    body: typeof body === 'string' ? body : (body ? JSON.stringify(body) : null),
    idempotencyKey: idempotencyKey || `offline-${id}`,
    customHeaders: {
      ...(headers['Accept-Language'] ? { 'Accept-Language': headers['Accept-Language'] } : {})
    },
    createdAt: Date.now(),
    attempts: 0,
    lastError: null
  };

  if (db) {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      await idbReq(tx.objectStore(STORE_QUEUE).put(item));
    } catch (err) {
      console.warn('[OfflineStore] enqueue error:', err?.message);
    }
  }

  await refreshPendingCount();
  return item;
}

export async function getPendingMutations() {
  const db = await openDb();
  if (!db) return [];
  try {
    const tx = db.transaction(STORE_QUEUE, 'readonly');
    const items = await idbReq(tx.objectStore(STORE_QUEUE).getAll());
    return (items || []).sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

async function removeMutation(id) {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    await idbReq(tx.objectStore(STORE_QUEUE).delete(id));
  } catch {}
}

async function updateMutation(item) {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    await idbReq(tx.objectStore(STORE_QUEUE).put(item));
  } catch {}
}

export async function refreshPendingCount() {
  const items = await getPendingMutations();
  currentState = {
    ...currentState,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingCount: items.length
  };
  notifyListeners();
  return items.length;
}

/**
 * Replay queued offline mutations sequentially (FIFO) using a caller-provided executor
 */
export async function flushOfflineQueue(executeItem) {
  if (isFlushing) return { synced: 0, remaining: currentState.pendingCount };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: 0, remaining: currentState.pendingCount };
  }

  const items = await getPendingMutations();
  if (items.length === 0) {
    currentState = { ...currentState, online: true, pendingCount: 0, syncing: false };
    notifyListeners();
    return { synced: 0, remaining: 0 };
  }

  isFlushing = true;
  currentState = { ...currentState, online: true, syncing: true, lastError: null };
  notifyListeners();

  let synced = 0;
  let failedFatal = 0;

  try {
    for (const item of items) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        break;
      }
      try {
        await executeItem(item);
        await removeMutation(item.id);
        synced++;
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          // Connection dropped again mid-sync; pause and keep remaining items intact
          break;
        }
        const status = err?.status || 0;
        if (status >= 400 && status < 500 && status !== 401 && status !== 403 && status !== 429) {
          // Permanent client/validation error (e.g. slot already taken or already completed) — drop so queue doesn't stall
          await removeMutation(item.id);
          failedFatal++;
          console.warn('[OfflineStore] Dropped non-retryable queued action:', item.endpoint, status, err?.message);
        } else {
          // Transient error or expired session — keep in queue for next retry
          item.attempts = (item.attempts || 0) + 1;
          item.lastError = err?.message || 'Sync error';
          await updateMutation(item);
          if (status === 401 || status === 403) break;
        }
      }
    }
  } finally {
    isFlushing = false;
    const remaining = await refreshPendingCount();
    currentState = {
      ...currentState,
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      syncing: false,
      pendingCount: remaining,
      lastSyncedCount: synced,
      lastSyncedAt: synced > 0 ? Date.now() : currentState.lastSyncedAt,
      lastError: failedFatal > 0 ? `${failedFatal} action(s) expirée(s) ignorée(s)` : null
    };
    notifyListeners();

    if (synced > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('maw3idi:offline-synced', {
        detail: { synced, remaining }
      }));
    }
  }

  return { synced, remaining: currentState.pendingCount };
}

/**
 * Wipe cached medical data on logout (protects patient privacy on shared clinic PCs)
 */
export async function clearOfflineCache({ clearQueue = false } = {}) {
  const db = await openDb();
  if (!db) return;
  try {
    const stores = clearQueue ? [STORE_CACHE, STORE_QUEUE] : [STORE_CACHE];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore(STORE_CACHE).clear();
    if (clearQueue) {
      tx.objectStore(STORE_QUEUE).clear();
    }
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
    if (clearQueue) {
      await refreshPendingCount();
    }
  } catch {}
}

// Keep online/offline state updated globally
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    currentState = { ...currentState, online: true };
    notifyListeners();
  });
  window.addEventListener('offline', () => {
    currentState = { ...currentState, online: false, syncing: false };
    notifyListeners();
  });
  // Initialize pending count on startup
  refreshPendingCount().catch(() => {});
}
