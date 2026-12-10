import { useId, type ReactNode } from "react";

export function Field({ label, error, children }: {
  label: string;
  error?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5 text-sm">
      <label htmlFor={id} className="block font-medium">{label}</label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": error ? `${id}-error` : undefined })}
      {error && <p id={`${id}-error`} className="text-destructive">{error}</p>}
    </div>
  );
}

export function formMessage(error: unknown) {
  return error instanceof Error ? error.message : "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
}
