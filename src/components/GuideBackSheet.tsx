import React from 'react';
import { FixedTexts } from '../types/guide';
import {
  DEFAULT_ENTERTAINMENT_PROGRAM_URL,
  DEFAULT_RESORT_MAP_URL,
} from '../data/masterSeed';
import { MapSymbologyBlock } from './MapSymbologyBlock';

interface GuideBackSheetProps {
  fixedTexts: FixedTexts;
  entertainmentProgramUrl?: string;
  resortMapUrl?: string;
  interactive?: boolean;
  onUploadEntertainment?: () => void;
  onUploadMap?: () => void;
  onEditDisclaimer?: () => void;
}

/**
 * Page 2 (Reverse / Interior Spread) — Exact 11in x 8.5in (1056px x 816px) US Letter Landscape.
 * Left half: Weekly Entertainment Program rotated +90deg clockwise with vertical disclaimer on the left margin.
 * Right half: Resort Map (top) + Vector Symbology / Map Key (directly below), both rotated -90deg counter-clockwise
 * so both halves read vertically from the center spine.
 */
export const GuideBackSheet: React.FC<GuideBackSheetProps> = ({
  fixedTexts,
  entertainmentProgramUrl,
  resortMapUrl,
  interactive = true,
  onUploadEntertainment,
  onUploadMap,
  onEditDisclaimer,
}) => {
  const programSrc = entertainmentProgramUrl || DEFAULT_ENTERTAINMENT_PROGRAM_URL;
  const mapSrc = resortMapUrl || DEFAULT_RESORT_MAP_URL;

  return (
    <div
      id="oasis-guide-sheet-page2"
      data-testid="oasis-guide-sheet-page2"
      style={{
        position: 'relative',
        width: '1056px',
        height: '816px',
        backgroundColor: '#FFFFFF',
        color: '#18181B',
        boxSizing: 'border-box',
        display: 'grid',
        gridTemplateColumns: '528px 528px',
        alignItems: 'stretch',
        fontFamily: "'Montserrat', sans-serif",
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      {/* =====================================================================
          LEFT HALF (5.5 x 8.5 in exact): ENTERTAINMENT PROGRAM AT ORIGINAL
          HALF-LETTER SIZE (NO OUTER MARGIN SHRINKAGE) + EDITABLE LEFT LEGEND
          ===================================================================== */}
      <div
        style={{
          position: 'relative',
          width: '528px',
          height: '816px',
          overflow: 'hidden',
        }}
      >
        {/* Weekly Entertainment Program Image Slot (+90deg) at full 5.5 x 8.5 in */}
        <div
          onClick={interactive && onUploadEntertainment ? onUploadEntertainment : undefined}
          role={interactive && onUploadEntertainment ? 'button' : undefined}
          tabIndex={interactive && onUploadEntertainment ? 0 : undefined}
          aria-label={
            interactive && onUploadEntertainment
              ? 'Adjuntar Programa de Entretenimiento'
              : undefined
          }
          title={
            interactive && onUploadEntertainment
              ? 'Clic para adjuntar Programa de Entretenimiento'
              : undefined
          }
          onKeyDown={
            interactive && onUploadEntertainment
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onUploadEntertainment();
                  }
                }
              : undefined
          }
          className={
            interactive && onUploadEntertainment
              ? 'group relative cursor-pointer transition-all hover:ring-2 hover:ring-inset hover:ring-[#52fd00]/80'
              : 'relative'
          }
          style={{
            position: 'relative',
            width: '528px',
            height: '816px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: '816px',
              height: '528px',
              transform: 'translate(-50%, -50%) rotate(90deg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src={programSrc}
              alt="Programa de Entretenimiento Semanal"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
              }}
            />
          </div>
        </div>

        {/* Left-edge vertical disclaimer cleanly positioned over artwork margin */}
        <div
          onClick={interactive && onEditDisclaimer ? onEditDisclaimer : undefined}
          role={interactive && onEditDisclaimer ? 'button' : undefined}
          tabIndex={interactive && onEditDisclaimer ? 0 : undefined}
          aria-label={
            interactive && onEditDisclaimer
              ? 'Editar leyendas del programa de entretenimiento'
              : undefined
          }
          title={
            interactive && onEditDisclaimer
              ? 'Clic para editar estas leyendas'
              : undefined
          }
          onKeyDown={
            interactive && onEditDisclaimer
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onEditDisclaimer();
                  }
                }
              : undefined
          }
          className={
            interactive && onEditDisclaimer
              ? 'cursor-pointer transition-colors hover:bg-[#52fd00]/25 rounded-[2px]'
              : undefined
          }
          style={{
            position: 'absolute',
            left: '6px',
            top: '8px',
            bottom: '8px',
            width: '24px',
            zIndex: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <div
            data-testid="page2-entertainment-disclaimer"
            style={{
              width: '790px',
              flexShrink: 0,
              transform: 'rotate(90deg)',
              whiteSpace: 'normal',
              textAlign: 'center',
              fontSize: '7.65px',
              lineHeight: 1.25,
              color: '#18181B',
              letterSpacing: '0.005em',
            }}
          >
            <div>
              <span style={{ fontWeight: 700 }}>{fixedTexts.scheduleDisclaimerEs}</span>{' '}
              <span style={{ fontWeight: 500 }}>/ {fixedTexts.scheduleDisclaimerEn}.</span>
            </div>
            <div>
              <span style={{ fontWeight: 700 }}>{fixedTexts.screensDisclaimerEs}</span>{' '}
              <span style={{ fontWeight: 500 }}>/ {fixedTexts.screensDisclaimerEn}</span>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          RIGHT HALF: RESORT MAP + VECTOR SYMBOLOGY BELOW (-90deg)
          ===================================================================== */}
      <div
        style={{
          width: '528px',
          height: '816px',
          padding: '16px 20px 16px 12px',
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: '784px',
            height: '496px',
            flexShrink: 0,
            transform: 'rotate(-90deg)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div
            onClick={interactive && onUploadMap ? onUploadMap : undefined}
            role={interactive && onUploadMap ? 'button' : undefined}
            tabIndex={interactive && onUploadMap ? 0 : undefined}
            aria-label={interactive && onUploadMap ? 'Adjuntar Mapa Nuevo' : undefined}
            title={
              interactive && onUploadMap
                ? 'Clic para adjuntar un mapa nuevo en caso de cambios'
                : undefined
            }
            onKeyDown={
              interactive && onUploadMap
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onUploadMap();
                    }
                  }
                : undefined
            }
            className={
              interactive && onUploadMap
                ? 'cursor-pointer transition-all hover:ring-2 hover:ring-[#52fd00]/80'
                : undefined
            }
            style={{
              width: '100%',
              flex: '1 1 0',
              minHeight: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src={mapSrc}
              alt="Mapa del complejo Grand Oasis Cancún"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
              }}
            />
          </div>

          <MapSymbologyBlock width={760} />
        </div>
      </div>
    </div>
  );
};
