export default function ToolHeader({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="tool-header">
      <h1 className="text-2xl tracking-tight">{title}</h1>
      {children && <p className="mt-1 max-w-[75ch] text-sm text-[var(--ink)]/85">{children}</p>}
    </header>
  );
}
