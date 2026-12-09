"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FamilyGraphProvider,
  useFamilyGraphAdmin,
} from "@/components/family-tree/FamilyGraphContext";
import { PlacesProvider, usePlaces } from "@/components/family-tree/PlacesContext";
import { FamilyTreeVisualizer } from "@/components/family-tree/FamilyTreeVisualizer";
import { AdminLoginForm } from "@/components/family-tree/AdminLoginForm";
import type { PlacesDocument } from "@/components/family-tree/placeTypes";
import {
  clearStoredAdminKey,
  getStoredAdminKey,
  setStoredAdminKey,
} from "@/lib/adminClientStorage";
import {
  clearAdminSession,
  establishAdminSession,
} from "@/lib/adminSessionClient";

type AdminPageProps = {
  initialGedcom: string;
  initialGedcomVersion: string;
  initialPlaces: PlacesDocument;
  initialPlacesVersion: string;
};

type AuthState = "checking" | "login" | "authed";

export function AdminPage({
  initialGedcom,
  initialGedcomVersion,
  initialPlaces,
  initialPlacesVersion,
}: AdminPageProps) {
  const [authState, setAuthState] = useState<AuthState>("checking");

  const tryLogin = useCallback(async (key: string, remember: boolean): Promise<boolean> => {
    const ok = await establishAdminSession(key);
    if (!ok) return false;
    if (remember) {
      setStoredAdminKey(key);
    }
    setAuthState("authed");
    return true;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      const stored = getStoredAdminKey();
      if (stored) {
        const ok = await establishAdminSession(stored);
        if (cancelled) return;
        if (ok) {
          setAuthState("authed");
          return;
        }
        clearStoredAdminKey();
      }
      if (!cancelled) setAuthState("login");
    }

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = useCallback(async () => {
    await clearAdminSession();
    clearStoredAdminKey();
    setAuthState("login");
  }, []);

  if (authState === "checking") {
    return (
      <main className="flex h-dvh w-full items-center justify-center bg-[#faf6ef]">
        <p className="text-sm text-[#8b7d6b]">Vérification de la session admin...</p>
      </main>
    );
  }

  if (authState === "login") {
    return (
      <AdminLoginForm
        onSubmit={(password) => tryLogin(password, true)}
      />
    );
  }

  return (
    <FamilyGraphProvider
      initialGedcom={initialGedcom}
      initialGedcomVersion={initialGedcomVersion}
      adminMode
    >
      <PlacesProvider
        initialPlaces={initialPlaces}
        initialPlacesVersion={initialPlacesVersion}
        adminMode
      >
        <AdminTreeView onLogout={handleLogout} />
      </PlacesProvider>
    </FamilyGraphProvider>
  );
}

function AdminTreeView({ onLogout }: { onLogout: () => void }) {
  const { graphReady } = useFamilyGraphAdmin();
  const { placesReady } = usePlaces();

  if (!graphReady || !placesReady) {
    return (
      <main className="flex h-dvh w-full items-center justify-center bg-[#faf6ef]">
        <p className="text-sm text-[#8b7d6b]">Chargement de l&apos;arbre généalogique...</p>
      </main>
    );
  }

  return (
    <main className="h-dvh w-full overflow-hidden">
      <FamilyTreeVisualizer onAdminLogout={onLogout} />
    </main>
  );
}
