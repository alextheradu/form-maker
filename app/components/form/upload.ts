import type { FileRef } from "#shared/forms/types";
import type { RunCtx } from "./context";

/** Sends one answer upload. XHR rather than fetch because only it reports upload progress. */
export function uploadAnswer(run: RunCtx, fieldId: string, file: Blob, name: string, onProgress?: (fraction: number) => void): Promise<FileRef> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/f/${run.slug}/upload${run.preview ? "?preview=1" : ""}`);
    for (const [k, v] of Object.entries(run.headers())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let body: { statusMessage?: string } & Partial<FileRef> = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // A proxy's HTML error page; the status below is enough.
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.id) resolve(body as FileRef);
      else reject(new Error(body.statusMessage || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    const fd = new FormData();
    fd.append("fieldId", fieldId);
    fd.append("file", file, name);
    xhr.send(fd);
  });
}
