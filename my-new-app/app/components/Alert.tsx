/** An error or warning the user should notice, with an optional action such as "Try again". */
export default function Alert({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg bg-raspberry-50 px-4 py-3">
      <p className="text-sm text-raspberry-700">{children}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="text-sm font-semibold text-raspberry-600 hover:text-raspberry-700"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
