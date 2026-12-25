import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';

const anchos = [58, 80] as const;
type Ancho = (typeof anchos)[number];

// El patrón es fijo. No acepta datos de ventas, del emisor ni del cliente.
export function PatronTermico({ ancho }: { ancho: Ancho }) {
  return (
    <article
      aria-label="Patrón para comprobar el ajuste del papel"
      style={{
        boxSizing: 'border-box', width: ancho + 'mm', padding: '6mm 5mm',
        font: '10pt/1.3 "Courier New", monospace', textAlign: 'center',
        color: '#000', backgroundColor: '#fff',
      }}
    >
      <strong style={{ fontSize: '11pt' }}>PRUEBA DE IMPRESIÓN</strong>
      <div style={{ fontWeight: 'bold', marginBottom: '3mm' }}>SIN VALOR FISCAL</div>
      <div>Rollo de {ancho} mm</div>
      <div>Área de {ancho - 10} mm</div>
      <div style={{ margin: '3mm 0', border: '0.4mm solid black', padding: '2mm 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 1mm' }}>
          <strong>IZQ</strong><strong>CENTRO</strong><strong>DER</strong>
        </div>
        <div>0123456789</div>
        <div>Á É Í Ó Ú Ñ Ü</div>
      </div>
      <div>Escala de 40 mm</div>
      <div data-regla-mm="40" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end',
        margin: '1mm auto 0', width: '40mm', borderBottom: '0.35mm solid black',
      }}>
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} style={{ height: i % 2 ? '2mm' : '4mm', borderLeft: '0.3mm solid black' }} />
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', width: '40mm', margin: '0 auto 4mm' }}>
        <span>0</span><span>20</span><span>40</span>
      </div>
      <div style={{ borderTop: '0.35mm dashed black', paddingTop: '2mm', fontWeight: 'bold' }}>
        FIN DE PRUEBA
      </div>
      <div>SIN VALOR COMERCIAL</div>
    </article>
  );
}

export function PruebaImpresionTermica() {
  const [ancho, setAncho] = useState<Ancho>(58);
  return (
    <section aria-label="Prueba de impresora térmica"
      className="grid gap-6 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4 sm:p-6 lg:grid-cols-2">
      <div className="space-y-5">
        <header>
          <h2 className="font-display text-xl font-bold text-white">Ajusta la impresora térmica</h2>
          <p className="mt-1 text-sm text-neutral-300">
            La prueba no registra ventas, no consume folios y no guarda datos.
          </p>
        </header>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-white">Ancho del rollo</legend>
          <div className="flex gap-2">
            {anchos.map(mm => (
              <button key={mm} type="button" aria-pressed={mm === ancho} onClick={() => setAncho(mm)}
                className={`min-h-11 flex-1 rounded-xl border px-4 text-sm font-bold ${mm === ancho
                  ? 'border-amber-500 bg-amber-500 text-black' : 'border-neutral-700 text-neutral-300'}`}>
                {mm} mm
              </button>
            ))}
          </div>
        </fieldset>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-neutral-300">
          <li>Elige el mismo ancho en la impresora. Usa escala del 100 %, sin márgenes, encabezado ni pie de página.</li>
          <li>Comprueba que se vean el marco completo, los dos extremos, los acentos y el final de la prueba.</li>
          <li>Mide la línea con una regla. Debe medir 40 mm. Si cambia, desactiva el ajuste a la página y repite.</li>
        </ol>
        <Button type="button" onClick={() => window.print()} className="min-h-11 gap-2">
          <Printer aria-hidden="true" className="h-4 w-4" /> Imprimir prueba
        </Button>
      </div>
      <div className="min-w-0 overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950 p-3">
        <div className="mx-auto w-fit shadow-md"><PatronTermico ancho={ancho} /></div>
      </div>
      {typeof document !== 'undefined' && createPortal(
        <div id="ticket-prueba-termica" aria-hidden="true">
          <style>{`
            #ticket-prueba-termica { display: none; }
            @media print {
              @page { size: ${ancho}mm 110mm; margin: 0; }
              html, body { margin: 0 !important; padding: 0 !important; min-height: 0 !important; height: auto !important; background: white !important; }
              body > :not(#ticket-prueba-termica) { display: none !important; }
              #ticket-prueba-termica { display: block !important; width: ${ancho}mm; }
              #ticket-prueba-termica, #ticket-prueba-termica * { visibility: visible !important; }
            }
          `}</style>
          <PatronTermico ancho={ancho} />
        </div>,
        document.body
      )}
    </section>
  );
}
