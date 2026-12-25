import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { crearConfigHorariosDefault, DIAS_SEMANA_ORDEN } from '@/utils/horariosUtils';
import { InformacionSede } from '../InformacionSede';

describe('Información de la sede en la carta', () => {
  it('sin datos no inventa horarios, transferencias, tiempos ni cobertura', () => {
    const html = renderToStaticMarkup(<InformacionSede tieneTarifario={false} barrios={7} />);
    expect(html).toContain('Horario por confirmar');
    expect(html).toContain('debe confirmar la cobertura');
    expect(html).not.toMatch(/\d:\d{2}|transferencia|minutos|7 barrios|Lunes a Domingo/i);
  });
  it('publica únicamente los turnos válidos, también cuando terminan al día siguiente', () => {
    const horarios = crearConfigHorariosDefault();
    for (const dia of DIAS_SEMANA_ORDEN) horarios.dias[dia].activo = false;
    horarios.dias.jueves = { activo: true, apertura: '17:00', cierre: '01:00' };
    horarios.dias.viernes = { activo: true, apertura: '10:00', cierre: '10:00' };
    const html = renderToStaticMarkup(<InformacionSede horarios={horarios} tieneTarifario barrios={3} direccion="Sede local" />);
    expect(html).toContain('Jueves');
    expect(html).toContain('17:00 – 01:00 del día siguiente');
    expect(html).toContain('3 barrios registrados');
    expect(html).toContain('Sede local');
    expect(html).not.toMatch(/Lunes|Viernes|Horario por confirmar/);
  });
});
