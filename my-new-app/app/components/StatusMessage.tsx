/** A progress note, e.g. while something is loading. Screen readers announce it politely. */
export default function StatusMessage({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="text-sm text-zinc-600">
      {children}
    </p>
  );
}
