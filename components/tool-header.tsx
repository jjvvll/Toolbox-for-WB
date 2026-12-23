export default function ToolHeader({
  title,
  children,
  actions,
}: {
  title: string;
  children?: React.ReactNode;
  /** The page's views and main buttons, at the end of the line. */
  actions?: React.ReactNode;
}) {
  return (
    <header className="tool-header">
      <div className="min-w-0">
        <h1>{title}</h1>
        {children && <p className="mt-2 max-w-[75ch] text-sm text-[var(--ink)]/85">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
