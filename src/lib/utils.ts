import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Normaliza um número de telefone para conter apenas dígitos e remove o DDI 55
 * se ele estiver presente em números brasileiros (12 ou 13 dígitos).
 */
export function normalizePhone(phone: string): string {
  if (!phone) return "";
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, "");
  // Estrangeiro: "+" na frente e que não seja +55 → armazenado como "+<dígitos>" (E.164),
  // o que o separa dos nacionais (só dígitos) e evita colisão.
  if (trimmed.startsWith("+") && !digits.startsWith("55")) {
    return digits ? `+${digits}` : "";
  }
  // Padronização: se começar com 55 e tiver 12 ou 13 dígitos, remove o 55
  if (digits.length >= 12 && digits.startsWith("55")) {
    digits = digits.substring(2);
  }
  return digits;
}

/** Número estrangeiro armazenado no formato "+<dígitos>". */
export function isForeignPhone(phone: string | null | undefined): boolean {
  return !!phone && phone.startsWith("+");
}

/** Estrangeiro válido: "+" seguido de 8 a 15 dígitos (limite E.164). */
export function isValidForeignPhone(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}

/**
 * Formata um número de telefone normalizado para exibição (ex: (XX) XXXXX-XXXX).
 */
export function formatPhoneForDisplay(phone: string): string {
  if (isForeignPhone(phone)) return phone;
  const digits = normalizePhone(phone);
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  } else if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return phone || "";
}
