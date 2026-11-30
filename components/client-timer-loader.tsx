"use client";

import dynamic from "next/dynamic";

// The client timer reads localStorage, so it only renders in the browser.
const ClientTimer = dynamic(() => import("@/components/client-timer"), { ssr: false });

export default function ClientTimerLoader() {
  return <ClientTimer />;
}
