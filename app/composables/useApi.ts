// $fetch with friendly errors. Server errors carry `statusMessage`; network errors get a generic line.
import type { NitroFetchOptions } from "nitropack";

export type ApiError = Error & { status?: number; data?: Record<string, unknown> };

export function errorMessage(e: unknown): string {
  const err = e as { data?: { statusMessage?: string; message?: string }; statusMessage?: string; message?: string };
  return err?.data?.statusMessage || err?.statusMessage || err?.data?.message || (err?.message && !/^\[?(GET|POST|PATCH|DELETE|PUT)\]?/.test(err.message) ? err.message : "") || "Something went wrong. Try again.";
}

export async function api<T = unknown>(url: string, opts: NitroFetchOptions<string> & { toast?: boolean } = {}): Promise<T> {
  try {
    return (await $fetch(url, opts as never)) as T;
  } catch (e) {
    const err = e as { status?: number; statusCode?: number; data?: { data?: Record<string, unknown> } };
    const wrapped = new Error(errorMessage(e)) as ApiError;
    wrapped.status = err.status ?? err.statusCode;
    wrapped.data = err.data?.data;
    if (opts.toast !== false && import.meta.client) useToast().error(wrapped.message);
    throw wrapped;
  }
}
