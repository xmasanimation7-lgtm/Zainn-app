/**
 * TaskAttachmentList — renders task attachments with signed URL support.
 */
import { useSignedUrls } from "@/lib/storage";
import { Paperclip, Image, FileText, File } from "lucide-react";

function getFileIcon(url: string) {
  const lower = url.toLowerCase();
  if (lower.match(/\.(jpg|jpeg|png|gif|webp|svg)$/)) return Image;
  if (lower.match(/\.(pdf|doc|docx|txt)$/)) return FileText;
  return File;
}

interface TaskAttachmentListProps {
  urls: string[];
}

export function TaskAttachmentList({ urls }: TaskAttachmentListProps) {
  const signedUrls = useSignedUrls(urls, "task-attachments");

  return (
    <div className="space-y-2">
      {urls.map((url, index) => {
        const Icon = getFileIcon(url);
        const fileName = url.split('/').pop() || 'attachment';
        const resolvedUrl = signedUrls[index];

        return (
          <a
            key={index}
            href={resolvedUrl || "#"}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 p-3 rounded-lg bg-muted hover:bg-muted/80 transition-colors"
            onClick={(e) => { if (!resolvedUrl) e.preventDefault(); }}
          >
            <Icon className="h-5 w-5 text-primary" />
            <span className="flex-1 text-sm truncate">{fileName}</span>
          </a>
        );
      })}
    </div>
  );
}
