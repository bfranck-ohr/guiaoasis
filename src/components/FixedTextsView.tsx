import React, { useEffect, useState } from 'react';
import { Check, Save } from 'lucide-react';
import { FixedTexts } from '../types/guide';

interface FixedTextsViewProps {
  fixedTexts: FixedTexts;
  onSaveFixedTexts: (patch: Partial<FixedTexts>) => Promise<void>;
}

export const FixedTextsView: React.FC<FixedTextsViewProps> = ({
  fixedTexts,
  onSaveFixedTexts,
}) => {
  const [form, setForm] = useState<FixedTexts>(fixedTexts);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm(fixedTexts);
  }, [fixedTexts]);

  const handleChange = (key: keyof FixedTexts, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSavedNotice(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveFixedTexts(form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1a1a1a] pb-5">
        <div>
          <span className="font-mono-tabular text-[10px] uppercase tracking-[0.15em] text-[#666666] block mb-1">
            Módulo 03 · Textos Fijos
          </span>
          <h1 className="text-2xl font-extrabold text-[#1a1a1a] tracking-tight">
            Vigencia, Actividades y Notas Legales
          </h1>
          <p className="text-xs text-[#666666] mt-1">
            Edita la celda B2 (vigencia semanal de la guía), los horarios de Yoga y Pilates en El Mirador, el código QR y los avisos al pie.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1a1a1a]">
              <Check className="w-3.5 h-3.5" />
              Textos actualizados en la guía
            </span>
          )}
          <button
            type="submit"
            form="fixed-texts-form"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white bg-[#000000] hover:bg-[#262626] transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Guardando...' : 'Guardar Textos Fijos'}
          </button>
        </div>
      </div>

      <form id="fixed-texts-form" onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Weekly Validity (Cell B2) & Section Header Hours */}
        <section className="bg-white border border-[#e0e0e0] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                01. Vigencia Semanal (Celda B2) y Encabezados
              </h2>
              <p className="text-xs text-slate-500">
                Se actualiza cada semana en el listón rojo inferior derecho de la guía impresa.
              </p>
            </div>
            <div
              className="px-3.5 py-1 text-xs font-extrabold text-white"
              style={{
                backgroundColor: '#CE2B2B',
                clipPath: 'polygon(5% 0, 100% 0, 100% 100%, 0% 100%)',
              }}
            >
              {form.validityPrefix} {form.validityText}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="ft-validity" className="block text-xs font-semibold text-slate-700 mb-1">
                Vigencia de la guía (Celda B2)
              </label>
              <input
                id="ft-validity"
                type="text"
                value={form.validityText}
                onChange={(e) => handleChange('validityText', e.target.value)}
                placeholder="Ej. 09 - 15 NOV 2026"
                className="w-full px-3 py-2 text-sm font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-prefix" className="block text-xs font-semibold text-slate-700 mb-1">
                Prefijo bilingüe del listón
              </label>
              <input
                id="ft-prefix"
                type="text"
                value={form.validityPrefix}
                onChange={(e) => handleChange('validityPrefix', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-bc-hours" className="block text-xs font-semibold text-slate-700 mb-1">
                Horario general Beach Clubs
              </label>
              <input
                id="ft-bc-hours"
                type="text"
                value={form.beachClubsHeaderHours}
                onChange={(e) => handleChange('beachClubsHeaderHours', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        </section>

        {/* Section 2: El Mirador Terraza Gazebo */}
        <section className="bg-white border border-[#e0e0e0] p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              02. El Mirador Terraza Gazebo
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="ft-yoga" className="block text-xs font-semibold text-slate-700 mb-1">
                Actividad 1 (Yoga)
              </label>
              <input
                id="ft-yoga"
                type="text"
                value={form.yogaLabel}
                onChange={(e) => handleChange('yogaLabel', e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-yoga-es" className="block text-xs font-semibold text-slate-700 mb-1">
                Días Yoga (Español)
              </label>
              <input
                id="ft-yoga-es"
                type="text"
                value={form.yogaDaysEs}
                onChange={(e) => handleChange('yogaDaysEs', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-yoga-en" className="block text-xs font-semibold text-slate-700 mb-1">
                Días Yoga (Inglés)
              </label>
              <input
                id="ft-yoga-en"
                type="text"
                value={form.yogaDaysEn}
                onChange={(e) => handleChange('yogaDaysEn', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-pilates" className="block text-xs font-semibold text-slate-700 mb-1">
                Actividad 2 (Pilates)
              </label>
              <input
                id="ft-pilates"
                type="text"
                value={form.pilatesLabel}
                onChange={(e) => handleChange('pilatesLabel', e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-pilates-es" className="block text-xs font-semibold text-slate-700 mb-1">
                Días Pilates (Español)
              </label>
              <input
                id="ft-pilates-es"
                type="text"
                value={form.pilatesDaysEs}
                onChange={(e) => handleChange('pilatesDaysEs', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-pilates-en" className="block text-xs font-semibold text-slate-700 mb-1">
                Días Pilates (Inglés)
              </label>
              <input
                id="ft-pilates-en"
                type="text"
                value={form.pilatesDaysEn}
                onChange={(e) => handleChange('pilatesDaysEn', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Footnotes & Disclaimers */}
        <section className="bg-white border border-[#e0e0e0] p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              03. Notas, Socios y Avisos
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="ft-res-es" className="block text-xs font-semibold text-slate-700 mb-1">
                Nota Reservación Reloj (ES)
              </label>
              <textarea
                id="ft-res-es"
                rows={2}
                value={form.reservationFootnoteEs}
                onChange={(e) => handleChange('reservationFootnoteEs', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-res-en" className="block text-xs font-semibold text-slate-700 mb-1">
                Nota Reservación Reloj (EN)
              </label>
              <textarea
                id="ft-res-en"
                rows={2}
                value={form.reservationFootnoteEn}
                onChange={(e) => handleChange('reservationFootnoteEn', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-ast-es" className="block text-xs font-semibold text-slate-700 mb-1">
                Nota Socios Pirámide * (ES)
              </label>
              <textarea
                id="ft-ast-es"
                rows={2}
                value={form.asteriskFootnoteEs}
                onChange={(e) => handleChange('asteriskFootnoteEs', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-ast-en" className="block text-xs font-semibold text-slate-700 mb-1">
                Nota Socios Pirámide * (EN)
              </label>
              <textarea
                id="ft-ast-en"
                rows={2}
                value={form.asteriskFootnoteEn}
                onChange={(e) => handleChange('asteriskFootnoteEn', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="ft-rain" className="block text-xs font-semibold text-slate-700 mb-1">
                Aviso por lluvia / O-Fitness (Bilingüe)
              </label>
              <textarea
                id="ft-rain"
                rows={2}
                value={form.rainNoticeText}
                onChange={(e) => handleChange('rainNoticeText', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-sched-es" className="block text-xs font-semibold text-slate-700 mb-1">
                Leyenda Programa / Horarios (ES)
              </label>
              <input
                id="ft-sched-es"
                type="text"
                value={form.scheduleDisclaimerEs}
                onChange={(e) => handleChange('scheduleDisclaimerEs', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-sched-en" className="block text-xs font-semibold text-slate-700 mb-1">
                Leyenda Programa / Horarios (EN)
              </label>
              <input
                id="ft-sched-en"
                type="text"
                value={form.scheduleDisclaimerEn}
                onChange={(e) => handleChange('scheduleDisclaimerEn', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-scr-es" className="block text-xs font-semibold text-slate-700 mb-1">
                Leyenda Pantallas Informativas (ES)
              </label>
              <input
                id="ft-scr-es"
                type="text"
                value={form.screensDisclaimerEs}
                onChange={(e) => handleChange('screensDisclaimerEs', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-scr-en" className="block text-xs font-semibold text-slate-700 mb-1">
                Leyenda Pantallas Informativas (EN)
              </label>
              <input
                id="ft-scr-en"
                type="text"
                value={form.screensDisclaimerEn}
                onChange={(e) => handleChange('screensDisclaimerEn', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        </section>

        {/* Section 4: Descarga Oasis App */}
        <section className="bg-white border border-[#e0e0e0] p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              04. Descarga Oasis App
            </h2>
            <p className="text-xs text-slate-500">
              Texto de llamada a la acción y enlace dinámico del código QR de descarga.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="ft-app-cta" className="block text-xs font-semibold text-slate-700 mb-1">
                Botón descarga Oasis App
              </label>
              <input
                id="ft-app-cta"
                type="text"
                value={form.appDownloadCta}
                onChange={(e) => handleChange('appDownloadCta', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ft-qr-url" className="block text-xs font-semibold text-slate-700 mb-1">
                Enlace del Código QR (Oasis App)
              </label>
              <input
                id="ft-qr-url"
                type="url"
                value={form.appQrUrl}
                onChange={(e) => handleChange('appQrUrl', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        </section>
      </form>
    </div>
  );
};
