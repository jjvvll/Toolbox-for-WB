"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { CLIENT_DATA_EVENT, useActiveClient, type ClientDataChange } from "@/lib/active-client";

// Client-only: reads the saved palette from localStorage on first render and uses canvas.
const ColorPaletteTool = dynamic(() => import("./color-palette-tool"), {
  ssr: false,
  loading: () => <p className="mt-6 text-sm text-zinc-500">Loading…</p>,
});

export default function ColorPaletteLoader() {
  // Each client has its own palette: switching client starts the tool over with theirs.
  const client = useActiveClient();
  // A newer palette for this client from the database (changed on another computer) starts
  // it over too, showing that one.
  const [fromDatabase, setFromDatabase] = useState(0);
  useEffect(() => {
    const onChange = (e: Event) => {
      const c = (e as CustomEvent<ClientDataChange>).detail;
      if (c.kind === "palette" && !c.local && c.client === client) setFromDatabase((n) => n + 1);
    };
    window.addEventListener(CLIENT_DATA_EVENT, onChange);
    return () => window.removeEventListener(CLIENT_DATA_EVENT, onChange);
  }, [client]);
  return <ColorPaletteTool key={`${client ?? ""}:${fromDatabase}`} />;
}
