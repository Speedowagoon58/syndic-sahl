import React from "react";
import { AuthAvailabilityProvider } from "./AuthAvailability";
import { LocalizedClerkProvider } from "./LocalizedClerkProvider";

/**
 * Server wrapper around ClerkProvider. Must sit inside AppProvider, which knows the language.
 * Falls back cleanly to unauthenticated local demo mode if Clerk keys are absent locally.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const publishableKey =
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() || "";

  if (!publishableKey) {
    return (
      <AuthAvailabilityProvider enabled={false}>
        {children}
      </AuthAvailabilityProvider>
    );
  }

  return (
    <LocalizedClerkProvider publishableKey={publishableKey}>
      <AuthAvailabilityProvider enabled={true}>
        {children}
      </AuthAvailabilityProvider>
    </LocalizedClerkProvider>
  );
}
