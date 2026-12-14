/** A label with its control underneath. Wrapping the control links the two, so no htmlFor/id is needed. */
export default function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
      {label}
      {children}
    </label>
  );
}
