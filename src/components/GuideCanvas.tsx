import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { ConsumptionRow, FixedTexts } from '../types/guide';
import { formatClosedDays, groupActiveGuideRows } from '../utils/sheetNormalizer';
import {
  AccessSymbol,
  AdultsOnlyIcon,
  BeachUmbrellaHeaderIcon,
  CocktailHeaderIcon,
  ExtraCostMiniIcon,
  HotelBadgeGOC,
  HotelBadgePyramid,
  HotelBadgeSK,
  HotelCategoryHeaderBox,
  MapCategoryIcon,
  MapPinWithLabel,
  PilatesActivityIcon,
  ReservationClockIcon,
  RestaurantPlateIcon,
  WellnessHeaderCrystalIcon,
  YogaActivityIcon,
} from './GuideIcons';
import { OasisAppBlock } from './OasisAppBlock';

interface GuideCanvasProps {
  items: ConsumptionRow[];
  fixedTexts: FixedTexts;
  interactive?: boolean;
  selectedRowId?: string | null;
  onSelectRow?: (row: ConsumptionRow) => void;
  onEditFixedTexts?: () => void;
}

/**
 * Exact 11in x 8.5in (1100px x 850px) US Letter Landscape Illustrator Reproduction.
 * Uses deterministic inline hex styling so both screen preview, @media print, and
 * high-DPI PDF export match the Illustrator design 1:1.
 */
export const GuideCanvas: React.FC<GuideCanvasProps> = ({
  items,
  fixedTexts,
  interactive = true,
  selectedRowId,
  onSelectRow,
  onEditFixedTexts,
}) => {
  const grouped = useMemo(() => groupActiveGuideRows(items), [items]);
  const [qrSvgMarkup, setQrSvgMarkup] = useState<string>('');

  useEffect(() => {
    let mounted = true;
    const url = fixedTexts.appQrUrl?.trim() || 'https://oasishoteles.com/es/oasis-app';
    QRCode.toString(url, {
      type: 'svg',
      margin: 0,
      color: { dark: '#111111', light: '#FFFFFF' },
    })
      .then((svg) => {
        const responsiveSvg = svg.replace(
          '<svg ',
          '<svg style="width:100%;height:100%;display:block;" '
        );
        if (mounted) setQrSvgMarkup(responsiveSvg);
      })
      .catch(() => {
        if (mounted) setQrSvgMarkup('');
      });
    return () => {
      mounted = false;
    };
  }, [fixedTexts.appQrUrl]);

  const renderRestaurantRow = (
    row: ConsumptionRow,
    index: number,
    stripeColor: string
  ) => {
    const isSelected = selectedRowId === row.id;
    const bg = index % 2 === 0 ? stripeColor : '#FFFFFF';
    const closedFormatted = formatClosedDays(row.closedDays);

    return (
      <div
        key={row.id}
        onClick={interactive && onSelectRow ? () => onSelectRow(row) : undefined}
        role={interactive && onSelectRow ? 'button' : undefined}
        tabIndex={interactive && onSelectRow ? 0 : undefined}
        aria-label={interactive ? `Editar ${row.name} (${row.subsection})` : undefined}
        onKeyDown={
          interactive && onSelectRow
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectRow(row);
                }
              }
            : undefined
        }
        style={{
          display: 'grid',
          gridTemplateColumns: '23px minmax(0, 1fr) auto 101px 75px',
          alignItems: 'center',
          columnGap: '4px',
          backgroundColor: isSelected ? '#FEF3C7' : bg,
          padding: row.subtitle || closedFormatted ? '1.3px 0px 1.3px 5px' : '2.0px 0px 2.0px 5px',
          minHeight: row.subtitle || closedFormatted ? '19.1px' : '16.5px',
          flex: '1 1 auto',
          cursor: interactive && onSelectRow ? 'pointer' : 'default',
          outline: isSelected ? '1.5px solid #D97706' : 'none',
          transition: 'background-color 120ms ease',
        }}
        className={interactive ? 'hover:brightness-95' : ''}
      >
        {/* Map Number & Shape */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <MapCategoryIcon category={row.iconType} number={row.mapNumber} size={16} />
        </div>

        {/* Name & Cuisine Subtitle */}
        <div style={{ minWidth: 0, lineHeight: 1.08 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '3px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            <span
              style={{
                fontSize: '8.7px',
                fontWeight: 800,
                color: '#22254A',
                letterSpacing: '0.01em',
              }}
            >
              {row.name}
            </span>
            {row.nameTag && (
              <span
                style={{
                  fontSize: '6.8px',
                  fontWeight: 800,
                  color: '#22254A',
                  letterSpacing: '0.02em',
                }}
              >
                {row.nameTag}
              </span>
            )}
            {row.hasAsterisk && (
              <span style={{ fontSize: '9.5px', fontWeight: 800, color: '#E07A22', lineHeight: 0.8 }}>
                *
              </span>
            )}
            {row.tempNote && (
              <span
                style={{
                  fontSize: '6.3px',
                  fontWeight: 700,
                  color: '#B45309',
                  marginLeft: '3px',
                }}
              >
                · {row.tempNote}
              </span>
            )}
          </div>
          {row.subtitle && (
            <div
              style={{
                fontSize: '6.8px',
                fontWeight: 600,
                color: '#2E325C',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {row.subtitle}
            </div>
          )}
        </div>

        {/* Badges (18+, Clock) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '3px', paddingRight: '2px' }}>
          {row.adultsOnly && <AdultsOnlyIcon size={13.5} />}
          {row.reservationRequired && <ReservationClockIcon size={13.5} />}
        </div>

        {/* Schedule & Closed Days */}
        <div style={{ lineHeight: 1.08 }}>
          {row.schedule && (
            <div
              style={{
                fontSize: '7.6px',
                fontWeight: 700,
                color: '#18181B',
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              }}
            >
              {row.schedule}
            </div>
          )}
          {closedFormatted && (
            <div
              style={{
                fontSize: '5.8px',
                fontWeight: 800,
                color: '#232329',
                letterSpacing: '0.01em',
                whiteSpace: 'nowrap',
              }}
            >
              {closedFormatted}
            </div>
          )}
        </div>

        {/* 3 Hotel Access Columns: GOC | Pyramid | SK */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 25px)',
            alignItems: 'center',
            justifyItems: 'center',
          }}
        >
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              borderRight: '0.5px solid #D4D4D8',
            }}
          >
            <AccessSymbol value={row.accessGOC} compact />
          </div>
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              borderRight: '0.5px solid #D4D4D8',
            }}
          >
            <AccessSymbol value={row.accessPyramid} compact />
          </div>
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            <AccessSymbol value={row.accessSianKaan} compact />
          </div>
        </div>
      </div>
    );
  };

  const renderBarRow = (row: ConsumptionRow, index: number) => {
    const isSelected = selectedRowId === row.id;
    const bg = index % 2 === 0 ? '#FFFFFF' : '#EDEDEE';
    const closedFormatted = formatClosedDays(row.closedDays);

    return (
      <div
        key={row.id}
        onClick={interactive && onSelectRow ? () => onSelectRow(row) : undefined}
        role={interactive && onSelectRow ? 'button' : undefined}
        tabIndex={interactive && onSelectRow ? 0 : undefined}
        aria-label={interactive ? `Editar ${row.name} (${row.subsection})` : undefined}
        onKeyDown={
          interactive && onSelectRow
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectRow(row);
                }
              }
            : undefined
        }
        style={{
          display: 'grid',
          gridTemplateColumns: '23px minmax(0, 1fr) auto 105px 75px',
          alignItems: 'center',
          columnGap: '5px',
          backgroundColor: isSelected ? '#FEF3C7' : bg,
          padding: '2.2px 0px 2.2px 6px',
          minHeight: '22.8px',
          borderBottom: '0.5px solid #E4E4E7',
          cursor: interactive && onSelectRow ? 'pointer' : 'default',
          outline: isSelected ? '1.5px solid #D97706' : 'none',
        }}
        className={interactive ? 'hover:brightness-95' : ''}
      >
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <MapCategoryIcon category={row.iconType} number={row.mapNumber} size={16} />
        </div>

        <div style={{ minWidth: 0, lineHeight: 1.1 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px', whiteSpace: 'nowrap' }}>
            <span
              style={{
                fontSize: '8.8px',
                fontWeight: 800,
                color: '#22254A',
                letterSpacing: '0.015em',
              }}
            >
              {row.name}
            </span>
            {row.hasAsterisk && (
              <span style={{ fontSize: '9.6px', fontWeight: 800, color: '#E07A22', lineHeight: 0.8 }}>
                *
              </span>
            )}
            {row.tempNote && (
              <span style={{ fontSize: '6.3px', fontWeight: 700, color: '#B45309' }}>
                · {row.tempNote}
              </span>
            )}
          </div>
          {row.subtitle && (
            <div style={{ fontSize: '6.6px', fontWeight: 600, color: '#2E325C' }}>{row.subtitle}</div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '3px', paddingRight: '4px' }}>
          {row.adultsOnly && <AdultsOnlyIcon size={14} />}
          {row.reservationRequired && <ReservationClockIcon size={14} />}
        </div>

        <div
          style={{
            lineHeight: 1.08,
            borderLeft: '0.6px solid #D4D4D8',
            paddingLeft: '7px',
          }}
        >
          {row.schedule && (
            <div
              style={{
                fontSize: '7.8px',
                fontWeight: 700,
                color: '#18181B',
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              }}
            >
              {row.schedule}
            </div>
          )}
          {closedFormatted && (
            <div style={{ fontSize: '6.0px', fontWeight: 800, color: '#18181B', whiteSpace: 'nowrap' }}>
              {closedFormatted}
            </div>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 25px)',
            alignItems: 'center',
            justifyItems: 'center',
          }}
        >
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              borderRight: '0.5px solid #D4D4D8',
            }}
          >
            <AccessSymbol value={row.accessGOC} />
          </div>
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              borderRight: '0.5px solid #D4D4D8',
            }}
          >
            <AccessSymbol value={row.accessPyramid} />
          </div>
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            <AccessSymbol value={row.accessSianKaan} />
          </div>
        </div>
      </div>
    );
  };

  const renderBeachClubRow = (row: ConsumptionRow, index: number) => {
    const isSelected = selectedRowId === row.id;
    const bg = index % 2 === 0 ? '#ECF6EC' : '#FFFFFF';
    const hasBadges = Boolean(row.adultsOnly || row.reservationRequired);
    const hasSchedule = Boolean(row.schedule);
    const closedFormatted = formatClosedDays(row.closedDays);

    if (row.isSplitTier) {
      return (
        <div
          key={row.id}
          onClick={interactive && onSelectRow ? () => onSelectRow(row) : undefined}
          role={interactive && onSelectRow ? 'button' : undefined}
          tabIndex={interactive && onSelectRow ? 0 : undefined}
          aria-label={interactive ? `Editar ${row.name}` : undefined}
          style={{
            display: 'grid',
            gridTemplateColumns: '23px 111px minmax(0, 1fr) 31px 99px 75px',
            alignItems: 'center',
            columnGap: '4px',
            backgroundColor: isSelected ? '#FEF3C7' : bg,
            padding: '2.5px 0px 2.5px 5px',
            borderBottom: '0.5px solid #D1E7D1',
            flex: '1 1 auto',
            cursor: interactive && onSelectRow ? 'pointer' : 'default',
            outline: isSelected ? '1.5px solid #D97706' : 'none',
          }}
          className={interactive ? 'hover:brightness-95' : ''}
        >
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <MapCategoryIcon category={row.iconType} number={row.mapNumber} size={16} />
          </div>

          <div
            style={{
              fontSize: '8.3px',
              fontWeight: 800,
              color: '#22254A',
              lineHeight: 1.15,
              whiteSpace: 'nowrap',
            }}
          >
            {row.name}
            {row.hasAsterisk && (
              <span style={{ color: '#E07A22', marginLeft: '2px', fontSize: '9.5px' }}>*</span>
            )}
          </div>

          <div
            style={{
              gridColumn: !hasBadges && !hasSchedule ? '3 / 6' : undefined,
              display: 'flex',
              flexDirection: 'column',
              gap: '2.5px',
              minWidth: 0,
            }}
          >
            <div
              style={{
                fontSize: '6.7px',
                fontWeight: 700,
                color: '#22254A',
                borderBottom: '0.5px solid #C6DFC6',
                paddingBottom: '2px',
              }}
            >
              {row.subtitle}
            </div>
            <div style={{ fontSize: '6.7px', fontWeight: 700, color: '#22254A' }}>
              {row.tier2Label}
            </div>
          </div>

          {(hasBadges || hasSchedule) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '3px',
                paddingRight: '2px',
              }}
            >
              {row.adultsOnly && <AdultsOnlyIcon size={13.5} />}
              {row.reservationRequired && <ReservationClockIcon size={13.5} />}
            </div>
          )}

          {(hasBadges || hasSchedule) && (
            <div style={{ lineHeight: 1.08 }}>
              {row.schedule && (
                <div
                  style={{
                    fontSize: '7.6px',
                    fontWeight: 700,
                    color: '#18181B',
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {row.schedule}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 25px)',
                justifyItems: 'center',
                borderBottom: '0.5px solid #C6DFC6',
                paddingBottom: '1.5px',
              }}
            >
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'center',
                  borderRight: '0.5px solid #D4D4D8',
                }}
              >
                <AccessSymbol value={row.accessGOC} compact />
              </div>
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'center',
                  borderRight: '0.5px solid #D4D4D8',
                }}
              >
                <AccessSymbol value={row.accessPyramid} compact />
              </div>
              <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
                <AccessSymbol value={row.accessSianKaan} compact />
              </div>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 25px)',
                justifyItems: 'center',
              }}
            >
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'center',
                  borderRight: '0.5px solid #D4D4D8',
                }}
              >
                <AccessSymbol value={row.tier2AccessGOC || '$'} compact />
              </div>
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'center',
                  borderRight: '0.5px solid #D4D4D8',
                }}
              >
                <AccessSymbol value={row.tier2AccessPyramid || '$'} compact />
              </div>
              <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
                <AccessSymbol value={row.tier2AccessSianKaan || '$'} compact />
              </div>
            </div>
          </div>
        </div>
      );
    }

    const descriptiveLines = [row.subtitle, row.middleNoteLine1, row.middleNoteLine2].filter(
      (line): line is string => Boolean(line && line.trim())
    );

    return (
      <div
        key={row.id}
        onClick={interactive && onSelectRow ? () => onSelectRow(row) : undefined}
        role={interactive && onSelectRow ? 'button' : undefined}
        tabIndex={interactive && onSelectRow ? 0 : undefined}
        aria-label={interactive ? `Editar ${row.name}` : undefined}
        style={{
          display: 'grid',
          gridTemplateColumns: '23px 111px minmax(0, 1fr) 31px 99px 75px',
          alignItems: 'center',
          columnGap: '4px',
          backgroundColor: isSelected ? '#FEF3C7' : bg,
          padding: '2.2px 0px 2.2px 5px',
          minHeight: '23px',
          flex: '1 1 auto',
          borderBottom: '0.5px solid #D1E7D1',
          cursor: interactive && onSelectRow ? 'pointer' : 'default',
          outline: isSelected ? '1.5px solid #D97706' : 'none',
        }}
        className={interactive ? 'hover:brightness-95' : ''}
      >
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <MapCategoryIcon category={row.iconType} number={row.mapNumber} size={16} />
        </div>

        <div style={{ minWidth: 0, lineHeight: 1.08 }}>
          <div style={{ fontSize: '8.3px', fontWeight: 800, color: '#22254A', whiteSpace: 'nowrap' }}>
            {row.name}
            {row.hasAsterisk && (
              <span style={{ color: '#E07A22', marginLeft: '2px', fontSize: '9.5px' }}>*</span>
            )}
          </div>
          {row.tempNote && (
            <div style={{ fontSize: '6.3px', fontWeight: 700, color: '#B45309' }}>
              · {row.tempNote}
            </div>
          )}
        </div>

        {/* Col 3: Descriptive text aligned across ALL Beach Clubs & Terraza Pool rows */}
        <div
          style={{
            gridColumn: !hasBadges && !hasSchedule && !closedFormatted ? '3 / 6' : undefined,
            minWidth: 0,
            lineHeight: 1.12,
          }}
        >
          {descriptiveLines.map((line, lineIdx) => {
            const isLast = lineIdx === descriptiveLines.length - 1;
            return (
              <div
                key={lineIdx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '6.5px',
                  fontWeight: 700,
                  color: '#22254A',
                  flexWrap: 'wrap',
                }}
              >
                <span>{line}</span>
                {isLast && row.hasInlineExtraCostBadge && <ExtraCostMiniIcon size={10} />}
              </div>
            );
          })}
        </div>

        {/* Col 4: Badges (18+, Clock) aligned with Restaurants above */}
        {(hasBadges || hasSchedule || closedFormatted) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '3px',
              paddingRight: '2px',
            }}
          >
            {row.adultsOnly && <AdultsOnlyIcon size={13.5} />}
            {row.reservationRequired && <ReservationClockIcon size={13.5} />}
          </div>
        )}

        {/* Col 5: Schedule aligned with Restaurants above */}
        {(hasBadges || hasSchedule || closedFormatted) && (
          <div style={{ lineHeight: 1.08 }}>
            {row.schedule && (
              <div
                style={{
                  fontSize: '7.6px',
                  fontWeight: 700,
                  color: '#18181B',
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.schedule}
              </div>
            )}
            {closedFormatted && (
              <div style={{ fontSize: '5.8px', fontWeight: 800, color: '#232329', whiteSpace: 'nowrap' }}>
                {closedFormatted}
              </div>
            )}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 25px)',
            alignItems: 'center',
            justifyItems: 'center',
          }}
        >
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              borderRight: '0.5px solid #D4D4D8',
            }}
          >
            <AccessSymbol value={row.accessGOC} compact />
          </div>
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              borderRight: '0.5px solid #D4D4D8',
            }}
          >
            <AccessSymbol value={row.accessPyramid} compact />
          </div>
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            <AccessSymbol value={row.accessSianKaan} compact />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      id="oasis-guide-sheet"
      data-testid="oasis-guide-sheet"
      style={{
        position: 'relative',
        width: '1056px',
        height: '816px',
        backgroundColor: '#FFFFFF',
        color: '#18181B',
        padding: '30px 36px',
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '1067px',
          height: '822px',
          flexShrink: 0,
          display: 'grid',
          gridTemplateColumns: '520px 520px',
          columnGap: '27px',
          alignItems: 'stretch',
          transform: 'scale(0.92)',
          transformOrigin: 'center center',
        }}
      >
      {/* =====================================================================
          COLUMN 1 (LEFT): RESTAURANTES + BEACH CLUBS + FOOTNOTES
          ===================================================================== */}
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        {/* 1A. RESTAURANTES HEADER */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            marginBottom: '2px',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: '#2E2956',
              color: '#FFFFFF',
              padding: '4px 26px 4px 8px',
              clipPath: 'polygon(0 0, 100% 0, 92% 100%, 0% 100%)',
              minWidth: '258px',
            }}
          >
            <RestaurantPlateIcon />
            <MapPinWithLabel />
            <span
              style={{
                fontFamily: "'Montserrat', sans-serif",
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.03em',
                whiteSpace: 'nowrap',
              }}
            >
              RESTAURANTES <span style={{ fontWeight: 500, opacity: 0.85 }}>|</span>{' '}
              <span style={{ fontStyle: 'italic', fontWeight: 700 }}>RESTAURANTS</span>
            </span>
          </div>

          <HotelCategoryHeaderBox compact />
        </div>

        {/* 1B. RESTAURANTES BODY */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flexGrow: Math.max(1, grouped.desayunos.length + grouped.almuerzo.length + grouped.cenas.length),
            flexShrink: 1,
            flexBasis: 'auto',
            minHeight: 0,
            borderTop: '1.5px solid #2E2956',
            borderBottom: '1.5px solid #4C286E',
          }}
        >
          {/* DESAYUNOS | BREAKFAST */}
          {grouped.desayunos.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '23px minmax(0, 1fr)',
                flexGrow: grouped.desayunos.length,
                borderBottom: '1.5px solid #00A887',
              }}
            >
              <div
                style={{
                  backgroundColor: '#E6552B',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Montserrat', sans-serif",
                    transform: 'rotate(-90deg)',
                    whiteSpace: 'nowrap',
                    textAlign: 'center',
                    lineHeight: 0.94,
                    fontSize: '9.5px',
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                  }}
                >
                  <div>DESAYUNOS</div>
                  <div style={{ fontSize: '8.6px', fontWeight: 700 }}>BREAKFAST</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                {grouped.desayunos.map((r, idx) => renderRestaurantRow(r, idx, '#FBECE6'))}
              </div>
            </div>
          )}

          {/* ALMUERZO · LUNCH */}
          {grouped.almuerzo.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '23px minmax(0, 1fr)',
                flexGrow: grouped.almuerzo.length,
                borderBottom: '1.5px solid #4C286E',
              }}
            >
              <div
                style={{
                  backgroundColor: '#00A887',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Montserrat', sans-serif",
                    transform: 'rotate(-90deg)',
                    whiteSpace: 'nowrap',
                    fontSize: '10.4px',
                    fontWeight: 700,
                    letterSpacing: '0.07em',
                  }}
                >
                  ALMUERZO · LUNCH
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                {grouped.almuerzo.map((r, idx) => renderRestaurantRow(r, idx, '#EAF6F3'))}
              </div>
            </div>
          )}

          {/* CENAS · DINNER */}
          {grouped.cenas.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '23px minmax(0, 1fr)',
                flexGrow: grouped.cenas.length,
              }}
            >
              <div
                style={{
                  backgroundColor: '#4C286E',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Montserrat', sans-serif",
                    transform: 'rotate(-90deg)',
                    whiteSpace: 'nowrap',
                    fontSize: '10.6px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                  }}
                >
                  CENAS · DINNER
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                {grouped.cenas.map((r, idx) => renderRestaurantRow(r, idx, '#EFEBF5'))}
              </div>
            </div>
          )}
        </div>

        {/* 1C. BEACH CLUBS SECTION */}
        <div
          style={{
            marginTop: '10px',
            display: 'flex',
            flexDirection: 'column',
            flexGrow: Math.max(1, grouped.beachClubsAllDay.length + grouped.beachClubsTerraza.length + 1),
            flexShrink: 1,
            flexBasis: 'auto',
            minHeight: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              marginBottom: '2px',
              flexShrink: 0,
            }}
          >
            <div
              onClick={interactive && onEditFixedTexts ? onEditFixedTexts : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: '#116835',
                color: '#FFFFFF',
                padding: '4px 26px 4px 8px',
                clipPath: 'polygon(0 0, 100% 0, 92% 100%, 0% 100%)',
                minWidth: '250px',
                cursor: interactive && onEditFixedTexts ? 'pointer' : 'default',
              }}
            >
              <BeachUmbrellaHeaderIcon />
              <MapPinWithLabel />
              <span
                style={{
                  fontFamily: "'Montserrat', sans-serif",
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.03em',
                  whiteSpace: 'nowrap',
                }}
              >
                BEACH CLUBS ▸ {fixedTexts.beachClubsHeaderHours}
              </span>
            </div>

            <HotelCategoryHeaderBox compact />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '23px minmax(0, 1fr)',
              flex: '1 1 auto',
              borderTop: '1.5px solid #116835',
              borderBottom: '1.5px solid #116835',
            }}
          >
            <div
              style={{
                backgroundColor: '#47B649',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  fontFamily: "'Montserrat', sans-serif",
                  transform: 'rotate(-90deg)',
                  whiteSpace: 'nowrap',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                }}
              >
                ALL DAY
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              {grouped.beachClubsAllDay.map((r, idx) => renderBeachClubRow(r, idx))}

              {grouped.beachClubsTerraza.length > 0 && (
                <>
                  <div
                    style={{
                      borderTop: '1.2px dashed #47B649',
                      padding: '2px 6px 1px 6px',
                      fontFamily: "'Montserrat', sans-serif",
                      fontSize: '6.8px',
                      fontWeight: 700,
                      color: '#116835',
                      letterSpacing: '0.04em',
                      flexShrink: 0,
                    }}
                  >
                    TERRAZA POOL
                  </div>
                  {grouped.beachClubsTerraza.map((r, idx) => renderBeachClubRow(r, idx + 1))}
                </>
              )}
            </div>
          </div>
        </div>

        {/* 1D. LEFT FOOTNOTES */}
        <div
          onClick={interactive && onEditFixedTexts ? onEditFixedTexts : undefined}
          style={{
            marginTop: '8px',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            cursor: interactive && onEditFixedTexts ? 'pointer' : 'default',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
            <div style={{ marginTop: '1px' }}>
              <ReservationClockIcon size={14} />
            </div>
            <div style={{ fontSize: '6.6px', lineHeight: 1.25, color: '#18181B' }}>
              <div style={{ fontWeight: 700 }}>{fixedTexts.reservationFootnoteEs}</div>
              <div style={{ fontWeight: 600 }}>{fixedTexts.reservationFootnoteEn}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '5px', paddingLeft: '3px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: '#18181B',
                lineHeight: 0.9,
                marginTop: '1px',
              }}
            >
              *
            </span>
            <div style={{ fontSize: '6.3px', lineHeight: 1.24, color: '#18181B' }}>
              <div style={{ fontWeight: 700 }}>{fixedTexts.asteriskFootnoteEs}</div>
              <div style={{ fontWeight: 600 }}>{fixedTexts.asteriskFootnoteEn}</div>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          COLUMN 2 (RIGHT): BARES + EL MIRADOR GAZEBO + OASIS APP QR + LEGEND
          ===================================================================== */}
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        {/* 2A. BARES HEADER */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            marginBottom: '2px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: '#00A88F',
              color: '#FFFFFF',
              padding: '4px 32px 4px 8px',
              clipPath: 'polygon(0 0, 100% 0, 91% 100%, 0% 100%)',
              minWidth: '215px',
            }}
          >
            <CocktailHeaderIcon />
            <MapPinWithLabel />
            <span
              style={{
                fontFamily: "'Montserrat', sans-serif",
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.03em',
                whiteSpace: 'nowrap',
              }}
            >
              BARES <span style={{ fontWeight: 500, opacity: 0.85 }}>|</span>{' '}
              <span style={{ fontStyle: 'italic', fontWeight: 700 }}>BARS</span>
            </span>
          </div>

          <HotelCategoryHeaderBox compact />
        </div>

        {/* 2B. BARES BODY */}
        <div style={{ borderTop: '1.5px solid #00A88F', borderBottom: '1.5px solid #18181B' }}>
          {/* PALMAR 1 - PLAYA 1 */}
          {grouped.baresPalmar1.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '23px minmax(0, 1fr)',
                borderBottom: '1.5px solid #0097A7',
              }}
            >
              <div
                style={{
                  backgroundColor: '#F39A27',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Montserrat', sans-serif",
                    transform: 'rotate(-90deg)',
                    whiteSpace: 'nowrap',
                    fontSize: '10.2px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                  }}
                >
                  PALMAR 1 - PLAYA 1
                </div>
              </div>
              <div>{grouped.baresPalmar1.map((r, idx) => renderBarRow(r, idx))}</div>
            </div>
          )}

          {/* PALMAR 2 - PLAYA 2 */}
          {grouped.baresPalmar2.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '23px minmax(0, 1fr)',
                borderBottom: '1.5px solid #18181B',
              }}
            >
              <div
                style={{
                  backgroundColor: '#0097A7',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Montserrat', sans-serif",
                    transform: 'rotate(-90deg)',
                    whiteSpace: 'nowrap',
                    fontSize: '8.2px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                  }}
                >
                  PALMAR 2 - PLAYA 2
                </div>
              </div>
              <div>{grouped.baresPalmar2.map((r, idx) => renderBarRow(r, idx))}</div>
            </div>
          )}

          {/* THE PYRAMID */}
          {grouped.baresPyramid.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '23px minmax(0, 1fr)',
              }}
            >
              <div
                style={{
                  backgroundColor: '#1A1A1A',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Montserrat', sans-serif",
                    transform: 'rotate(-90deg)',
                    whiteSpace: 'nowrap',
                    fontSize: '10.4px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                  }}
                >
                  THE PYRAMID
                </div>
              </div>
              <div>{grouped.baresPyramid.map((r, idx) => renderBarRow(r, idx))}</div>
            </div>
          )}
        </div>

        {/* BOTTOM BLOCK ALIGNED FLUSH WITH LEFT-COLUMN FOOTNOTES */}
        <div style={{ marginTop: 'auto', paddingTop: '12px', flexShrink: 0 }}>
        {/* 2C. WELLNESS (EL MIRADOR) + OASIS APP QR + VALIDITY RIBBON */}
        <div
          onClick={interactive && onEditFixedTexts ? onEditFixedTexts : undefined}
          style={{
            display: 'grid',
            gridTemplateColumns: '266px minmax(0, 1fr)',
            columnGap: '14px',
            alignItems: 'end',
            cursor: interactive && onEditFixedTexts ? 'pointer' : 'default',
          }}
        >
          {/* Left: EL MIRADOR TERRAZA GAZEBO */}
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: '#00ACC1',
                color: '#FFFFFF',
                padding: '3.5px 20px 3.5px 14px',
                clipPath: 'polygon(0 0, 100% 0, 92% 100%, 0% 100%)',
                minWidth: '175px',
              }}
            >
              <WellnessHeaderCrystalIcon size={16.5} />
              <div style={{ fontFamily: "'Montserrat', sans-serif", lineHeight: 1.05 }}>
                <div style={{ fontSize: '11px', lineHeight: '11.61px', fontWeight: 700, letterSpacing: '0.03em' }}>
                  {fixedTexts.gazeboTitleLine1}
                </div>
                <div style={{ fontSize: '7.2px', fontWeight: 700, letterSpacing: '0.02em' }}>
                  {fixedTexts.gazeboTitleLine2}
                </div>
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#2A2656',
                color: '#FFFFFF',
                borderTopRightRadius: '18px',
                padding: '8px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              {/* Yoga Row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '22px 98px minmax(0, 1fr)',
                  alignItems: 'center',
                  columnGap: '8px',
                  borderBottom: '0.6px solid rgba(255,255,255,0.22)',
                  paddingBottom: '5px',
                }}
              >
                <YogaActivityIcon size={20} />
                <div style={{ fontSize: '9.4px', fontWeight: 800, whiteSpace: 'nowrap' }}>
                  {fixedTexts.yogaLabel}
                </div>
                <div style={{ fontSize: '7.1px', lineHeight: 1.15 }}>
                  <div style={{ fontWeight: 700, fontSize: '8.1px', lineHeight: '17px' }}>{fixedTexts.yogaDaysEs}</div>
                  <div style={{ fontStyle: 'italic', opacity: 0.92, fontSize: '8.1px', lineHeight: '8.165px' }}>{fixedTexts.yogaDaysEn}</div>
                </div>
              </div>

              {/* Pilates Row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '22px 98px minmax(0, 1fr)',
                  alignItems: 'center',
                  columnGap: '8px',
                }}
              >
                <PilatesActivityIcon size={20} />
                <div style={{ fontSize: '9.4px', fontWeight: 800, whiteSpace: 'nowrap' }}>
                  {fixedTexts.pilatesLabel}
                </div>
                <div style={{ fontSize: '7.1px', lineHeight: 1.15 }}>
                  <div style={{ fontWeight: 700, fontSize: '8.1px', lineHeight: '17.165px' }}>{fixedTexts.pilatesDaysEs}</div>
                  <div style={{ fontStyle: 'italic', opacity: 0.92, fontSize: '8.1px' }}>{fixedTexts.pilatesDaysEn}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: OASIS APP (official app oasis 2.svg) + VALIDITY */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px' }}>
            <OasisAppBlock
              width={220}
              ctaText={fixedTexts.appDownloadCta}
              customQrSvg={
                fixedTexts.appQrUrl?.trim() &&
                fixedTexts.appQrUrl.trim() !== 'https://oasishoteles.com/es/oasis-app'
                  ? qrSvgMarkup
                  : undefined
              }
            />

            {/* Red Slanted Validity Ribbon (Celda B2 de Textos fijos) */}
            <div
              style={{
                backgroundColor: '#CE2B2B',
                color: '#FFFFFF',
                padding: '3px 12px 3px 18px',
                clipPath: 'polygon(5% 0, 100% 0, 100% 100%, 0% 100%)',
                fontSize: '7.6px',
                fontWeight: 800,
                letterSpacing: '0.01em',
                whiteSpace: 'nowrap',
              }}
            >
              {fixedTexts.validityPrefix} {fixedTexts.validityText}
            </div>
          </div>
        </div>

        {/* 2D. LEGEND STRIP */}
        <div
          style={{
            marginTop: '9px',
            borderTop: '0.8px solid #D4D4D8',
            borderBottom: '0.8px solid #D4D4D8',
            padding: '5px 0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '5px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <ExtraCostMiniIcon size={15} />
            <div style={{ fontSize: '5.5px', lineHeight: 1.15, fontWeight: 800 }}>
              <div>CON COSTO ADICIONAL</div>
              <div style={{ fontWeight: 600 }}>ADDITIONAL COST</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <HotelBadgeSK size={15} />
            <div style={{ fontSize: '5.5px', lineHeight: 1.15, fontWeight: 800 }}>
              <div>INCLUIDO/ INCLUDES</div>
              <div>SIAN KA&apos;AN</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <HotelBadgeGOC size={15} />
            <div style={{ fontSize: '5.5px', lineHeight: 1.15, fontWeight: 800 }}>
              <div>INCLUIDO/ INCLUDES</div>
              <div>GRAND OASIS CANCUN</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <HotelBadgePyramid size={15} />
            <div style={{ fontSize: '5.5px', lineHeight: 1.15, fontWeight: 800 }}>
              <div>INCLUIDO/ INCLUDES</div>
              <div>THE PYRAMID CANCUN</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <AdultsOnlyIcon size={15} />
            <div style={{ fontSize: '5.5px', lineHeight: 1.15, fontWeight: 800 }}>
              <div>SOLO ADULTOS</div>
              <div style={{ fontWeight: 600 }}>ADULTS ONLY</div>
            </div>
          </div>
        </div>

        {/* 2E. RIGHT BOTTOM DISCLAIMERS */}
        <div
          onClick={interactive && onEditFixedTexts ? onEditFixedTexts : undefined}
          style={{
            marginTop: '7px',
            fontSize: '6.5px',
            lineHeight: 1.24,
            color: '#18181B',
            display: 'flex',
            flexDirection: 'column',
            gap: '3.5px',
            cursor: interactive && onEditFixedTexts ? 'pointer' : 'default',
          }}
        >
          <div>
            <div>
              <span style={{ fontWeight: 800 }}>{fixedTexts.scheduleDisclaimerEs}</span> /{' '}
              <span style={{ fontWeight: 600 }}>{fixedTexts.scheduleDisclaimerEn}</span>
            </div>
            <div>
              <span style={{ fontWeight: 800 }}>{fixedTexts.screensDisclaimerEs}</span> /{' '}
              <span style={{ fontWeight: 600 }}>{fixedTexts.screensDisclaimerEn}</span>
            </div>
          </div>

          <div style={{ fontWeight: 700 }}>{fixedTexts.rainNoticeText}</div>
        </div>
        </div>
      </div>
      </div>
    </div>
  );
};
