"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect } from "react";
import { analyticsPath } from "@/lib/analytics";
import { ACQUISITION_SENT_KEY, ACQUISITION_STORAGE_KEY, captureFirstTouch, sanitizeAcquisition } from "../../shared/acquisition";

function readStored() {
  try {
    return sanitizeAcquisition(JSON.parse(localStorage.getItem(ACQUISITION_STORAGE_KEY) ?? "null"));
  } catch {
    return null;
  }
}

// Remembers how this browser first reached newself and reports it once after sign-in.
// The server only stores it for accounts created within the sign-up window.
export function AcquisitionTracker() {
  const { isLoaded, isSignedIn, userId } = useAuth();

  useEffect(() => {
    try {
      if (!readStored()) {
        const record = captureFirstTouch(window.location.href, document.referrer, analyticsPath(window.location.pathname));
        localStorage.setItem(ACQUISITION_STORAGE_KEY, JSON.stringify(record));
      }
    } catch {
      // Storage unavailable (private mode or blocked): skip attribution.
    }
  }, []);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;
    let stored: ReturnType<typeof readStored> = null;
    try {
      if (localStorage.getItem(ACQUISITION_SENT_KEY) === userId) return;
      stored = readStored();
    } catch {
      return;
    }
    if (!stored) return;
    const controller = new AbortController();
    fetch("/api/acquisition", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(stored), signal: controller.signal })
      .then(response => {
        // 200 (recorded or not applicable) and 400 (unusable record) are final; retry others on a later visit.
        if (response.ok || response.status === 400) localStorage.setItem(ACQUISITION_SENT_KEY, userId);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [isLoaded, isSignedIn, userId]);

  return null;
}
