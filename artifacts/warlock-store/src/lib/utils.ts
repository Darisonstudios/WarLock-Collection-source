import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number | string | null | undefined) {
  const num = typeof amount === "string" ? parseFloat(amount) : (amount ?? 0);
  return `₵${(isNaN(num) ? 0 : num).toFixed(2)}`;
}

export function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-GH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}
