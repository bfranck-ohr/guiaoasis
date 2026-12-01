import React, { useState } from 'react';
import { Check, Laptop, MonitorDown, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, desktopOS, isSafari, install } = usePWAInstall();
  const [showDesktopGuide, setShowDesktopGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowDesktopGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="w-full inline-flex items-center justify-between gap-2 px-3 py-2 text-[11.5px] font-semibold text-white bg-[#202020] hover:bg-[#2a2a2a] border border-[#333333] hover:border-[#52fd00] transition-colors cursor-pointer text-left"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <MonitorDown className="w-3.5 h-3.5 text-[#52fd00] shrink-0" />
          <span className="truncate">
            {isInstallable ? 'Instalar en Equipo' : 'Instalar Mac / Win'}
          </span>
        </span>
        <span className="text-[9.5px] font-mono-tabular uppercase tracking-wider text-[#52fd00] shrink-0">
          PWA
        </span>
      </button>

      {showDesktopGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-modal-title"
        >
          <div className="w-full max-w-lg bg-white text-[#1a1a1a] border border-[#1a1a1a] shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e0e0e0] pb-3">
              <div>
                <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#666666] block">
                  Aplicación de Escritorio Gratuita (Sin Licencias)
                </span>
                <h2 id="pwa-install-modal-title" className="text-base font-bold text-[#1a1a1a]">
                  Instalar Oasis Guide en Apple Mac o Windows
                </h2>
              </div>
              <button
                type="button"
                aria-label="Cerrar instrucciones de instalación"
                onClick={() => setShowDesktopGuide(false)}
                className="p-1 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#333333]">
              <p className="leading-relaxed text-[#444444]">
                Esta aplicación utiliza tecnología web instalable (PWA). Cada usuario puede instalarla
                como programa nativo en su computadora Apple o Windows sin costo de App Store ni
                cuentas de desarrollador, y acceder con su correo de Google.
              </p>

              <div
                className={`p-3.5 border space-y-1.5 ${
                  desktopOS === 'mac' ? 'border-[#1a1a1a] bg-[#f7faf6]' : 'border-[#e0e0e0] bg-[#fafafa]'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-[#1a1a1a]">
                  <span className="inline-flex items-center gap-1.5">
                    <Laptop className="w-3.5 h-3.5" />
                    Apple (Mac · Safari o Chrome)
                  </span>
                  {desktopOS === 'mac' && (
                    <span className="text-[10px] font-mono-tabular bg-[#141414] text-[#52fd00] px-1.5 py-0.5">
                      Tu equipo actual
                    </span>
                  )}
                </div>
                {isSafari ? (
                  <ol className="list-decimal list-inside space-y-1 text-[#444444]">
                    <li>
                      En el menú superior de Safari haz clic en <strong>Archivo</strong> &rarr;{' '}
                      <strong>Agregar al Dock...</strong> (o botón <Share className="w-3 h-3 inline" />{' '}
                      Compartir &rarr; <strong>Agregar al Dock</strong>).
                    </li>
                    <li>
                      Confirma el nombre <strong>Oasis Guide</strong> y presiona <strong>Agregar</strong>.
                    </li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-[#444444]">
                    <li>
                      <strong>Safari:</strong> menú <strong>Archivo &rarr; Agregar al Dock...</strong>
                    </li>
                    <li>
                      <strong>Google Chrome / Edge:</strong> haz clic en el ícono de{' '}
                      <strong>Instalar</strong> en la barra de direcciones (o menú{' '}
                      <strong>⋮ &rarr; Guardar y compartir &rarr; Instalar Oasis Guide</strong>).
                    </li>
                  </ol>
                )}
              </div>

              <div
                className={`p-3.5 border space-y-1.5 ${
                  desktopOS === 'windows' ? 'border-[#1a1a1a] bg-[#f7faf6]' : 'border-[#e0e0e0] bg-[#fafafa]'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-[#1a1a1a]">
                  <span>Windows 10 / 11 (Google Chrome o Microsoft Edge)</span>
                  {desktopOS === 'windows' && (
                    <span className="text-[10px] font-mono-tabular bg-[#141414] text-[#52fd00] px-1.5 py-0.5">
                      Tu equipo actual
                    </span>
                  )}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[#444444]">
                  <li>
                    Haz clic en el ícono <strong>Instalar</strong> al extremo derecho de la barra de
                    direcciones.
                  </li>
                  <li>
                    En Chrome también puedes ir a <strong>⋮ &rarr; Enviar, guardar y compartir &rarr; Instalar página como app</strong> (en Edge: <strong>⋯ &rarr; Aplicaciones &rarr; Instalar este sitio como una aplicación</strong>).
                  </li>
                </ol>
              </div>

              {desktopOS === 'ios' && (
                <div className="p-3.5 border border-[#1a1a1a] bg-[#fafafa] space-y-1">
                  <div className="font-bold text-[#1a1a1a]">iPhone / iPad (Safari)</div>
                  <p className="text-[#444444]">
                    Toca el botón <strong>Compartir</strong> en Safari y selecciona{' '}
                    <strong>Agregar a inicio</strong>.
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Todos los cambios actuales de centros de consumo, mapas y PDF permanecen intactos tras instalarla.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e0e0e0]">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setShowDesktopGuide(false);
                  }}
                  className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#000000] bg-[#52fd00] hover:bg-[#47db00] cursor-pointer"
                >
                  Instalar ahora
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowDesktopGuide(false)}
                className="px-4 py-2 text-xs font-semibold text-[#1a1a1a] bg-white border border-[#e0e0e0] hover:border-[#1a1a1a] cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
