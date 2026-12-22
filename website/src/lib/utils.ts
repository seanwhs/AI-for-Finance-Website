import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Resolve a public/ asset path under the deploy-time base path.
 *  Never hardcode leading "/" asset URLs — GitHub Pages needs BASE_URL. */
export function asset(path: string): string {
  const base = import.meta.env.BASE_URL;
  return `${base}${path.startsWith("/") ? path.slice(1) : path}`;
}
