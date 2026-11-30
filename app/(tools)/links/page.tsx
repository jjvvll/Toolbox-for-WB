import type { Metadata } from "next";
import ToolHeader from "@/components/tool-header";
import LinksLoader from "./links-loader";

export const metadata: Metadata = {
  title: "Links",
};

export default function LinksPage() {
  return (
    <>
      <ToolHeader title="Links">
        Keep your important links in one place, in groups, with a short note each. Pin the ones you use most. Saved in this browser and to your database.
      </ToolHeader>
      <LinksLoader />
    </>
  );
}
