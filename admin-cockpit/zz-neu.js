/* Neues Cockpit-Design für alle Seiten (Simon 03.12.2026: Druckshop-Konzept „viel besser – alles in dem Stil bitte“).
   Karten ohne Rahmen mit weichem Schatten und großen Radien, fette Überschriften, Knöpfe/Chips mit Druck-Rückmeldung, Felder als ruhige Flächen,
   Kennzahlen am Handy als Wisch-Karten. Gilt für Hell und Dunkel (Glas-Look gibt es nicht mehr).
   Alles über :where(), damit seitenspezifische Regeln (z. B. .prg …) weiter gewinnen. Lädt als letztes Modul (alphabetisch nach zz-look.js). */
(function(){
"use strict";
var F=window.FSC; if(!F||!F.css) return;
var R=':where(:root)';   /* Glas-Look am 03.12.2026 entfernt – gilt jetzt überall */
var css=[
  /* Schatten je Thema */
  ':root{--card-sh:0 1px 2px rgba(17,20,27,.05),0 6px 20px rgba(17,20,27,.06);--card-sh-hi:0 2px 4px rgba(17,20,27,.06),0 14px 32px rgba(17,20,27,.10);--r-card:22px}',
  ':root[data-theme="dark"]{--card-sh:0 0 0 1px var(--line);--card-sh-hi:0 0 0 1px var(--line-2),0 14px 32px rgba(0,0,0,.35)}',
  '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--card-sh:0 0 0 1px var(--line);--card-sh-hi:0 0 0 1px var(--line-2),0 14px 32px rgba(0,0,0,.35)}}',
  /* Nie seitlich scrollen (Simon 03.12.2026): breite Wisch-Reihen/Schatten dürfen die Seite nicht verbreitern – clip statt hidden, damit klebende Kopfzeilen bleiben */
  'html,body{overflow-x:clip}@supports not (overflow:clip){html,body{overflow-x:hidden}}',
  /* Raster-Container: Spalte nie breiter als der Bildschirm (Wisch-Reihen mit festen Kartenbreiten drückten sonst die Seite auf ~1000 px) */
  R+' .stackf{grid-template-columns:minmax(0,1fr)}',
  R+' .stackf>*,'+R+' .view>*{min-width:0}',
  /* Seitenkopf */
  R+' .head h1{font-weight:800;letter-spacing:-.025em}',
  /* Karten */
  R+' .panel{border-color:transparent;border-radius:var(--r-card);box-shadow:var(--card-sh)}',
  R+' .panel-h{border-bottom-color:transparent;padding:16px 18px 6px}',
  R+' .panel-h h2{font-size:17px;font-weight:800;letter-spacing:-.01em}',
  R+' .panel-b{padding:10px 18px 18px}',
  R+' .panel .panel,'+R+' .dialog .panel,'+R+' .drawer .panel{box-shadow:none;background:var(--sunk);border-radius:16px}',
  R+' .fsd-card,'+R+' .fsm-card,'+R+' .mx-card,'+R+' .w-card,'+R+' .tk-kpi{border-color:transparent;border-radius:20px;box-shadow:var(--card-sh)}',
  /* Kennzahlen */
  R+' .kpis{gap:12px}',
  R+' .kpi{border-radius:20px}',
  R+' .kpi .v{font-weight:800;letter-spacing:-.02em}',
  /* Knöpfe */
  R+' .btn{border-radius:12px;font-weight:700;transition:transform .12s ease,background .15s ease,box-shadow .15s ease,filter .15s ease}',
  R+' .btn:active{transform:scale(.97)}',
  R+' .btn:not(.primary):not(.glow):not(.danger){border-color:transparent;box-shadow:0 0 0 1px var(--line)}',
  R+' .btn:not(.primary):not(.glow):not(.danger):hover{background:var(--sunk)}',
  R+' .btn.primary{box-shadow:0 6px 16px color-mix(in srgb,var(--glow) 28%,transparent)}',
  /* Kennzeichen, Hinweise, leere Zustände */
  R+' .tag{padding:3px 9px;font-weight:700}',
  R+' .notice{border-radius:16px;padding:13px 16px}',
  R+' .empty{padding:28px 20px;font-size:14px}',
  /* Felder */
  R+' input.f,'+R+' select.f,'+R+' textarea.f{border-radius:12px;background:var(--sunk);border-color:transparent;min-height:40px;transition:background .15s,box-shadow .15s,border-color .15s}',
  R+' select.f{background-color:var(--sunk)}',
  R+' input.f:hover,'+R+' select.f:hover,'+R+' textarea.f:hover{border-color:var(--line-2)}',
  R+' input.f:focus,'+R+' select.f:focus,'+R+' textarea.f:focus{background:var(--panel);border-color:var(--glow);box-shadow:0 0 0 3px var(--glow-soft)}',
  /* Segment-Umschalter wie im Druckshop */
  R+' .seg{gap:4px;padding:4px;border:0;border-radius:14px;background:var(--sunk)}',
  R+' .seg button{border-radius:10px;background:none;font-weight:700;color:var(--ink-3);transition:background .15s,color .15s,box-shadow .15s}',
  R+' .seg button[aria-pressed="true"]{background:var(--panel);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.06),0 4px 12px rgba(0,0,0,.06)}',
  /* Handy: größere Tippflächen, Kennzahlen als Wisch-Karten */
  /* Handy: keine Milchglas-Unschärfe (backdrop-filter) auf klebenden Leisten – am iPhone wurde Schrift daneben dadurch oft verschwommen gezeichnet
     (Simon 03.12.2026: „Oft ist die Kopfzeile aber so verschwommen“). Deckende Flächen statt Glas. */
  '@media (max-width:900px){:root{--glass-bar:var(--ground);--bar-blur:none;--glass-blur:none}'+
    '.tabbar,.mh,.fsm-nav,.kmhead,.gptr,.mfabx{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'+
    '.tabbar{background:var(--panel)!important}'+
    '.view::before{display:none}'+
    'h1,h2{-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}}',
  '@media (max-width:900px){'+
    R+' .btn{min-height:40px}'+
    R+' input.f,'+R+' select.f,'+R+' textarea.f{min-height:44px;font-size:16px}'+
    R+' .panel{border-radius:20px}'+
    R+' .kpis{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin-left:-16px;margin-right:-16px;padding:2px 16px 8px;scroll-padding:16px;scrollbar-width:none}'+
    R+' .kpis::-webkit-scrollbar{display:none}'+
    R+' .kpis>*{flex:0 0 66%;scroll-snap-align:start}'+
  '}',
  '@media (prefers-reduced-motion:reduce){'+R+' .btn{transition:none}'+R+' .btn:active{transform:none}}'
].join("");
F.css(css);
})();
