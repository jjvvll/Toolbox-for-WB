import type { Metadata } from "next";
import TrackerLoader from "./tracker-loader";

export const metadata: Metadata = {
  title: "Tracker",
};

export default function TrackerPage() {
  return <TrackerLoader />;
}
