"use client";

import dynamic from "next/dynamic";

// The client timer and the open client's name: both read localStorage (and the client's name
// comes from the notes database), so they only render in the browser.
const ActiveClient = dynamic(() => import("@/components/active-client"), { ssr: false });

export default function ClientTimerLoader() {
  return <ActiveClient />;
}
