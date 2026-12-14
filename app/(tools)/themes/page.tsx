import type { Metadata } from "next";
import ToolHeader from "@/components/tool-header";
import ThemesTool from "./themes-tool";

export const metadata: Metadata = {
  title: "Theme Sets",
};

export default function ThemesPage() {
  return (
    <>
      <ToolHeader title="Theme sets">
        Gallery style menus compared with the original, each with a heading and profile in the same
        style. Pick a design, then copy its CSS.
      </ToolHeader>
      <ThemesTool />
    </>
  );
}
