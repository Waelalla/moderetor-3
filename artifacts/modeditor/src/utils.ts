import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import html2canvas, { Options } from 'html2canvas';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Convert an external image URL to a data: URL via fetch.
 * Returns null if the fetch/CORS fails so the caller can hide the img.
 */
async function toDataUrl(src: string): Promise<string | null> {
  try {
    const res = await fetch(src, { mode: 'cors', cache: 'force-cache' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Pre-convert all <img> elements inside `element` that have external URLs to
 * inline data: URLs so html2canvas never taints the canvas.
 */
export async function inlineImages(element: HTMLElement): Promise<void> {
  const imgs = Array.from(element.querySelectorAll<HTMLImageElement>('img'));
  await Promise.all(imgs.map(async (img) => {
    if (!img.src || img.src.startsWith('data:') || img.src.startsWith('blob:')) return;
    const dataUrl = await toDataUrl(img.src);
    if (dataUrl) {
      img.src = dataUrl;
    } else {
      img.style.display = 'none';
    }
  }));
}

/**
 * Replace oklch() and color-mix(in oklch …) with a safe hex fallback.
 * html2canvas does not understand CSS Color Level 4 oklch syntax and crashes.
 */
function stripOklch(css: string): string {
  return css
    .replace(/color-mix\([^)]*oklch[^)]*\)/gi, '#888888')
    .replace(/oklch\([^)]*\)/gi, '#888888');
}

/**
 * A wrapper around html2canvas that:
 * 1. Removes all <link rel="stylesheet"> from the clone (PDF templates use
 *    only inline styles — Tailwind CSS is not needed and brings oklch colors).
 * 2. Strips oklch() from remaining <style> tag text.
 * 3. Strips oklch() from every inline style= attribute.
 * 4. Patches live CSSStyleRule declarations that contain oklch.
 * This prevents the "Unknown property: oklch" crash inside html2canvas.
 */
export async function safeHtml2Canvas(element: HTMLElement, options: Partial<Options> = {}) {
  const defaultOptions: Partial<Options> = {
    scale: 2,
    useCORS: true,
    allowTaint: false,
    backgroundColor: '#ffffff',
    logging: false,
    ...options,
    onclone: (clonedDoc: Document, clonedElement: HTMLElement) => {
      if (options.onclone) options.onclone(clonedDoc, clonedElement);

      // ── 1. Remove external stylesheets (they carry Tailwind v4 oklch vars) ──
      clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach(el => el.remove());

      // ── 2. Strip oklch from <style> tag text ──
      clonedDoc.querySelectorAll('style').forEach(s => {
        if (s.textContent) s.textContent = stripOklch(s.textContent);
      });

      // ── 3. Strip oklch from inline style= attributes ──
      clonedDoc.querySelectorAll<HTMLElement>('[style]').forEach(el => {
        const s = el.getAttribute('style');
        if (s && (s.includes('oklch') || s.includes('color-mix'))) {
          el.setAttribute('style', stripOklch(s));
        }
      });

      // ── 4. Patch live CSSOM rules (any remaining <style> sheets in clone) ──
      try {
        Array.from(clonedDoc.styleSheets).forEach(sheet => {
          try {
            Array.from(sheet.cssRules ?? []).forEach(rule => {
              if (!(rule instanceof CSSStyleRule)) return;
              const style = rule.style;
              for (let i = 0; i < style.length; i++) {
                const prop = style[i];
                const val = style.getPropertyValue(prop);
                if (val.includes('oklch') || val.includes('color-mix')) {
                  style.setProperty(prop, '#888888', style.getPropertyPriority(prop));
                }
              }
            });
          } catch {
            // cross-origin or restricted sheet — skip
          }
        });
      } catch {
        // ignore
      }

      // ── 5. Ensure the cloned element is fully visible and in flow ──
      if (clonedElement instanceof HTMLElement) {
        clonedElement.style.display    = 'block';
        clonedElement.style.position   = 'relative';
        clonedElement.style.top        = '0';
        clonedElement.style.left       = '0';
        clonedElement.style.visibility = 'visible';
        clonedElement.style.zIndex     = 'auto';
        clonedElement.style.overflow   = 'visible';
      }
    },
  };

  return html2canvas(element, defaultOptions);
}
