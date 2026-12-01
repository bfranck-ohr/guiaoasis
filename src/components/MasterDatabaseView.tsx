import React, { useMemo, useState } from 'react';
import { Edit3, Eye, EyeOff, Plus, RotateCcw, Search, UploadCloud } from 'lucide-react';
import {
  AccessLevel,
  ConsumptionRow,
  MainSection,
  SUBSECTION_META,
} from '../types/guide';
import {
  DEFAULT_SERVICE_SCHEDULES,
  groupConsolidatedVenues,
  RESTAURANT_SERVICE_KEYS,
  RestaurantServiceKey,
} from '../utils/sheetNormalizer';
import {
  AccessSymbol,
  AdultsOnlyIcon,
  HotelBadgeGOC,
  HotelBadgePyramid,
  HotelBadgeSK,
  MapCategoryIcon,
  ReservationClockIcon,
} from './GuideIcons';

interface MasterDatabaseViewProps {
  items: ConsumptionRow[];
  validityText: string;
  onQuickPatch: (id: string, patch: Partial<ConsumptionRow>) => Promise<void>;
  onBatchPatch: (ids: string[], patch: Partial<ConsumptionRow>) => Promise<void>;
  onSaveMultiService: (payload: {
    deleteIds?: string[];
    rows: Partial<ConsumptionRow>[];
    successMessage?: string;
  }) => Promise<void>;
  onOpenEditor: (row: ConsumptionRow | null) => void;
  onPushToSheets: () => void;
  onResetBaseline: () => Promise<void>;
}

const ACCESS_CYCLE: AccessLevel[] = ['✓', '$', '$✓', '✓*'];

function nextAccessValue(current: AccessLevel): AccessLevel {
  const idx = ACCESS_CYCLE.indexOf(current);
  if (idx === -1) return '✓';
  return ACCESS_CYCLE[(idx + 1) % ACCESS_CYCLE.length];
}

const SERVICE_COLUMN_LABELS: Record<RestaurantServiceKey, string> = {
  DESAYUNOS: 'Desayuno',
  ALMUERZO: 'Comida',
  CENAS: 'Cenas',
};

export const MasterDatabaseView: React.FC<MasterDatabaseViewProps> = ({
  items,
  validityText,
  onQuickPatch,
  onBatchPatch,
  onSaveMultiService,
  onOpenEditor,
  onPushToSheets,
  onResetBaseline,
}) => {
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<'ALL' | MainSection>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'HIDDEN'>('ALL');
  const [confirmReset, setConfirmReset] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);

  const consolidatedGroups = useMemo(() => groupConsolidatedVenues(items), [items]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return consolidatedGroups.filter((group) => {
      const base = group.baseRow;
      const anyActive = group.allRows.some((r) => r.activeThisWeek);

      if (sectionFilter !== 'ALL' && base.section !== sectionFilter) return false;
      if (statusFilter === 'ACTIVE' && !anyActive) return false;
      if (statusFilter === 'HIDDEN' && anyActive) return false;

      if (!q) return true;
      return (
        base.name.toLowerCase().includes(q) ||
        base.subtitle.toLowerCase().includes(q) ||
        base.mapNumber.toLowerCase().includes(q) ||
        group.allRows.some(
          (r) =>
            r.schedule.toLowerCase().includes(q) ||
            SUBSECTION_META[r.subsection].label.toLowerCase().includes(q)
        )
      );
    });
  }, [consolidatedGroups, search, sectionFilter, statusFilter]);

  const activeRowCount = useMemo(() => items.filter((i) => i.activeThisWeek).length, [items]);
  const activeGroupCount = useMemo(
    () => consolidatedGroups.filter((g) => g.allRows.some((r) => r.activeThisWeek)).length,
    [consolidatedGroups]
  );
  const hiddenGroupCount = consolidatedGroups.length - activeGroupCount;

  const showNotice = (msg: string) => {
    setInlineNotice(msg);
    setTimeout(() => {
      setInlineNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const handleToggleServiceSlot = async (
    group: ReturnType<typeof groupConsolidatedVenues>[number],
    service: RestaurantServiceKey
  ) => {
    const existingSlot = group.slots[service];
    const enabledServices = RESTAURANT_SERVICE_KEYS.filter((k) => Boolean(group.slots[k]));

    if (existingSlot) {
      if (enabledServices.length <= 1) {
        showNotice(
          `${group.baseRow.name} debe permanecer en al menos un servicio. Usa el botón de visibilidad (Col. O) para ocultarlo.`
        );
        return;
      }
      await onSaveMultiService({
        deleteIds: [existingSlot.id],
        rows: group.allRows
          .filter((r) => r.id !== existingSlot.id)
          .map((r) => ({ id: r.id, name: r.name, mapNumber: r.mapNumber })),
        successMessage: `${group.baseRow.name} quitado de ${SERVICE_COLUMN_LABELS[service]}.`,
      });
    } else {
      const b = group.baseRow;
      await onSaveMultiService({
        rows: [
          {
            section: 'RESTAURANTES',
            subsection: service,
            mapNumber: b.mapNumber,
            name: b.name,
            nameTag: b.nameTag,
            subtitle: b.subtitle,
            schedule: DEFAULT_SERVICE_SCHEDULES[service],
            closedDays: b.closedDays,
            reservationRequired: b.reservationRequired,
            adultsOnly: b.adultsOnly,
            hasAsterisk: b.hasAsterisk,
            accessGOC: b.accessGOC,
            accessPyramid: b.accessPyramid,
            accessSianKaan: b.accessSianKaan,
            iconType: b.iconType,
            activeThisWeek: true,
            tempNote: b.tempNote,
          },
        ],
        successMessage: `${group.baseRow.name} agregado a ${SERVICE_COLUMN_LABELS[service]}.`,
      });
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-5 py-6 space-y-5">
      {/* Context Header & Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1a1a1a] pb-5">
        <div>
          <span className="font-mono-tabular text-[10px] uppercase tracking-[0.15em] text-[#666666] block mb-1">
            Módulo 02 · Hoja Maestra Consolidada
          </span>
          <h1 className="text-2xl font-extrabold text-[#1a1a1a] tracking-tight">
            Base de Datos de Centros de Consumo
          </h1>
          <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] text-[#666666] mt-1.5">
            <span>Vigencia {validityText}</span>
            <span aria-hidden="true">·</span>
            <span>{consolidatedGroups.length} centros únicos</span>
            <span aria-hidden="true">·</span>
            <span>{activeRowCount} renglones publicados</span>
            <span aria-hidden="true">·</span>
            <span>
              {hiddenGroupCount} {hiddenGroupCount === 1 ? 'oculto' : 'ocultos'} temporalmente
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {confirmReset ? (
            <div className="flex items-center gap-2 bg-white border border-[#1a1a1a] px-3 py-1.5">
              <span className="text-xs text-[#1a1a1a] font-medium">¿Restaurar base original?</span>
              <button
                type="button"
                onClick={async () => {
                  await onResetBaseline();
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-[#000000] hover:bg-[#333333] whitespace-nowrap"
              >
                Sí, restaurar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs text-[#666666] hover:text-[#1a1a1a]"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1a1a1a] bg-white border border-[#e0e0e0] hover:border-[#1a1a1a] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar Base
            </button>
          )}

          <button
            type="button"
            onClick={onPushToSheets}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1a1a1a] bg-white border border-[#e0e0e0] hover:border-[#1a1a1a] transition-colors whitespace-nowrap shrink-0"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            Sobreescribir Google Sheets
          </button>

          <button
            type="button"
            onClick={() => onOpenEditor(null)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white bg-[#000000] hover:bg-[#262626] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuevo Centro
          </button>
        </div>
      </div>

      {inlineNotice && (
        <div
          role="status"
          className="px-4 py-2.5 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium"
        >
          {inlineNotice}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 border border-[#e0e0e0]">
        {/* Section Segmented Filter */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#f2f2f2]">
          {(
            [
              { id: 'ALL', label: `Todos (${consolidatedGroups.length})` },
              { id: 'RESTAURANTES', label: 'Restaurantes & Snacks' },
              { id: 'BEACH_CLUBS', label: 'Beach Clubs' },
              { id: 'BARES', label: 'Bares & Cafeterías' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                sectionFilter === tab.id
                  ? 'bg-[#000000] text-white'
                  : 'text-[#666666] hover:text-[#1a1a1a]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Active Status Filter */}
          <div className="flex items-center gap-1 p-1 bg-[#f2f2f2]">
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'ACTIVE', label: `Activos (${activeGroupCount})` },
                { id: 'HIDDEN', label: `Ocultos (${hiddenGroupCount})` },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  statusFilter === st.id
                    ? 'bg-white text-[#1a1a1a] border border-[#e0e0e0]'
                    : 'text-[#666666] hover:text-[#1a1a1a]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar restaurante, bar, #mapa..."
              aria-label="Buscar centro de consumo"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#f2f2f2] border border-[#e0e0e0] focus:bg-white focus:border-[#1a1a1a] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* High-Density Consolidated Table */}
      <div className="bg-white border border-[#e0e0e0] overflow-hidden">
        {filteredGroups.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              No se encontraron centros de consumo con los filtros actuales.
            </p>
            <p className="text-xs text-slate-500">
              Prueba ajustando la búsqueda o mostrando los centros ocultos de esta semana.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSectionFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e0e0e0] bg-[#f8f8f8] text-[10.5px] font-semibold text-[#666666]">
                  <th className="py-2.5 pl-2.5 pr-1 w-9">Col. O</th>
                  <th className="py-2.5 px-1 w-9">Mapa</th>
                  <th className="py-2.5 px-2 min-w-[148px]">Centro de Consumo</th>
                  <th className="py-2.5 px-1.5 w-[114px] min-w-[114px] border-l border-[#eaeaea]">
                    Desayuno
                  </th>
                  <th className="py-2.5 px-1.5 w-[114px] min-w-[114px] border-l border-[#eaeaea]">
                    Comida
                  </th>
                  <th className="py-2.5 px-1.5 w-[114px] min-w-[114px] border-l border-[#eaeaea]">
                    Cenas
                  </th>
                  <th className="py-2.5 px-1.5 w-[82px] min-w-[82px] border-l border-[#eaeaea]">
                    Cierre (G)
                  </th>
                  <th className="py-2.5 px-1 text-center w-11">Iconos</th>
                  <th className="py-2.5 px-0.5 text-center w-8" title="Grand Oasis Cancún (Col. K)">
                    <div className="flex justify-center">
                      <HotelBadgeGOC size={16} />
                    </div>
                  </th>
                  <th className="py-2.5 px-0.5 text-center w-8" title="The Pyramid Cancún (Col. L)">
                    <div className="flex justify-center">
                      <HotelBadgePyramid size={16} />
                    </div>
                  </th>
                  <th className="py-2.5 px-0.5 text-center w-8" title="Sian Ka'an (Col. M)">
                    <div className="flex justify-center">
                      <HotelBadgeSK size={16} />
                    </div>
                  </th>
                  <th className="py-2.5 px-1.5 w-[80px] min-w-[80px]">Nota (P)</th>
                  <th className="py-2.5 pl-1 pr-2.5 text-right w-[64px]">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredGroups.map((group) => {
                  const row = group.baseRow;
                  const allIds = group.allRows.map((r) => r.id);
                  const anyActive = group.allRows.some((r) => r.activeThisWeek);
                  const subMeta = SUBSECTION_META[row.subsection];

                  return (
                    <tr
                      key={group.key}
                      className={`hover:bg-slate-50/90 transition-colors ${
                        !anyActive ? 'opacity-55 bg-slate-50/50' : ''
                      }`}
                    >
                      {/* Col O: Active toggle across all slots */}
                      <td className="py-2 pl-2.5 pr-1 align-top">
                        <button
                          type="button"
                          onClick={() =>
                            onBatchPatch(allIds, { activeThisWeek: !anyActive })
                          }
                          aria-label={
                            anyActive
                              ? `Ocultar ${row.name} esta semana`
                              : `Activar ${row.name} esta semana`
                          }
                          title={
                            anyActive
                              ? 'Visible en guía (clic para ocultar esta semana)'
                              : 'Oculto esta semana (clic para publicar)'
                          }
                          className={`p-1.5 border transition-colors ${
                            anyActive
                              ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white hover:bg-[#333333]'
                              : 'border-[#e0e0e0] bg-white text-[#666666] hover:text-[#1a1a1a]'
                          }`}
                        >
                          {anyActive ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>

                      {/* Col C & N: Map Icon + Number */}
                      <td className="py-2 px-1 align-top">
                        <MapCategoryIcon
                          category={row.iconType}
                          number={row.mapNumber}
                          size={20}
                        />
                      </td>

                      {/* Col D & E: Name & Subtitle */}
                      <td className="py-2 px-2 min-w-[148px] max-w-[175px] align-top">
                        <div className="font-bold text-[#1a1a1a] flex items-center gap-1 truncate">
                          <span className="truncate">{row.name}</span>
                          {row.nameTag && (
                            <span className="text-[9.5px] font-bold text-[#666666] shrink-0">
                              {row.nameTag}
                            </span>
                          )}
                          {row.hasAsterisk && (
                            <span className="text-amber-600 font-extrabold shrink-0">*</span>
                          )}
                        </div>
                        {(row.subtitle || row.middleNoteLine1) && (
                          <div className="text-[10.5px] text-[#666666] truncate">
                            {row.subtitle || row.middleNoteLine1}
                          </div>
                        )}
                      </td>

                      {/* Service Columns: Desayuno | Comida | Cenas (or Ubicación + Horario Único for Beach/Bars) */}
                      {group.isMultiService ? (
                        RESTAURANT_SERVICE_KEYS.map((svcKey) => {
                          const slot = group.slots[svcKey];
                          const svcLabel = SERVICE_COLUMN_LABELS[svcKey];
                          return (
                            <td
                              key={svcKey}
                              className="py-2 px-1.5 border-l border-[#f0f0f0] align-top"
                            >
                              <div className="flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={Boolean(slot)}
                                  onChange={() => handleToggleServiceSlot(group, svcKey)}
                                  aria-label={`${row.name} en ${svcLabel}`}
                                  className="w-3.5 h-3.5 accent-[#141414] cursor-pointer shrink-0"
                                />
                                {slot ? (
                                  <input
                                    type="text"
                                    defaultValue={slot.schedule}
                                    key={`${slot.id}-sched-${slot.schedule}`}
                                    aria-label={`Horario ${svcLabel} de ${row.name}`}
                                    placeholder={DEFAULT_SERVICE_SCHEDULES[svcKey]}
                                    onBlur={(e) => {
                                      const next = e.target.value.trim();
                                      if (next !== slot.schedule) {
                                        onQuickPatch(slot.id, { schedule: next });
                                      }
                                    }}
                                    className="w-full min-w-0 px-1 py-0.5 text-[10.5px] font-mono-tabular bg-[#fafafa] border border-[#e5e5e5] hover:border-[#bdbdbd] focus:border-[#141414] focus:bg-white focus:outline-none"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleServiceSlot(group, svcKey)}
                                    className="text-[10px] text-[#999999] hover:text-[#1a1a1a] cursor-pointer truncate"
                                  >
                                    + Agregar
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })
                      ) : (
                        <td
                          colSpan={3}
                          className="py-2 px-2.5 border-l border-[#f0f0f0] align-top"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex items-center px-2 py-0.5 text-[10.5px] font-semibold bg-[#f2f2f2] text-[#333333] whitespace-nowrap shrink-0">
                              {subMeta.label}
                            </span>
                            <input
                              type="text"
                              defaultValue={row.schedule}
                              key={`${row.id}-sched-${row.schedule}`}
                              aria-label={`Horario de ${row.name}`}
                              placeholder="Según encabezado"
                              onBlur={(e) => {
                                const next = e.target.value.trim();
                                if (next !== row.schedule) {
                                  onQuickPatch(row.id, { schedule: next });
                                }
                              }}
                              className="w-full max-w-[190px] px-2 py-0.5 text-[11px] font-mono-tabular bg-[#fafafa] border border-[#e5e5e5] hover:border-[#bdbdbd] focus:border-[#141414] focus:bg-white focus:outline-none"
                            />
                          </div>
                        </td>
                      )}

                      {/* Col G: Inline Editable Closed Days (synced across group) */}
                      <td className="py-2 px-1.5 border-l border-[#f0f0f0] align-top">
                        <input
                          type="text"
                          defaultValue={row.closedDays}
                          key={`${group.key}-closed-${row.closedDays}`}
                          aria-label={`Días de cierre de ${row.name}`}
                          placeholder="Abierto"
                          onBlur={(e) => {
                            const next = e.target.value.trim().toUpperCase();
                            if (next !== row.closedDays) {
                              onBatchPatch(allIds, { closedDays: next });
                            }
                          }}
                          className="w-full px-1 py-0.5 text-[11px] uppercase placeholder:normal-case bg-transparent border border-transparent hover:border-slate-200 focus:border-[#141414] focus:bg-white rounded focus:outline-none"
                        />
                      </td>

                      {/* Flags H, I */}
                      <td className="py-2 px-1 text-center align-top">
                        <div className="inline-flex items-center justify-center gap-1 pt-0.5">
                          {row.adultsOnly && <AdultsOnlyIcon size={14} />}
                          {row.reservationRequired && <ReservationClockIcon size={14} />}
                          {!row.adultsOnly && !row.reservationRequired && (
                            <span className="text-slate-300">—</span>
                          )}
                        </div>
                      </td>

                      {/* Col K: GOC Access Click-to-Cycle */}
                      <td className="py-2 px-0.5 text-center align-top">
                        <button
                          type="button"
                          onClick={() =>
                            onBatchPatch(allIds, {
                              accessGOC: nextAccessValue(row.accessGOC),
                            })
                          }
                          aria-label={`Cambiar acceso Grand Oasis de ${row.name} (actual ${row.accessGOC})`}
                          className="p-0.5 rounded hover:bg-slate-100 inline-flex items-center justify-center"
                        >
                          <AccessSymbol value={row.accessGOC} />
                        </button>
                      </td>

                      {/* Col L: Pyramid Access Click-to-Cycle */}
                      <td className="py-2 px-0.5 text-center align-top">
                        <button
                          type="button"
                          onClick={() =>
                            onBatchPatch(allIds, {
                              accessPyramid: nextAccessValue(row.accessPyramid),
                            })
                          }
                          aria-label={`Cambiar acceso Pyramid de ${row.name} (actual ${row.accessPyramid})`}
                          className="p-0.5 rounded hover:bg-slate-100 inline-flex items-center justify-center"
                        >
                          <AccessSymbol value={row.accessPyramid} />
                        </button>
                      </td>

                      {/* Col M: SK Access Click-to-Cycle */}
                      <td className="py-2 px-0.5 text-center align-top">
                        <button
                          type="button"
                          onClick={() =>
                            onBatchPatch(allIds, {
                              accessSianKaan: nextAccessValue(row.accessSianKaan),
                            })
                          }
                          aria-label={`Cambiar acceso Sian Ka'an de ${row.name} (actual ${row.accessSianKaan})`}
                          className="p-0.5 rounded hover:bg-slate-100 inline-flex items-center justify-center"
                        >
                          <AccessSymbol value={row.accessSianKaan} />
                        </button>
                      </td>

                      {/* Col P: Inline Editable Temp Note */}
                      <td className="py-2 px-1.5 align-top">
                        <input
                          type="text"
                          defaultValue={row.tempNote}
                          key={`${group.key}-note-${row.tempNote}`}
                          aria-label={`Nota temporal de ${row.name}`}
                          placeholder="Sin aviso"
                          onBlur={(e) => {
                            const next = e.target.value.trim();
                            if (next !== row.tempNote) {
                              onBatchPatch(allIds, { tempNote: next });
                            }
                          }}
                          className="w-full px-1 py-0.5 text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-[#141414] focus:bg-white rounded focus:outline-none"
                        />
                      </td>

                      {/* Open Drawer Button */}
                      <td className="py-2 pl-1 pr-2.5 text-right align-top">
                        <button
                          type="button"
                          onClick={() => onOpenEditor(row)}
                          aria-label={`Editar detalles completos de ${row.name}`}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                        >
                          <Edit3 className="w-3 h-3" />
                          Editar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
