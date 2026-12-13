/** A form-level error (not tied to one field). Renders nothing when there is no message. */
export function FormAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger">
      {message}
    </div>
  );
}
