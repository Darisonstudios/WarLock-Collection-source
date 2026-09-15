import { useEffect } from 'react';

const DEFAULT_TITLE = "WarLock Collection | Men's Fashion & Footwear in Ghana";
const DEFAULT_DESCRIPTION =
  "WarLock Collection offers men's clothing, sneakers and flip flops in Damongo, Savannah Region, Ghana.";

function setMeta(selector: string, attr: string, content: string) {
  const el = document.head.querySelector<HTMLMetaElement>(selector);
  if (el) el.setAttribute(attr, content);
}

/**
 * Sets the document title and meta descriptions for a page.
 * Restores the site-wide defaults on unmount.
 */
export function usePageMeta(title?: string, description?: string) {
  useEffect(() => {
    const t = title ?? DEFAULT_TITLE;
    const d = description ?? DEFAULT_DESCRIPTION;
    document.title = t;
    setMeta('meta[name="description"]', 'content', d);
    setMeta('meta[property="og:title"]', 'content', t);
    setMeta('meta[property="og:description"]', 'content', d);
    setMeta('meta[name="twitter:title"]', 'content', t);
    setMeta('meta[name="twitter:description"]', 'content', d);
    return () => {
      document.title = DEFAULT_TITLE;
      setMeta('meta[name="description"]', 'content', DEFAULT_DESCRIPTION);
      setMeta('meta[property="og:title"]', 'content', DEFAULT_TITLE);
      setMeta('meta[property="og:description"]', 'content', DEFAULT_DESCRIPTION);
      setMeta('meta[name="twitter:title"]', 'content', DEFAULT_TITLE);
      setMeta('meta[name="twitter:description"]', 'content', DEFAULT_DESCRIPTION);
    };
  }, [title, description]);
}
