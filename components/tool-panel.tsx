/** Every tool page: its tiles sit straight on the page (see .tool-panel in globals.css). */
export default function ToolPanel({ children }: { children: React.ReactNode }) {
  return <div className="tool-panel mt-4 min-h-[70vh] min-[1520px]:mt-0">{children}</div>;
}
