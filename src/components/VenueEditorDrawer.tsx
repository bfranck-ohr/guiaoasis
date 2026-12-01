import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  AccessLevel,
  ConsumptionRow,
  ICON_CATEGORY_META,
  IconCategory,
  MainSection,
  SUBSECTION_META,
  SubSection,
} from '../types/guide';
import {
  DEFAULT_SERVICE_SCHEDULES,
  formatClosedDays,
  getConsolidatedVenueKey,
  RESTAURANT_SERVICE_KEYS,
  RestaurantServiceKey,
  validateVenueInput,
} from '../utils/sheetNormalizer';
import {
  AccessSymbol,
  AdultsOnlyIcon,
  MapCategoryIcon,
  ReservationClockIcon,
} from './GuideIcons';

interface VenueEditorDrawerProps {
  isOpen: boolean;
  initialRow: ConsumptionRow | null; // null means creating a new venue
  allItems: ConsumptionRow[];
  onClose: () => void;
  onSave: (data: Partial<ConsumptionRow>, existingId?: string) => Promise<void>;
  onSaveMultiService: (payload: {
    deleteIds?: string[];
    rows: Partial<ConsumptionRow>[];
    successMessage?: string;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

const ACCESS_OPTIONS: { value: AccessLevel; label: string }[] = [
  { value: '✓', label: '✓ Incluido' },
  { value: '$', label: '$ Costo adicional' },
  { value: '$✓', label: '$✓ Incluido + Extra (Beach Club)' },
  { value: '✓*', label: '✓* Beneficio Socio Pirámide' },
  { value: '-', label: '- Sin acceso' },
];

const SUBSECTIONS_BY_SECTION: Record<MainSection, SubSection[]> = {
  RESTAURANTES: ['DESAYUNOS', 'ALMUERZO', 'CENAS'],
  BEACH_CLUBS: ['ALL_DAY', 'TERRAZA_POOL'],
  BARES: ['PALMAR_1', 'PALMAR_2', 'THE_PYRAMID'],
};

const SERVICE_DISPLAY_LABELS: Record<RestaurantServiceKey, string> = {
  DESAYUNOS: 'Desayuno',
  ALMUERZO: 'Comida / Almuerzo',
  CENAS: 'Cenas',
};

type ServiceSlotDraft = Record<
  RestaurantServiceKey,
  { enabled: boolean; schedule: string; existingId?: string; existingRow?: ConsumptionRow }
>;

export const VenueEditorDrawer: React.FC<VenueEditorDrawerProps> = ({
  isOpen,
  initialRow,
  allItems,
  onClose,
  onSave,
  onSaveMultiService,
  onDelete,
}) => {
  const [section, setSection] = useState<MainSection>('RESTAURANTES');
  const [subsection, setSubsection] = useState<SubSection>('ALMUERZO');
  const [mapNumber, setMapNumber] = useState('1');
  const [iconType, setIconType] = useState<IconCategory>('restaurant');
  const [name, setName] = useState('');
  const [nameTag, setNameTag] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [schedule, setSchedule] = useState('');
  const [closedDays, setClosedDays] = useState('');
  const [accessGOC, setAccessGOC] = useState<AccessLevel>('✓');
  const [accessPyramid, setAccessPyramid] = useState<AccessLevel>('✓');
  const [accessSianKaan, setAccessSianKaan] = useState<AccessLevel>('✓');
  const [accessDirty, setAccessDirty] = useState(false);
  const [reservationRequired, setReservationRequired] = useState(false);
  const [adultsOnly, setAdultsOnly] = useState(false);
  const [hasAsterisk, setHasAsterisk] = useState(false);
  const [activeThisWeek, setActiveThisWeek] = useState(true);
  const [tempNote, setTempNote] = useState('');
  const [middleNoteLine1, setMiddleNoteLine1] = useState('');
  const [middleNoteLine2, setMiddleNoteLine2] = useState('');
  const [isSplitTier, setIsSplitTier] = useState(false);
  const [tier2Label, setTier2Label] = useState('');
  const [tier2AccessGOC, setTier2AccessGOC] = useState<AccessLevel>('$');
  const [tier2AccessPyramid, setTier2AccessPyramid] = useState<AccessLevel>('$');
  const [tier2AccessSianKaan, setTier2AccessSianKaan] = useState<AccessLevel>('$');

  const [serviceSlots, setServiceSlots] = useState<ServiceSlotDraft>({
    DESAYUNOS: { enabled: false, schedule: DEFAULT_SERVICE_SCHEDULES.DESAYUNOS },
    ALMUERZO: { enabled: true, schedule: DEFAULT_SERVICE_SCHEDULES.ALMUERZO },
    CENAS: { enabled: false, schedule: DEFAULT_SERVICE_SCHEDULES.CENAS },
  });

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setError(null);
    setConfirmDelete(false);
    setAccessDirty(false);

    if (initialRow) {
      setSection(initialRow.section);
      setSubsection(initialRow.subsection);
      setMapNumber(initialRow.mapNumber);
      setIconType(initialRow.iconType);
      setName(initialRow.name);
      setNameTag(initialRow.nameTag ?? '');
      setSubtitle(initialRow.subtitle);
      setSchedule(initialRow.schedule);
      setClosedDays(initialRow.closedDays);
      setAccessGOC(initialRow.accessGOC);
      setAccessPyramid(initialRow.accessPyramid);
      setAccessSianKaan(initialRow.accessSianKaan);
      setReservationRequired(initialRow.reservationRequired);
      setAdultsOnly(initialRow.adultsOnly);
      setHasAsterisk(initialRow.hasAsterisk);
      setActiveThisWeek(initialRow.activeThisWeek);
      setTempNote(initialRow.tempNote);
      setMiddleNoteLine1(initialRow.middleNoteLine1 ?? '');
      setMiddleNoteLine2(initialRow.middleNoteLine2 ?? '');
      setIsSplitTier(Boolean(initialRow.isSplitTier));
      setTier2Label(initialRow.tier2Label ?? '');
      setTier2AccessGOC(initialRow.tier2AccessGOC ?? '$');
      setTier2AccessPyramid(initialRow.tier2AccessPyramid ?? '$');
      setTier2AccessSianKaan(initialRow.tier2AccessSianKaan ?? '$');

      if (initialRow.section === 'RESTAURANTES') {
        const key = getConsolidatedVenueKey(initialRow);
        const matchingRows = allItems.filter((r) => getConsolidatedVenueKey(r) === key);
        const nextSlots: ServiceSlotDraft = {
          DESAYUNOS: { enabled: false, schedule: DEFAULT_SERVICE_SCHEDULES.DESAYUNOS },
          ALMUERZO: { enabled: false, schedule: DEFAULT_SERVICE_SCHEDULES.ALMUERZO },
          CENAS: { enabled: false, schedule: DEFAULT_SERVICE_SCHEDULES.CENAS },
        };
        for (const r of matchingRows) {
          if (
            r.subsection === 'DESAYUNOS' ||
            r.subsection === 'ALMUERZO' ||
            r.subsection === 'CENAS'
          ) {
            nextSlots[r.subsection] = {
              enabled: true,
              schedule: r.schedule,
              existingId: r.id,
              existingRow: r,
            };
          }
        }
        setServiceSlots(nextSlots);
      }
    } else {
      setSection('RESTAURANTES');
      setSubsection('ALMUERZO');
      setMapNumber('');
      setIconType('restaurant');
      setName('');
      setNameTag('');
      setSubtitle('');
      setSchedule('12:00 - 17:00 h');
      setClosedDays('');
      setAccessGOC('✓');
      setAccessPyramid('✓');
      setAccessSianKaan('✓');
      setReservationRequired(false);
      setAdultsOnly(false);
      setHasAsterisk(false);
      setActiveThisWeek(true);
      setTempNote('');
      setMiddleNoteLine1('');
      setMiddleNoteLine2('');
      setIsSplitTier(false);
      setTier2Label('');
      setTier2AccessGOC('$');
      setTier2AccessPyramid('$');
      setTier2AccessSianKaan('$');
      setServiceSlots({
        DESAYUNOS: { enabled: false, schedule: DEFAULT_SERVICE_SCHEDULES.DESAYUNOS },
        ALMUERZO: { enabled: true, schedule: DEFAULT_SERVICE_SCHEDULES.ALMUERZO },
        CENAS: { enabled: false, schedule: DEFAULT_SERVICE_SCHEDULES.CENAS },
      });
    }
  }, [initialRow, allItems, isOpen]);

  if (!isOpen) return null;

  const handleSectionChange = (nextSec: MainSection) => {
    setSection(nextSec);
    const defaultSub = SUBSECTIONS_BY_SECTION[nextSec][0];
    setSubsection(defaultSub);
    if (!initialRow) {
      if (nextSec === 'BEACH_CLUBS') setIconType('beach_club');
      else if (nextSec === 'BARES') setIconType('bar');
      else setIconType('restaurant');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateVenueInput({ name, mapNumber });
    if (!validation.valid) {
      setError(validation.error || 'Revisa los campos requeridos.');
      return;
    }

    if (section === 'RESTAURANTES') {
      const enabledKeys = RESTAURANT_SERVICE_KEYS.filter((k) => serviceSlots[k].enabled);
      if (enabledKeys.length === 0) {
        setError('Selecciona al menos un servicio (Desayuno, Comida o Cenas).');
        return;
      }

      setSaving(true);
      setError(null);
      try {
        const deleteIds: string[] = [];
        for (const k of RESTAURANT_SERVICE_KEYS) {
          const slot = serviceSlots[k];
          if (!slot.enabled && slot.existingId) {
            deleteIds.push(slot.existingId);
          }
        }

        const rows: Partial<ConsumptionRow>[] = enabledKeys.map((k) => {
          const slot = serviceSlots[k];
          const existing = slot.existingRow;
          return {
            ...(slot.existingId ? { id: slot.existingId } : {}),
            section: 'RESTAURANTES',
            subsection: k,
            mapNumber: mapNumber.trim(),
            iconType,
            name: name.trim().toUpperCase(),
            nameTag: nameTag.trim().toUpperCase(),
            subtitle: subtitle.trim(),
            schedule: slot.schedule.trim(),
            closedDays: closedDays.trim().toUpperCase(),
            accessGOC: !accessDirty && existing ? existing.accessGOC : accessGOC,
            accessPyramid:
              !accessDirty && existing ? existing.accessPyramid : accessPyramid,
            accessSianKaan:
              !accessDirty && existing ? existing.accessSianKaan : accessSianKaan,
            reservationRequired,
            adultsOnly,
            hasAsterisk,
            activeThisWeek: Boolean(activeThisWeek),
            tempNote: tempNote.trim(),
          };
        });

        await onSaveMultiService({
          deleteIds,
          rows,
          successMessage: `Guardado ${name.trim().toUpperCase()} (${enabledKeys
            .map((k) => SERVICE_DISPLAY_LABELS[k].split(' ')[0])
            .join(' · ')})`,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo guardar el restaurante.');
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          section,
          subsection,
          mapNumber: mapNumber.trim(),
          iconType,
          name: name.trim().toUpperCase(),
          nameTag: nameTag.trim().toUpperCase(),
          subtitle: subtitle.trim(),
          schedule: schedule.trim(),
          closedDays: closedDays.trim().toUpperCase(),
          accessGOC,
          accessPyramid,
          accessSianKaan,
          reservationRequired,
          adultsOnly,
          hasAsterisk,
          activeThisWeek: Boolean(activeThisWeek),
          tempNote: tempNote.trim(),
          middleNoteLine1: middleNoteLine1.trim(),
          middleNoteLine2: middleNoteLine2.trim(),
          isSplitTier,
          tier2Label: isSplitTier ? tier2Label.trim() : '',
          tier2AccessGOC: isSplitTier ? tier2AccessGOC : undefined,
          tier2AccessPyramid: isSplitTier ? tier2AccessPyramid : undefined,
          tier2AccessSianKaan: isSplitTier ? tier2AccessSianKaan : undefined,
        },
        initialRow?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const previewScheduleText =
    section === 'RESTAURANTES'
      ? RESTAURANT_SERVICE_KEYS.filter((k) => serviceSlots[k].enabled)
          .map((k) => serviceSlots[k].schedule || DEFAULT_SERVICE_SCHEDULES[k])
          .join(' · ') || '—'
      : schedule || '10:00-18:00 H';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="venue-drawer-title"
    >
      <div className="relative w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="venue-drawer-title" className="text-base font-bold text-slate-900">
              {initialRow ? `Editar: ${initialRow.name}` : 'Nuevo Centro de Consumo'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {section === 'RESTAURANTES'
                ? 'Restaurantes · Servicios múltiples'
                : SUBSECTION_META[subsection]?.label ?? subsection}{' '}
              · Mapa #{mapNumber || '—'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de edición"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Preview Strip */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <MapCategoryIcon category={iconType} number={mapNumber || '?'} size={24} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 truncate">
                <span>{name || 'NOMBRE DEL CENTRO'}</span>
                {nameTag && <span className="text-[10px] text-slate-600">{nameTag}</span>}
                {hasAsterisk && <span className="text-amber-600">*</span>}
                {adultsOnly && <AdultsOnlyIcon size={15} />}
                {reservationRequired && <ReservationClockIcon size={15} />}
              </div>
              <div className="text-[11px] text-slate-600 truncate">
                {subtitle || middleNoteLine1 || 'Sin subtítulo'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right max-w-[170px]">
              <div className="text-[11px] font-semibold text-slate-900 tabular-nums truncate">
                {previewScheduleText}
              </div>
              {closedDays && (
                <div className="text-[10px] font-bold text-slate-600">
                  {formatClosedDays(closedDays)}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded">
              <AccessSymbol value={accessGOC} />
              <AccessSymbol value={accessPyramid} />
              <AccessSymbol value={accessSianKaan} />
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form
          id="venue-editor-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-5"
        >
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {/* Active This Week Switch (Col O) */}
          <label
            htmlFor="field-active"
            className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 transition-colors cursor-pointer"
          >
            <div>
              <span className="text-xs font-semibold text-slate-900 block">
                Activo esta semana (Columna O)
              </span>
              <span className="text-[11px] text-slate-500">
                Desactivar oculta este centro del PDF sin borrarlo de la base maestra.
              </span>
            </div>
            <input
              id="field-active"
              type="checkbox"
              checked={activeThisWeek}
              onChange={(e) => setActiveThisWeek(e.target.checked)}
              className="w-4 h-4 accent-[#141414] rounded cursor-pointer shrink-0 ml-3"
            />
          </label>

          {/* Section Selector */}
          <div className={section === 'RESTAURANTES' ? '' : 'grid grid-cols-2 gap-4'}>
            <div>
              <label htmlFor="field-section" className="block text-xs font-semibold text-slate-700 mb-1">
                Sección Principal (Col. A)
              </label>
              <select
                id="field-section"
                value={section}
                onChange={(e) => handleSectionChange(e.target.value as MainSection)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
              >
                <option value="RESTAURANTES">Restaurantes & Snacks</option>
                <option value="BEACH_CLUBS">Beach Clubs</option>
                <option value="BARES">Bares & Cafeterías</option>
              </select>
            </div>

            {section !== 'RESTAURANTES' && (
              <div>
                <label htmlFor="field-subsection" className="block text-xs font-semibold text-slate-700 mb-1">
                  Ubicación (Col. B)
                </label>
                <select
                  id="field-subsection"
                  value={subsection}
                  onChange={(e) => setSubsection(e.target.value as SubSection)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
                >
                  {SUBSECTIONS_BY_SECTION[section].map((sub) => (
                    <option key={sub} value={sub}>
                      {SUBSECTION_META[sub].label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Multi-Service Checkboxes & Independent Schedules for RESTAURANTES */}
          {section === 'RESTAURANTES' && (
            <div className="p-4 border border-slate-200 bg-slate-50/70 rounded-lg space-y-3">
              <div>
                <span className="block text-xs font-bold text-slate-900">
                  Servicios donde participa y horarios independientes
                </span>
                <span className="block text-[11px] text-slate-500">
                  Activa una o más opciones sin duplicar este restaurante en la base maestra.
                </span>
              </div>
              <div className="space-y-2.5">
                {RESTAURANT_SERVICE_KEYS.map((svcKey) => {
                  const slot = serviceSlots[svcKey];
                  return (
                    <div
                      key={svcKey}
                      className={`flex items-center justify-between gap-3 p-2.5 rounded border transition-colors ${
                        slot.enabled
                          ? 'bg-white border-slate-300'
                          : 'bg-slate-100/60 border-slate-200'
                      }`}
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-[155px]">
                        <input
                          type="checkbox"
                          checked={slot.enabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setServiceSlots((prev) => ({
                              ...prev,
                              [svcKey]: {
                                ...prev[svcKey],
                                enabled: checked,
                                schedule:
                                  prev[svcKey].schedule || DEFAULT_SERVICE_SCHEDULES[svcKey],
                              },
                            }));
                          }}
                          className="w-4 h-4 accent-[#141414] cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-slate-900">
                          {SERVICE_DISPLAY_LABELS[svcKey]}
                        </span>
                      </label>

                      <input
                        type="text"
                        disabled={!slot.enabled}
                        value={slot.schedule}
                        onChange={(e) => {
                          const val = e.target.value;
                          setServiceSlots((prev) => ({
                            ...prev,
                            [svcKey]: {
                              ...prev[svcKey],
                              schedule: val,
                            },
                          }));
                        }}
                        aria-label={`Horario para ${SERVICE_DISPLAY_LABELS[svcKey]}`}
                        placeholder={DEFAULT_SERVICE_SCHEDULES[svcKey]}
                        className="w-44 px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#141414] disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Map Number (Col C) & Category Icon (Col N) */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="field-map-number" className="block text-xs font-semibold text-slate-700 mb-1">
                No. Mapa (Col. C) *
              </label>
              <input
                id="field-map-number"
                type="text"
                value={mapNumber}
                onChange={(e) => setMapNumber(e.target.value)}
                placeholder="Ej. 5"
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="field-icon-type" className="block text-xs font-semibold text-slate-700 mb-1">
                Ícono de Categoría (Col. N)
              </label>
              <select
                id="field-icon-type"
                value={iconType}
                onChange={(e) => setIconType(e.target.value as IconCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
              >
                {(Object.keys(ICON_CATEGORY_META) as IconCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {ICON_CATEGORY_META[k].label} ({ICON_CATEGORY_META[k].shapeLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Name & Optional Tag */}
          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-2">
              <label htmlFor="field-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre del Centro (Col. D) *
              </label>
              <input
                id="field-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. LE BUFFET"
                className="w-full px-3 py-2 text-sm font-semibold uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
              />
            </div>
            <div>
              <label htmlFor="field-nametag" className="block text-xs font-semibold text-slate-700 mb-1">
                Sufijo corto
              </label>
              <input
                id="field-nametag"
                type="text"
                value={nameTag}
                onChange={(e) => setNameTag(e.target.value)}
                placeholder="Ej. FAST FOOD"
                className="w-full px-3 py-2 text-sm uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
              />
            </div>
          </div>

          {/* Subtitle / Cuisine (Col E) */}
          <div>
            <label htmlFor="field-subtitle" className="block text-xs font-semibold text-slate-700 mb-1">
              Especialidad / Descripción bilingüe (Col. E)
            </label>
            <input
              id="field-subtitle"
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ej. Cocina Mediterránea · Mediterranean Cuisine"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
            />
          </div>

          {/* Schedule (single for Beach/Bar) & Closed Days (Col G) */}
          <div className={section === 'RESTAURANTES' ? '' : 'grid grid-cols-2 gap-4'}>
            {section !== 'RESTAURANTES' && (
              <div>
                <label htmlFor="field-schedule" className="block text-xs font-semibold text-slate-700 mb-1">
                  Horario (Col. F)
                </label>
                <input
                  id="field-schedule"
                  type="text"
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value)}
                  placeholder="Ej. 18:00 - 22:30 h"
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
                />
              </div>
            )}

            <div>
              <label htmlFor="field-closed" className="block text-xs font-semibold text-slate-700 mb-1">
                Días de cierre (Col. G)
              </label>
              <input
                id="field-closed"
                type="text"
                value={closedDays}
                onChange={(e) => setClosedDays(e.target.value)}
                placeholder="Ej. LUN-MON (vacío si abre diario)"
                className="w-full px-3 py-2 text-sm uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
              />
            </div>
          </div>

          {/* Hotel Category Access (Cols K, L, M) */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Acceso por Categoría de Hotel (Columnas K, L, M)
            </span>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="access-goc" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Grand Oasis Cancún
                </label>
                <select
                  id="access-goc"
                  value={accessGOC}
                  onChange={(e) => {
                    setAccessGOC(e.target.value as AccessLevel);
                    setAccessDirty(true);
                  }}
                  className="w-full px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
                >
                  {ACCESS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="access-pyramid" className="block text-[11px] font-medium text-slate-600 mb-1">
                  The Pyramid Cancún
                </label>
                <select
                  id="access-pyramid"
                  value={accessPyramid}
                  onChange={(e) => {
                    setAccessPyramid(e.target.value as AccessLevel);
                    setAccessDirty(true);
                  }}
                  className="w-full px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
                >
                  {ACCESS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="access-sk" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Sian Ka&apos;an
                </label>
                <select
                  id="access-sk"
                  value={accessSianKaan}
                  onChange={(e) => {
                    setAccessSianKaan(e.target.value as AccessLevel);
                    setAccessDirty(true);
                  }}
                  className="w-full px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
                >
                  {ACCESS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Special Flags (Cols H, I, J) */}
          <div className="grid grid-cols-3 gap-3 pt-1">
            <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={reservationRequired}
                onChange={(e) => setReservationRequired(e.target.checked)}
                className="accent-[#141414]"
              />
              <span className="text-xs font-medium text-slate-800">Reservación (Reloj)</span>
            </label>

            <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={adultsOnly}
                onChange={(e) => setAdultsOnly(e.target.checked)}
                className="accent-[#141414]"
              />
              <span className="text-xs font-medium text-slate-800">Solo Adultos (18+)</span>
            </label>

            <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={hasAsterisk}
                onChange={(e) => setHasAsterisk(e.target.checked)}
                className="accent-[#141414]"
              />
              <span className="text-xs font-medium text-slate-800">Asterisco Socio (*)</span>
            </label>
          </div>

          {/* Beach Club Extra Fields when section === BEACH_CLUBS */}
          {section === 'BEACH_CLUBS' && (
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Opciones de Beach Club (Camas Bali / Palapas)
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bc-note1" className="block text-[11px] text-slate-600 mb-1">
                    Texto columna central (ES)
                  </label>
                  <input
                    id="bc-note1"
                    type="text"
                    value={middleNoteLine1}
                    onChange={(e) => setMiddleNoteLine1(e.target.value)}
                    placeholder="Ej. Parcelas y camas en la Playa"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label htmlFor="bc-note2" className="block text-[11px] text-slate-600 mb-1">
                    Texto columna central (EN)
                  </label>
                  <input
                    id="bc-note2"
                    type="text"
                    value={middleNoteLine2}
                    onChange={(e) => setMiddleNoteLine2(e.target.value)}
                    placeholder="Ej. Beach Bed & Lot"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSplitTier}
                  onChange={(e) => setIsSplitTier(e.target.checked)}
                  className="accent-[#141414]"
                />
                <span className="text-xs font-medium text-slate-700">
                  Mostrar segunda fila de tarifas (ej. Palapas de playa)
                </span>
              </label>

              {isSplitTier && (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={tier2Label}
                    onChange={(e) => setTier2Label(e.target.value)}
                    placeholder="Ej. Palapas de playa · Beach Palapa"
                    aria-label="Etiqueta segunda fila Beach Club"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      aria-label="Segunda tarifa Grand Oasis"
                      value={tier2AccessGOC}
                      onChange={(e) => setTier2AccessGOC(e.target.value as AccessLevel)}
                      className="px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                    >
                      {ACCESS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          GOC: {o.value}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Segunda tarifa Pyramid"
                      value={tier2AccessPyramid}
                      onChange={(e) => setTier2AccessPyramid(e.target.value as AccessLevel)}
                      className="px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                    >
                      {ACCESS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          PYR: {o.value}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Segunda tarifa Sian Ka'an"
                      value={tier2AccessSianKaan}
                      onChange={(e) => setTier2AccessSianKaan(e.target.value as AccessLevel)}
                      className="px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                    >
                      {ACCESS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          SK: {o.value}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Temporary Weekly Note (Col P) */}
          <div>
            <label htmlFor="field-tempnote" className="block text-xs font-semibold text-slate-700 mb-1">
              Nota temporal de la semana (Col. P)
            </label>
            <input
              id="field-tempnote"
              type="text"
              value={tempNote}
              onChange={(e) => setTempNote(e.target.value)}
              placeholder='Ej. "Abre el viernes 06" (dejar vacío para operación normal)'
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#141414]"
            />
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          {initialRow && onDelete ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onDelete(initialRow.id);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap"
                >
                  Confirmar eliminación
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar renglón
              </button>
            )
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#1a1a1a] bg-white border border-[#e0e0e0] hover:border-[#1a1a1a] transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="venue-editor-form"
              disabled={saving}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-white bg-[#000000] hover:bg-[#262626] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
