"use client";
import {
  useFilesListQuery,
  useViewFileMutation,
  useDeleteFileMutation,
} from "../hooks/use-profile";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/feedback/toaster";
import { isApiError } from "@/lib/api/errors";
export function Uploads() {
  const files = useFilesListQuery(),
    view = useViewFileMutation(),
    remove = useDeleteFileMutation();
  return (
    <details className="border-border bg-surface rounded-xl border p-5">
      <summary className="cursor-pointer font-semibold">
        Uploaded files ({files.data?.length ?? 0})
      </summary>
      {files.isError && <p>Files unavailable</p>}
      {files.data?.map((f) => (
        <div
          key={f.fileId}
          className="border-border flex flex-wrap items-center gap-2 border-b py-2"
        >
          <span className="mr-auto text-sm break-all">{f.fileName}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                const file = await view.mutateAsync(f.fileId);
                if (file.url && /^https?:/.test(file.url))
                  window.open(file.url, "_blank", "noopener,noreferrer");
                else toast.error("File unavailable");
              } catch {
                toast.error("Could not open file");
              }
            }}
          >
            Open
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={remove.isPending}
            onClick={async () => {
              if (!window.confirm("Permanently delete " + f.fileName + "?")) return;
              try {
                await remove.mutateAsync(f.fileId);
                toast.success("File deleted");
              } catch (e) {
                toast.error(isApiError(e) ? e.message : "Could not delete file");
              }
            }}
          >
            Delete
          </Button>
        </div>
      ))}
    </details>
  );
}
