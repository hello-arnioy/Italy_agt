"use strict";

const DEFAULT_BANNERS = [
  ["sample-ek", "Emirates Winter Escape (20% OFF)", demoDate("2026-12-05", "2026-12-29"), "logos/EK.png"],
  ["sample-ey", "Etihad Holiday Special (15% OFF)", demoDate("2026-12-12", "2026-12-29"), "logos/EY.png"],
  ["sample-sq", "Singapore Airlines Year-End Deal (18% OFF)", demoDate("2026-12-19", "2026-12-29"), "logos/SQ.png"],
  ["sample-lh", "Lufthansa New Year Fare (22% OFF)", demoDate("2027-01-02", "2026-12-29"), "logos/LH.png"],
  ["sample-cx", "Cathay Pacific January Getaway (17% OFF)", demoDate("2027-01-16", "2026-12-29"), "logos/CX.png"],
].map(([code, name, expiration, web]) => [code, { code, name, expiration, web, mobile: web }]);

function bannerDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("popular-banner-catalog", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("overrides", { keyPath: "code" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function bannerOverrides(change) {
  const db = await bannerDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("overrides", change ? "readwrite" : "readonly");
      const store = transaction.objectStore("overrides");
      if (change) store.put(change);
      const request = store.getAll();
      transaction.oncomplete = () => resolve(Object.fromEntries(request.result.map(({ code, record }) => [code, record])));
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
