// Small shared utilities.
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Merges conditional class names and lets later Tailwind utilities override earlier ones.
export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));

// Signed number for score differences: +3, -2, 0.
export const signed = (value: number): string => (value > 0 ? `+${value}` : String(value));
