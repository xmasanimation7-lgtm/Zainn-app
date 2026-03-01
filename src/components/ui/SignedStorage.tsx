/**
 * Components for rendering storage objects from private buckets.
 * Automatically resolves signed URLs for private bucket content.
 */
import { useSignedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";

interface SignedImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string | null | undefined;
  bucket?: string;
}

/** Image that auto-resolves signed URLs for private bucket content. */
export function SignedImage({ src, bucket, alt, className, ...props }: SignedImageProps) {
  const resolvedUrl = useSignedUrl(src, bucket);
  if (!resolvedUrl) return null;
  return <img src={resolvedUrl} alt={alt || ""} className={className} {...props} />;
}

interface SignedLinkProps {
  href: string | null | undefined;
  bucket?: string;
  children: React.ReactNode;
  className?: string;
  target?: string;
  rel?: string;
}

/** Anchor link that auto-resolves signed URLs for private bucket content. */
export function SignedLink({ href, bucket, children, className, target = "_blank", rel = "noopener noreferrer" }: SignedLinkProps) {
  const resolvedUrl = useSignedUrl(href, bucket);
  if (!resolvedUrl) return null;
  return (
    <a href={resolvedUrl} target={target} rel={rel} className={className}>
      {children}
    </a>
  );
}

interface SignedAudioProps {
  src: string | null | undefined;
  bucket?: string;
  className?: string;
}

/** Audio player that auto-resolves signed URLs for private bucket content. */
export function SignedAudio({ src, bucket, className }: SignedAudioProps) {
  const resolvedUrl = useSignedUrl(src, bucket);
  if (!resolvedUrl) return null;
  return (
    <audio controls className={className} preload="metadata">
      <source src={resolvedUrl} type="audio/webm" />
    </audio>
  );
}
