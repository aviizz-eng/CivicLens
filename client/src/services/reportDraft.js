// One local draft per account. Check the revision inside the same transaction
// so another tab cannot erase a newer draft while submitting an older one.
export async function reportDraft(account, expected, fields) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('civiclens-report-drafts', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const reading = expected === undefined;
      const tx = db.transaction('drafts', reading ? 'readonly' : 'readwrite');
      const store = tx.objectStore('drafts');
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error('Draft changed'));
      const get = store.get(account);
      get.onsuccess = () => {
        result = get.result ?? null;
        if (reading) return;
        if ((result?.revision ?? null) !== expected) return tx.abort();
        if (!fields) {
          store.delete(account);
          result = null;
        } else {
          result = { revision: crypto.randomUUID(), saved: Date.now(), fields };
          store.put(result, account);
        }
      };
    });
  } finally {
    db.close();
  }
}
