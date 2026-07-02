"use client";

import { useEffect, type RefObject } from "react";

export const GEDCOM_VERSION_POLL_INTERVAL_ADMIN_MS = 10_000;
export const GEDCOM_VERSION_POLL_INTERVAL_VISITOR_MS = 60_000;

type UseGedcomVersionPollOptions = {
  enabled: boolean;
  adminMode: boolean;
  saving: boolean;
  serverVersionRef: RefObject<string>;
  onRemoteUpdate: (remoteVersion: string) => void;
};

async function fetchRemoteVersion(): Promise<string | null> {
  try {
    const response = await fetch("/api/gedcom/version", { cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as { version?: string };
    return typeof data.version === "string" ? data.version : null;
  } catch {
    return null;
  }
}

export function useGedcomVersionPoll({
  enabled,
  adminMode,
  saving,
  serverVersionRef,
  onRemoteUpdate,
}: UseGedcomVersionPollOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const pollIntervalMs = adminMode
      ? GEDCOM_VERSION_POLL_INTERVAL_ADMIN_MS
      : GEDCOM_VERSION_POLL_INTERVAL_VISITOR_MS;

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const checkVersion = async () => {
      if (cancelled) return;
      if (document.visibilityState === "hidden") return;
      if (saving) return;

      const remoteVersion = await fetchRemoteVersion();
      if (!remoteVersion || cancelled) return;
      if (remoteVersion === serverVersionRef.current) return;

      onRemoteUpdate(remoteVersion);
    };

    const startPolling = () => {
      if (intervalId !== null) return;
      void checkVersion();
      intervalId = setInterval(() => {
        void checkVersion();
      }, pollIntervalMs);
    };

    const stopPolling = () => {
      if (intervalId === null) return;
      clearInterval(intervalId);
      intervalId = null;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopPolling();
        return;
      }
      startPolling();
    };

    if (document.visibilityState === "visible") {
      startPolling();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, adminMode, saving, serverVersionRef, onRemoteUpdate]);
}
