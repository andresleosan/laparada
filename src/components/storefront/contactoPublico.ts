/** Acepta solo números configurados, sin destinos de ejemplo ni selectores de destinatario. */
export function telefonoPublico(valor?: string): string | undefined {
  if (typeof valor !== 'string' || !/^\+?[\d\s().-]+$/.test(valor.trim())) return;
  const digitos = valor.replace(/\D/g, '');
  const local = digitos.startsWith('57') ? digitos.slice(2) : digitos;
  if (/^(?:3\d{9}|60[1245678]\d{7})$/.test(local)) {
    if (local === '3001234567' || /^(\d)\1{6}$/.test(local.slice(-7))) return;
    return '57' + local;
  }
  if (!digitos.startsWith('57') && valor.trim().startsWith('+') && /^[1-9]\d{9,14}$/.test(digitos)) {
    return '+' + digitos;
  }
}

export function enlaceContactoPublico(telefono: string | undefined, mensaje: string): string {
  const numero = telefonoPublico(telefono);
  if (!numero || !mensaje.trim()) return '';
  return 'https://wa.me/' + numero.replace(/^\+/, '') + '?text=' + encodeURIComponent(mensaje);
}
