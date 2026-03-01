import { useMemo } from "react";
import DOMPurify from "dompurify";

/**
 * Sanitize TipTap-produced HTML to prevent XSS attacks.
 * Only allows safe formatting tags; strips all event handlers and style attributes.
 */
function sanitizeHtml(dirty: string): string {
  return String(
    DOMPurify.sanitize(dirty, {
      ALLOWED_TAGS: ["p","br","strong","em","u","s","h1","h2","h3","h4","h5","h6","ul","ol","li","a","blockquote","code","pre","mark","span","div"],
      ALLOWED_ATTR: ["href","target","rel","class"],
      ALLOW_DATA_ATTR: false,
      FORBID_ATTR: ["onerror","onload","onclick","onmouseover","onfocus","oninput","style"],
    })
  );
}

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export function MarkdownRenderer({ content, className = "" }: MarkdownRendererProps) {
  const html = useMemo(() => {
    // If content looks like HTML (from TipTap), sanitize before rendering
    if (content.startsWith("<") || content.includes("</")) {
      return sanitizeHtml(content);
    }

    // Legacy markdown parsing for old content
    let parsed = content;
    parsed = parsed
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    
    parsed = parsed.replace(/^### (.+)$/gm, '<h3 class="text-lg font-semibold mt-4 mb-2">$1</h3>');
    parsed = parsed.replace(/^## (.+)$/gm, '<h2 class="text-xl font-semibold mt-4 mb-2">$1</h2>');
    parsed = parsed.replace(/^# (.+)$/gm, '<h1 class="text-2xl font-bold mt-4 mb-2">$1</h1>');
    parsed = parsed.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>');
    parsed = parsed.replace(/\*(.+?)\*/g, '<em class="italic">$1</em>');
    parsed = parsed.replace(/^• (.+)$/gm, '<li class="ml-4 list-disc">$1</li>');
    parsed = parsed.replace(/^- (.+)$/gm, '<li class="ml-4 list-disc">$1</li>');
    parsed = parsed.replace(/^\d+\. (.+)$/gm, '<li class="ml-4 list-decimal">$1</li>');
    parsed = parsed.replace(
      /(<li class="ml-4 list-disc">.+<\/li>\n?)+/g, 
      '<ul class="my-2 space-y-1">$&</ul>'
    );
    parsed = parsed.replace(
      /(<li class="ml-4 list-decimal">.+<\/li>\n?)+/g, 
      '<ol class="my-2 space-y-1">$&</ol>'
    );
    parsed = parsed.replace(/\n/g, '<br/>');
    
    return parsed;
  }, [content]);

  return (
    <div 
      className={`prose prose-sm max-w-none dark:prose-invert ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
