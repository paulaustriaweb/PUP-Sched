"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "@/integration/gateway";

/** Run a service call with loading state and toasts. Resolves to undefined on failure. */
export function useAction<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  opts: { success?: string | ((r: R) => string); onSuccess?: (r: R) => void } = {},
) {
  const m = useMutation({ mutationFn: (args: A) => fn(...args) });
  async function run(...args: A): Promise<R | undefined> {
    try {
      const r = await m.mutateAsync(args);
      const msg = typeof opts.success === "function" ? opts.success(r) : opts.success;
      if (msg) toast.success(msg);
      opts.onSuccess?.(r);
      return r;
    } catch (err) {
      const { title, details } = errorMessage(err);
      toast.error(title, { description: details.length ? details.join(" ") : undefined });
      return undefined;
    }
  }
  return { run, pending: m.isPending, error: m.error ? errorMessage(m.error) : null, reset: m.reset };
}
