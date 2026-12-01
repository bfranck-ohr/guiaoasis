import React from 'react';

interface MapSymbologyBlockProps {
  width?: number;
}

export const MapSymbologyBlock: React.FC<MapSymbologyBlockProps> = ({ width = 736 }) => {
  const height = width * (90.39 / 563.6);
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 563.6 90.39"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'block', flexShrink: 0 }}
      aria-label="Simbología del Mapa · Map Key"
    >
      <style>{`
      .simb-cls-1 {
        fill: #6d4796;
      }

      .simb-cls-2 {
        fill: #6dc7de;
      }

      .simb-cls-3 {
        fill: #e83b86;
      }

      .simb-cls-4 {
        fill: #5a4c41;
      }

      .simb-cls-5 {
        fill: #271d14;
      }

      .simb-cls-6 {
        fill: #de8c40;
      }

      .simb-cls-7 {
        fill: #dd2e81;
      }

      .simb-cls-8 {
        fill: #3eb9d4;
      }

      .simb-cls-9 {
        font-size: 5.7px;
      }

      .simb-cls-9, .simb-cls-10, .simb-cls-11 {
        fill: #342e6e;
      }

      .simb-cls-9, .simb-cls-10, .simb-cls-12 {
        font-family: 'Montserrat', sans-serif;
        font-weight: 700;
      }

      .simb-cls-13 {
        fill: #bc5b17;
      }

      .simb-cls-14 {
        letter-spacing: 0em;
      }

      .simb-cls-15 {
        letter-spacing: 0em;
      }

      .simb-cls-16 {
        fill: #2e798d;
      }

      .simb-cls-10 {
        font-size: 6px;
      }

      .simb-cls-17, .simb-cls-12 {
        fill: #fff;
      }

      .simb-cls-18 {
        fill: #f59a39;
      }

      .simb-cls-19 {
        fill: #206278;
      }

      .simb-cls-20 {
        letter-spacing: 0em;
      }

      .simb-cls-21 {
        letter-spacing: 0em;
      }

      .simb-cls-22 {
        fill: #2687a1;
      }

      .simb-cls-23 {
        opacity: .5;
        stroke: #423a3e;
        stroke-width: .21px;
      }

      .simb-cls-23, .simb-cls-24 {
        fill: none;
        stroke-miterlimit: 10;
      }

      .simb-cls-25 {
        fill: #bd206e;
      }

      .simb-cls-26 {
        fill: url(#simb-grad-9);
      }

      .simb-cls-27 {
        opacity: .05;
      }

      .simb-cls-28 {
        fill: #e5579a;
      }

      .simb-cls-24 {
        stroke: #342e6e;
        stroke-width: 1.3px;
      }

      .simb-cls-29 {
        fill: #9c1451;
      }

      .simb-cls-30 {
        letter-spacing: -.02em;
      }

      .simb-cls-31 {
        letter-spacing: -.02em;
      }

      .simb-cls-32 {
        letter-spacing: -.02em;
      }

      .simb-cls-33 {
        letter-spacing: -.02em;
      }

      .simb-cls-34 {
        letter-spacing: -.01em;
      }

      .simb-cls-35 {
        letter-spacing: -.01em;
      }

      .simb-cls-36 {
        letter-spacing: -.01em;
      }

      .simb-cls-37 {
        letter-spacing: -.05em;
      }

      .simb-cls-38 {
        fill: #891249;
      }

      .simb-cls-39 {
        letter-spacing: -.04em;
      }

      .simb-cls-40 {
        letter-spacing: -.03em;
      }

      .simb-cls-41 {
        letter-spacing: -.03em;
      }

      .simb-cls-42 {
        fill: #515f79;
      }

      .simb-cls-43 {
        letter-spacing: 0em;
      }

      .simb-cls-44 {
        letter-spacing: 0em;
      }

      .simb-cls-45 {
        letter-spacing: 0em;
      }

      .simb-cls-46 {
        letter-spacing: -.01em;
      }

      .simb-cls-47 {
        letter-spacing: 0em;
      }

      .simb-cls-48 {
        letter-spacing: -.01em;
      }

      .simb-cls-49 {
        letter-spacing: -.01em;
      }

      .simb-cls-50 {
        letter-spacing: 0em;
      }

      .simb-cls-51 {
        letter-spacing: 0em;
      }

      .simb-cls-52 {
        letter-spacing: 0em;
      }

      .simb-cls-53 {
        letter-spacing: 0em;
      }

      .simb-cls-54 {
        letter-spacing: 0em;
      }

      .simb-cls-55 {
        fill: #43a8c7;
      }

      .simb-cls-12 {
        font-size: 6.01px;
        letter-spacing: .05em;
      }

      .simb-cls-56 {
        letter-spacing: 0em;
      }

      .simb-cls-57 {
        fill: #3771b7;
      }

      .simb-cls-58 {
        fill: #56225f;
      }

      .simb-cls-59 {
        letter-spacing: 0em;
      }

      .simb-cls-60 {
        letter-spacing: 0em;
      }

      .simb-cls-61 {
        letter-spacing: 0em;
      }

      .simb-cls-62 {
        fill: #e774ab;
      }
    `}</style>
<defs>
    
    <symbol id="simb-BARES" viewBox="0 0 83.53 86.85">
      <g>
        <polygon className="simb-cls-4" points="41.77 34.87 41.77 81.85 6.79 62.32 5 18.53 41.77 34.87"/>
        <polygon className="simb-cls-5" points="41.77 34.87 41.77 81.85 76.74 62.32 78.53 18.53 41.77 34.87"/>
        <polygon className="simb-cls-42" points="41.77 5 5 18.53 41.77 34.87 78.53 18.53 41.77 5"/>
        <path className="simb-cls-17" d="M41.77,5l36.77,13.53-1.79,43.79-34.98,19.53L6.79,62.32l-1.79-43.79L41.77,5M41.77,0c-.58,0-1.17.1-1.73.31L3.27,13.84C1.24,14.59-.08,16.57,0,18.74l1.79,43.79c.07,1.74,1.04,3.31,2.56,4.16l34.98,19.53c.76.42,1.6.63,2.44.63s1.68-.21,2.44-.63l34.98-19.53c1.52-.85,2.49-2.42,2.56-4.16l1.79-43.79c.09-2.17-1.23-4.15-3.27-4.9L43.49.31c-.56-.21-1.14-.31-1.73-.31h0Z"/>
      </g>
    </symbol>
    <symbol id="simb-BEACH_CLUB_2" data-name="BEACH CLUB 2" viewBox="0 0 83.02 86.34">
      <g>
        <polygon className="simb-cls-18" points="41.51 34.36 41.51 81.34 6.53 62.45 5 18.15 41.51 34.36"/>
        <polygon className="simb-cls-13" points="41.51 34.36 41.51 81.34 76.49 62.45 78.02 18.15 41.51 34.36"/>
        <polygon className="simb-cls-6" points="41.51 5 5 18.15 41.51 34.36 78.02 18.15 41.51 5"/>
        <path className="simb-cls-17" d="M41.51,5l36.51,13.15-1.53,44.3-34.98,18.89L6.53,62.45l-1.53-44.3L41.51,5h0M41.51,0c-.57,0-1.15.1-1.69.3L3.31,13.44C1.26,14.18-.07,16.15,0,18.32l1.53,44.3c.06,1.77,1.06,3.38,2.62,4.23l34.98,18.89c.74.4,1.56.6,2.38.6s1.63-.2,2.38-.6l34.98-18.89c1.56-.84,2.56-2.45,2.62-4.23l1.53-44.3c.08-2.17-1.26-4.14-3.3-4.88L43.2.3c-.55-.2-1.12-.3-1.69-.3h0Z"/>
      </g>
    </symbol>
    <symbol id="simb-CAFÉ_2" data-name="CAFÉ 2" viewBox="0 0 80.47 85.66">
      <g>
        <polygon className="simb-cls-55" points="40.23 5 16.34 39.43 64.13 39.43 40.23 5"/>
        <polygon className="simb-cls-22" points="40.23 80.66 16.34 39.43 64.13 39.43 40.23 80.66"/>
        <polygon className="simb-cls-22" points="64.13 39.43 75.47 22.21 40.23 5 64.13 39.43"/>
        <polygon className="simb-cls-2" points="16.34 39.43 5 22.21 40.23 5 16.34 39.43"/>
        <polygon className="simb-cls-55" points="16.34 39.43 5 65.43 40.23 80.66 16.34 39.43"/>
        <polygon className="simb-cls-19" points="64.13 39.43 75.47 65.43 40.23 80.66 64.13 39.43"/>
        <polygon className="simb-cls-16" points="75.47 65.43 75.47 22.21 64.13 39.43 75.47 65.43"/>
        <polygon className="simb-cls-8" points="5 65.43 5 22.21 16.34 39.43 5 65.43"/>
        <path className="simb-cls-17" d="M40.23,5l35.23,17.21v43.21l-35.23,15.23-35.23-15.23V22.21L40.23,5M40.23,0c-.75,0-1.5.17-2.19.51L2.81,17.72c-1.72.84-2.81,2.58-2.81,4.49v43.21c0,1.99,1.19,3.8,3.02,4.59l35.23,15.23c.63.27,1.31.41,1.98.41s1.35-.14,1.98-.41l35.23-15.23c1.83-.79,3.02-2.6,3.02-4.59V22.21c0-1.91-1.09-3.65-2.81-4.49L42.43.51c-.69-.34-1.44-.51-2.19-.51h0Z"/>
      </g>
    </symbol>
    <symbol id="simb-ENTRETENIMIENTO_2" data-name="ENTRETENIMIENTO 2" viewBox="0 0 80.47 85.66">
      <g>
        <polygon className="simb-cls-3" points="40.23 5 16.34 39.43 64.13 39.43 40.23 5"/>
        <polygon className="simb-cls-25" points="40.23 80.66 16.34 39.43 64.13 39.43 40.23 80.66"/>
        <polygon className="simb-cls-25" points="64.13 39.43 75.47 22.21 40.23 5 64.13 39.43"/>
        <polygon className="simb-cls-62" points="16.34 39.43 5 22.21 40.23 5 16.34 39.43"/>
        <polygon className="simb-cls-7" points="16.34 39.43 5 65.43 40.23 80.66 16.34 39.43"/>
        <polygon className="simb-cls-29" points="64.13 39.43 75.47 65.43 40.23 80.66 64.13 39.43"/>
        <polygon className="simb-cls-38" points="75.47 65.43 75.47 22.21 64.13 39.43 75.47 65.43"/>
        <polygon className="simb-cls-28" points="5 65.43 5 22.21 16.34 39.43 5 65.43"/>
        <path className="simb-cls-17" d="M40.23,5l35.23,17.21v43.21l-35.23,15.23-35.23-15.23V22.21L40.23,5M40.23,0c-.75,0-1.5.17-2.19.51L2.81,17.72c-1.72.84-2.81,2.58-2.81,4.49v43.21c0,1.99,1.19,3.8,3.02,4.59l35.23,15.23c.63.27,1.31.41,1.98.41s1.35-.14,1.98-.41l35.23-15.23c1.83-.79,3.02-2.6,3.02-4.59V22.21c0-1.91-1.09-3.65-2.81-4.49L42.43.51c-.69-.34-1.44-.51-2.19-.51h0Z"/>
      </g>
    </symbol>
    <symbol id="simb-INSTALACIONES_2" data-name="INSTALACIONES 2" viewBox="0 0 85.68 83.52">
      <image width="119" height="116" transform="scale(.72)" href="data:image/png;base64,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"/>
    </symbol>
    <linearGradient id="simb-grad-9" data-name="Degradado sin nombre 9" x1="75.66" y1="61.65" x2="11.83" y2="26.24" gradientUnits="userSpaceOnUse">
      <stop offset="0" stopColor="#801a13"/>
      <stop offset=".51" stopColor="#a32425"/>
      <stop offset="1" stopColor="#e24556"/>
    </linearGradient>
    <symbol id="simb-RESTAURANTES" viewBox="0 0 88.38 88.38">
      <g>
        <path className="simb-cls-17" d="M44.19,0C19.82,0,0,19.82,0,44.19s19.82,44.19,44.19,44.19,44.19-19.82,44.19-44.19S68.56,0,44.19,0h0Z"/>
        <circle className="simb-cls-26" cx="44.19" cy="44.19" r="39.19"/>
      </g>
    </symbol>
    <symbol id="simb-SNACKS_2" data-name="SNACKS 2" viewBox="0 0 99.67 93.83">
      <g>
        <polygon className="simb-cls-1" points="49.84 88.52 49.84 5.32 5.32 64.49 49.84 88.52"/>
        <polygon className="simb-cls-58" points="49.84 88.52 49.84 5.32 94.35 64.49 49.84 88.52"/>
        <path className="simb-cls-17" d="M49.84,5.32l44.52,59.18-44.52,24.02L5.32,64.49,49.84,5.32M49.84,0c-1.67,0-3.24.79-4.25,2.12L1.07,61.3c-.93,1.24-1.28,2.82-.94,4.33.33,1.51,1.31,2.81,2.67,3.54l44.52,24.02c.79.43,1.66.64,2.52.64s1.74-.21,2.52-.64l44.52-24.02c1.36-.74,2.34-2.03,2.67-3.54.33-1.51-.01-3.09-.94-4.33L54.08,2.12c-1-1.33-2.58-2.12-4.25-2.12h0Z"/>
      </g>
    </symbol>
  </defs>
  <g id="simb-CENTROS_CONSUMO" data-name="CENTROS CONSUMO">
    <g>
      <g className="simb-cls-27">
        <rect className="simb-cls-57" x="18.11" y=".65" width="545.49" height="14.85"/>
        <rect className="simb-cls-57" x="18.11" y="30.35" width="545.49" height="14.85"/>
        <rect className="simb-cls-57" x="18.11" y="60.06" width="545.49" height="14.85"/>
      </g>
      <g>
        <line className="simb-cls-23" x1="381.74" y1="4.05" x2="381.74" y2="12.55"/>
        <line className="simb-cls-23" x1="381.74" y1="77.68" x2="381.74" y2="86.18"/>
        <line className="simb-cls-23" x1="381.74" y1="63.23" x2="381.74" y2="71.74"/>
        <line className="simb-cls-23" x1="381.74" y1="18.55" x2="381.74" y2="27.05"/>
        <line className="simb-cls-23" x1="381.74" y1="33.63" x2="381.74" y2="42.14"/>
        <line className="simb-cls-23" x1="381.74" y1="48.48" x2="381.74" y2="56.99"/>
      </g>
      <g>
        <line className="simb-cls-23" x1="199.89" y1="4.05" x2="199.89" y2="12.55"/>
        <line className="simb-cls-23" x1="199.89" y1="77.68" x2="199.89" y2="86.18"/>
        <line className="simb-cls-23" x1="199.89" y1="63.23" x2="199.89" y2="71.74"/>
        <line className="simb-cls-23" x1="199.89" y1="18.55" x2="199.89" y2="27.05"/>
        <line className="simb-cls-23" x1="199.89" y1="33.63" x2="199.89" y2="42.14"/>
        <line className="simb-cls-23" x1="199.89" y1="48.48" x2="199.89" y2="56.99"/>
      </g>
      <g>
        <line className="simb-cls-24" y1="89.74" x2="563.6" y2="89.74"/>
        <line className="simb-cls-24" y1=".65" x2="563.6" y2=".65"/>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(225.62 25.09)"><tspan x="0" y="0">O </tspan><tspan className="simb-cls-48" x="6.76" y="0">P</tspan><tspan className="simb-cls-51" x="11.09" y="0">L</tspan><tspan x="14.66" y="0">US / </tspan><tspan className="simb-cls-33" x="28.97" y="0">C</tspan><tspan x="33.28" y="0">ONCIERGE</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(209.45 17.16) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <g>
            <path className="simb-cls-17" d="M215.3,19.5c-1.88,0-3.41,1.52-3.41,3.41,0,1.52,1,2.81,2.38,3.25l.32-.97c-.97-.3-1.67-1.21-1.67-2.28,0-1.32,1.07-2.38,2.38-2.38s2.38,1.07,2.38,2.38h1.02c0-1.88-1.52-3.41-3.41-3.41Z"/>
            <path className="simb-cls-17" d="M216.81,22.41l.39,1.2h0s1.26,0,1.26,0c.23,0,.33.3.14.44l-1.02.74h0s.39,1.2.39,1.2c.07.22-.18.41-.37.27l-1.02-.74h0l-1.02.74c-.19.14-.45-.05-.37-.27l.39-1.2h0s-1.02-.74-1.02-.74c-.19-.14-.09-.44.14-.44h1.26s.39-1.2.39-1.2c.07-.22.39-.22.46,0Z"/>
          </g>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(225.62 40.14)"><tspan x="0" y="0">MALETERO · CH</tspan><tspan className="simb-cls-56" x="49.64" y="0">E</tspan><tspan x="53.65" y="0">CKROOM</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(209.45 32) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <path className="simb-cls-17" d="M217.08,35.65h-.66v-.99c0-.18-.15-.33-.33-.33h-1.32c-.18,0-.33.15-.33.33v.99h-.66c-.36,0-.66.3-.66.66v3.62c0,.36.3.66.66.66,0,.18.15.33.33.33s.33-.15.33-.33h1.97c0,.18.15.33.33.33s.33-.15.33-.33c.36,0,.66-.3.66-.66v-3.62c0-.36-.3-.66-.66-.66ZM214.37,39.59h0c-.13,0-.25-.11-.25-.25v-2.47c0-.13.11-.25.25-.25h0c.13,0,.25.11.25.25v2.47c0,.13-.11.25-.25.25ZM215.43,39.59h0c-.13,0-.25-.11-.25-.25v-2.47c0-.13.11-.25.25-.25h0c.13,0,.25.11.25.25v2.47c0,.13-.11.25-.25.25ZM215.93,35.65h-.99v-.82h.99v.82ZM216.5,39.59h0c-.13,0-.25-.11-.25-.25v-2.47c0-.13.11-.25.25-.25h0c.13,0,.25.11.25.25v2.47c0,.13-.11.25-.25.25Z"/>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(225.62 54.89)"><tspan className="simb-cls-48" x="0" y="0">TO</tspan><tspan className="simb-cls-20" x="8.65" y="0">AL</tspan><tspan className="simb-cls-60" x="16.87" y="0">L</tspan><tspan className="simb-cls-20" x="20.53" y="0">AS · </tspan><tspan className="simb-cls-48" x="34.16" y="0">T</tspan><tspan className="simb-cls-31" x="37.81" y="0">O</tspan><tspan className="simb-cls-35" x="42.74" y="0">W</tspan><tspan x="49.63" y="0">E</tspan><tspan className="simb-cls-45" x="53.65" y="0">L</tspan><tspan className="simb-cls-14" x="57.25" y="0">S / </tspan><tspan className="simb-cls-48" x="66.83" y="0">O</tspan><tspan className="simb-cls-20" x="71.83" y="0">ASIS </tspan><tspan className="simb-cls-43" x="87.75" y="0">E</tspan><tspan className="simb-cls-30" x="91.73" y="0">X</tspan><tspan className="simb-cls-48" x="95.88" y="0">P</tspan><tspan x="100.22" y="0">ERIENCE</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(209.45 46.84) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <g>
            <path className="simb-cls-17" d="M219.02,54.03c0,.35-.14.66-.35.87l-.9.25-2.15.61c-.46.13-.94.1-1.38-.09l-2.07-.89v-.17c0-.09.08-.16.16-.13l.18.08,1.72.73h0c.17.07.34-.07.34-.27v-.34c0-.25-.14-.47-.34-.56h0s-1.55-.65-1.55-.65c-.08-.03-.17.03-.17.13h0c0,.11.06.21.15.25l1.42.6c.09.04.15.13.15.24h0c0,.1-.09.17-.18.14l-1.54-.65h0c-.21-.09-.34-.31-.34-.55v-.34c0-.2.18-.34.34-.27l1.73.74c.44.19.92.22,1.37.09l1.52-.43,1.38-.39c.31.2.52.58.52,1.01Z"/>
            <path className="simb-cls-17" d="M218.5,50.6l-1.71-.76c-.47-.21-.99-.25-1.48-.11l-2.95.84h0c-.11.03-.2.14-.2.28v.34c0,.25.14.47.34.55l1.54.65c.09.04.18-.04.18-.14s-.06-.2-.15-.24l-1.42-.6c-.09-.04-.15-.14-.15-.25,0-.1.09-.17.17-.13l1.55.65c.21.09.34.31.34.56v.34c0,.2-.18.34-.34.27l-1.72-.73-.18-.08c-.08-.03-.16.03-.16.13v.17l2.07.89c.44.19.92.22,1.38.09l2.15-.61.9-.25c.22-.21.35-.52.35-.87,0-.43-.21-.81-.52-1.01Z"/>
          </g>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(225.62 69.96)"><tspan x="0" y="0">BAÑOS · RE</tspan><tspan className="simb-cls-48" x="36.57" y="0">S</tspan><tspan x="40.34" y="0">TROOMS</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(209.45 61.71) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <g>
            <polygon className="simb-cls-17" points="215.86 65.65 215.12 68.11 214.38 65.65 213.64 65.65 212.9 68.12 212.16 65.65 211.42 65.65 212.53 69.35 213.27 69.35 214.01 66.88 214.75 69.35 215.49 69.35 216.6 65.65 215.86 65.65"/>
            <path className="simb-cls-17" d="M218.08,68.61c-.62,0-1.12-.5-1.12-1.12s.5-1.12,1.12-1.12c.25,0,.49.08.67.22l.44-.58c-.31-.23-.69-.37-1.11-.37-1.02,0-1.85.83-1.85,1.85s.83,1.85,1.85,1.85c.41,0,.8-.14,1.11-.37l-.44-.58c-.19.14-.42.22-.67.22Z"/>
          </g>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(225.62 84.51)"><tspan className="simb-cls-40" x="0" y="0">A</tspan><tspan x="4.39" y="0">TM</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(209.45 76.38) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <g>
            <polygon className="simb-cls-17" points="216.14 81.46 215.47 81.46 215.47 83.14 214.7 83.14 214.7 81.46 214.04 81.46 214.04 80.87 216.14 80.87 216.14 81.46"/>
            <polygon className="simb-cls-17" points="218.36 83.14 218.36 82.1 217.86 82.94 217.53 82.94 217.03 82.14 217.03 83.14 216.33 83.14 216.33 80.87 216.96 80.87 217.71 82.08 218.43 80.87 219.06 80.87 219.06 83.14 218.36 83.14"/>
            <path className="simb-cls-17" d="M213.21,80.87h-.75l-.99,2.27h.78l.15-.4h.86l.15.4h.79l-.99-2.27ZM212.6,82.19l.22-.57.22.57h-.44Z"/>
          </g>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(225.62 10.22)"><tspan x="0" y="0">R</tspan><tspan className="simb-cls-56" x="4.41" y="0">E</tspan><tspan x="8.42" y="0">CEPCIÓN · </tspan><tspan className="simb-cls-46" x="42.73" y="0">L</tspan><tspan x="46.28" y="0">OB</tspan><tspan className="simb-cls-35" x="55.93" y="0">B</tspan><tspan x="60.43" y="0">Y</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(209.46 2.58) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <g>
            <polygon className="simb-cls-17" points="218.82 8.9 218.48 8.9 212.42 8.9 212.08 8.9 212.08 9.58 212.42 9.58 212.42 11.26 218.48 11.26 218.48 9.58 218.82 9.58 218.82 8.9"/>
            <circle className="simb-cls-17" cx="215.45" cy="5.36" r=".84"/>
            <path className="simb-cls-17" d="M216.47,6.54h-.19c-.21.21-.5.34-.82.34s-.61-.13-.82-.34h-.19c-.37,0-.67.3-.67.67v1.02h3.37v-1.02c0-.37-.3-.67-.67-.67ZM214.78,7.55h-.67v-.34h.67v.34Z"/>
          </g>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(408.97 10.22)"><tspan x="0" y="0">S</tspan><tspan className="simb-cls-37" x="3.83" y="0">P</tspan><tspan className="simb-cls-20" x="7.95" y="0">A</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(391.43 2.49) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <g>
            <path className="simb-cls-17" d="M398.52,9.88h-4.23c-.21,0-.38.17-.38.38s.17.38.38.38h.38v1.15h.77v-1.15h1.92v1.15h.77v-1.15h.38c.21,0,.38-.17.38-.38s-.17-.38-.38-.38Z"/>
            <path className="simb-cls-17" d="M401.31,9.29s-.76.06-.77.06c-.01-.02-.85-.84-.87-.87-.1-.1-.23-.18-.38-.18,0,0,0,0-.01,0h0s-5,.21-5,.21c-.21,0-.38.18-.38.39s.17.38.38.38h4.85c.24.16,1.04.67,1.06.69.07.04.14.08.22.08.04,0,.07-.01.11-.02.02,0,.82-.19.84-.19.14-.03.25-.13.25-.28,0-.16-.13-.28-.28-.28Z"/>
            <path className="simb-cls-17" d="M400.63,8.52c.32,0,.58-.26.58-.58s-.26-.58-.58-.58-.58.26-.58.58.26.58.58.58Z"/>
            <circle className="simb-cls-17" cx="397.55" cy="4.69" r=".58"/>
            <path className="simb-cls-17" d="M397.36,6.61c.35.44.8.98.81,1,.06.08.14.15.25.15.16,0,.28-.13.28-.28,0-.09-.03-.15-.08-.22-.02-.03-1.22-1.5-1.24-1.53,0-.01-.02-.02-.03-.03,0,0,0,0-.01-.01,0,0-.02-.02-.03-.02-.12-.1-.26-.16-.43-.16-.32,0-.59.24-.65.54h0s-.3,1.85-.3,1.85l1.44-.06v-1.22Z"/>
          </g>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(408.97 25.09)"><tspan className="simb-cls-40" x="0" y="0">T</tspan><tspan x="3.5" y="0">AB</tspan><tspan className="simb-cls-53" x="12.68" y="0">A</tspan><tspan className="simb-cls-14" x="17.22" y="0">QUERÍA · GI</tspan><tspan className="simb-cls-61" x="53.81" y="0">F</tspan><tspan x="57.68" y="0">T SHOP</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(391.43 16.99) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <path className="simb-cls-17" d="M400.47,21.69l-.32-1.04c-.07-.28-.31-.47-.59-.47h-4.28c-.28,0-.52.19-.59.47l-.32,1.04c-.14.61.26.96.28.98v2.45c0,.34.28.62.62.62h1.86c.16,0,.29-.13.29-.29v-1.88c0-.16.13-.29.29-.29h.95c.16,0,.29.13.29.29v1.88c0,.16.13.29.29.29h.32c.34,0,.62-.28.62-.62v-2.45c.35-.34.34-.74.28-.98ZM395.7,21.99c-.03.2-.18.35-.37.35-.29,0-.42-.3-.37-.51l.31-1.04h.61l-.18,1.19ZM397.11,21.94c0,.22-.17.4-.4.4s-.4-.22-.38-.46l.17-1.09h.6v1.14ZM398.1,22.34c-.21,0-.38-.18-.38-.4v-1.14h.6l.17,1.09c.03.22-.12.46-.39.46ZM399.5,22.34c-.19,0-.35-.15-.37-.35l-.18-1.19h.59s.32,1.04.32,1.04c.05.21-.08.51-.37.51Z"/>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(408.97 40.14)"><tspan x="0" y="0">GIMNASIO · G</tspan><tspan className="simb-cls-54" x="42.46" y="0">Y</tspan><tspan className="simb-cls-14" x="46.48" y="0">M</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(391.43 32.07) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <g>
            <rect className="simb-cls-17" x="396.06" y="37.16" width="2.71" height="1.03" transform="translate(89.76 292.05) rotate(-45)"/>
            <polygon className="simb-cls-17" points="397.42 40.55 396.7 41.27 395.98 40.55 395.5 41.03 394.07 39.59 394.54 39.11 393.83 38.4 394.54 37.68 397.42 40.55"/>
            <polygon className="simb-cls-17" points="401.01 36.96 400.29 37.68 397.42 34.8 398.14 34.09 398.85 34.8 399.33 34.33 400.77 35.76 400.29 36.24 401.01 36.96"/>
          </g>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(408.97 54.89)"><tspan x="0" y="0">SA</tspan><tspan className="simb-cls-46" x="8.42" y="0">L</tspan><tspan className="simb-cls-14" x="11.98" y="0">ONES MICE · MICE ROOMS</tspan></text>
        <g>
          <use width="85.68" height="83.52" transform="translate(391.43 46.93) scale(.14)" href="#simb-INSTALACIONES_2"/>
          <g>
            <circle className="simb-cls-17" cx="397.42" cy="49.85" r=".7"/>
            <path className="simb-cls-17" d="M398.32,50.89h-.27c-.18.11-.4.18-.63.18s-.45-.06-.63-.18h-.27c-.2,0-.35.16-.35.35v1.73c0,.2.16.35.35.35h.21v2.47c0,.17.14.32.32.32h.76c.17,0,.32-.14.32-.32v-2.47h.21c.2,0,.35-.16.35-.35v-1.73c0-.2-.16-.35-.35-.35Z"/>
            <circle className="simb-cls-17" cx="399.42" cy="50.2" r=".7"/>
            <path className="simb-cls-17" d="M400.51,51.55v1.5c0,.17-.14.31-.31.31h-.18v2.14c0,.15-.12.28-.27.28h-.66c-.15,0-.27-.12-.27-.28v-1.8c.23-.16.38-.42.38-.72v-1.61c.07.01.15.02.23.02.2,0,.39-.06.55-.15h.24c.17,0,.31.14.31.31Z"/>
            <circle className="simb-cls-17" cx="395.42" cy="50.2" r=".7"/>
            <path className="simb-cls-17" d="M396.02,53.69v1.79c0,.15-.12.28-.27.28h-.66c-.15,0-.27-.12-.27-.28v-2.14h-.18c-.17,0-.31-.14-.31-.31v-1.5c0-.17.14-.31.31-.31h.24c.16.1.35.15.55.15.08,0,.15,0,.22-.02v1.61c0,.3.15.56.38.72Z"/>
          </g>
        </g>
      </g>
      <g>
        <text className="simb-cls-10" transform="translate(408.97 69.96)"><tspan x="0" y="0">KIDS C</tspan><tspan className="simb-cls-47" x="21.29" y="0">L</tspan><tspan x="24.86" y="0">UB</tspan></text>
        <g>
          <use width="80.47" height="85.66" transform="translate(392.06 61.75) scale(.13)" href="#simb-ENTRETENIMIENTO_2"/>
          <g>
            <path className="simb-cls-17" d="M396.7,69.67c-.22.07-.49,0-.81-.22-.34-.23-.69-.26-1-.1-.33.18-.55.57-.55.98h.31c0-.29.16-.58.38-.71.2-.11.44-.08.68.08.41.27.77.36,1.08.26.38-.12.53-.48.53-.5l-.29-.11s-.1.24-.34.32Z"/>
            <path className="simb-cls-17" d="M398.48,64.21c-1.03-.16-2.03.73-2.23,2-.16,1.03.25,1.99.96,2.41l-.23.27c-.05.06-.03.15.05.18l.69.23c.07.02.15-.03.14-.11l-.03-.36c1,.1,1.96-.78,2.15-2.01.2-1.27-.47-2.43-1.5-2.6Z"/>
          </g>
        </g>
      </g>
      <g>
        <g>
          <use width="80.47" height="85.66" transform="translate(392.06 76.2) scale(.13)" href="#simb-ENTRETENIMIENTO_2"/>
          <g>
            <circle className="simb-cls-17" cx="397.35" cy="79.11" r=".89"/>
            <path className="simb-cls-17" d="M400.57,82.87c0,.2-.16.36-.36.36-.08,0-.16-.03-.22-.08-.02-.01-1.01-.67-1.02-.68-.07-.04-.13-.11-.16-.19,0-.01-.2-.4-.38-.76v1.71l.97.36h0c.26.04.46.26.46.53,0,.23-.14.42-.34.5h0s-1.11.4-1.11.4c.01-.06.02-.12.02-.18,0-.4-.21-.74-.53-.93h0s-.08-.05-.12-.06l-.58-.29-.88.33,1.25.45c.19.08.33.27.33.49,0,.3-.24.54-.54.54-.05,0-.1-.01-.15-.02h0s-2.08-.76-2.08-.76h0c-.17-.09-.28-.27-.28-.47,0-.25.18-.46.41-.52h0s1.02-.38,1.02-.38v-1.71c-.18.36-.37.75-.38.76-.03.08-.09.15-.16.19-.02.01-1,.67-1.02.68-.06.05-.14.08-.22.08-.2,0-.36-.16-.36-.36,0-.14.08-.24.19-.31.02-.01.97-.65.97-.65,0,0,.65-1.29.66-1.32.05-.13.18-.23.33-.23h.2c.22.22.53.36.87.36s.65-.14.87-.36h.2c.15,0,.28.1.33.23.01.02.66,1.32.66,1.32,0,0,.95.63.97.65.1.07.19.18.19.31Z"/>
          </g>
        </g>
        <text className="simb-cls-10" transform="translate(408.99 84.12)"><tspan x="0" y="0">EL MIRADOR | TERRAZA GAZEBO</tspan></text>
      </g>
      <rect className="simb-cls-11" y=".26" width="18.03" height="89.48"/>
      <text className="simb-cls-12" transform="translate(7.46 69.69) rotate(-90)"><tspan x="0" y="0">SIMBOLOGÍA</tspan><tspan x="3.46" y="7.43" xmlSpace="preserve"> · MAP KEY</tspan></text>
      <g>
        <use width="88.38" height="88.38" transform="translate(27.11 3.55) scale(.11)" href="#simb-RESTAURANTES"/>
        <text className="simb-cls-9" transform="translate(47.89 10.52)"><tspan x="0" y="0">RE</tspan><tspan className="simb-cls-52" x="8.01" y="0">S</tspan><tspan className="simb-cls-39" x="11.59" y="0">T</tspan><tspan className="simb-cls-34" x="14.92" y="0">A</tspan><tspan className="simb-cls-15" x="19.2" y="0">URANTES · RE</tspan><tspan className="simb-cls-49" x="60.8" y="0">S</tspan><tspan className="simb-cls-41" x="64.38" y="0">T</tspan><tspan className="simb-cls-32" x="67.7" y="0">A</tspan><tspan x="71.98" y="0">URAN</tspan><tspan className="simb-cls-44" x="89.64" y="0">T</tspan><tspan x="93.13" y="0">S</tspan></text>
      </g>
      <g>
        <use width="99.67" height="93.83" transform="translate(25.82 16.74) scale(.12)" href="#simb-SNACKS_2"/>
        <text className="simb-cls-9" transform="translate(47.31 24.42)"><tspan x="0" y="0">SN</tspan><tspan className="simb-cls-49" x="8.24" y="0">A</tspan><tspan className="simb-cls-21" x="12.55" y="0">C</tspan><tspan className="simb-cls-34" x="16.73" y="0">K</tspan><tspan x="20.86" y="0">S</tspan></text>
      </g>
      <g>
        <use width="80.47" height="85.66" transform="translate(27.14 32.67) scale(.12)" href="#simb-CAFÉ_2"/>
        <text className="simb-cls-9" transform="translate(47.31 39.63)"><tspan className="simb-cls-36" x="0" y="0">C</tspan><tspan x="4.1" y="0">AFETERÍA &amp; GE</tspan><tspan className="simb-cls-59" x="49.3" y="0">L</tspan><tspan className="simb-cls-39" x="52.78" y="0">A</tspan><tspan x="56.95" y="0">TERÍA</tspan></text>
      </g>
      <g>
        <use width="83.53" height="86.85" transform="translate(27.3 47.85) scale(.11)" href="#simb-BARES"/>
        <text className="simb-cls-9" transform="translate(47.52 54.56)"><tspan x="0" y="0">BARES · BARS</tspan></text>
      </g>
      <g>
        <use width="80.47" height="85.66" transform="translate(27.3 62.11) scale(.12)" href="#simb-ENTRETENIMIENTO_2"/>
        <text className="simb-cls-9" transform="translate(47.37 69.27)"><tspan x="0" y="0">ENTRETENIMIEN</tspan><tspan className="simb-cls-52" x="49.54" y="0">T</tspan><tspan x="53" y="0">O · ENTE</tspan><tspan className="simb-cls-49" x="78.54" y="0">R</tspan><tspan className="simb-cls-41" x="82.67" y="0">T</tspan><tspan className="simb-cls-15" x="86" y="0">AINMENT</tspan></text>
      </g>
      <g>
        <text className="simb-cls-9" transform="translate(47.9 83.86)"><tspan x="0" y="0">BE</tspan><tspan className="simb-cls-49" x="8.19" y="0">A</tspan><tspan x="12.5" y="0">CH C</tspan><tspan className="simb-cls-50" x="27.07" y="0">L</tspan><tspan className="simb-cls-15" x="30.46" y="0">UBS</tspan></text>
        <use width="83.02" height="86.34" transform="translate(27.18 77.04) scale(.12)" href="#simb-BEACH_CLUB_2"/>
      </g>
    </g>
  </g>
    </svg>
  );
};
