import type { Metadata } from "next";
import ToolHeader from "@/components/tool-header";
import CaptureTool from "./capture-tool";

export const metadata: Metadata = {
  title: "Capture",
};

export default function CapturePage() {
  return (
    <>
      <ToolHeader title="Capture">
        Paste any page of a Luxury Presence site. Every page in its menu is read, and each element (gallery menu,
        hero, footer…) is split into its own HTML and only the CSS that styles it, ready for adding enhancements.
        The pages are read in your browser; save the ones you want to the database.
      </ToolHeader>
      <CaptureTool />
    </>
  );
}
