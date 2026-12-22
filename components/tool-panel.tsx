/** The panel every tool page sits in. */
export default function ToolPanel({ children }: { children: React.ReactNode }) {
  return <div className="tool-panel glass-panel mt-4 min-h-[70vh] overflow-clip rounded-lg p-4 sm:p-8">{children}</div>;
}
