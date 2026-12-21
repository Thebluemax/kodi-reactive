// ==========================================================================
// INFRASTRUCTURE - URL helpers
// ==========================================================================

/**
 * `true` si es una URL http(s) bien formada. Una dirección escrita sin esquema,
 * como `192.168.1.10:11434`, NO lo es: es el despiste más probable al configurar.
 */
export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
