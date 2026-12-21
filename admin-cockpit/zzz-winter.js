/* Look „Winternacht“ (Simon 21.12.2026: „Optik moderner und intuitiver, freie Hand – Bergdorf mit Wetter behalten“).
   Idee: Die Farben kommen aus dem Bergbild auf „Heute“. Nachtblau als Grund, Gletscherblau (--glow) für alles, was man anklickt,
   warmes Fensterlicht (--warn und Zähler) nur für das, was dich braucht, Fichtengrün für erledigt/ok.
   Weniger Kästen: Kennzahlen als eine Leiste, Symbole ohne bunte Kacheln, keine Farbschimmer.
   Nur Darstellung; lädt als letztes Modul – Datei löschen = alter Look. */
(function(){
"use strict";
var F=window.FSC; if(!F||!F.css) return;
var DARK='--ground:#0d1721;--rail:#0d1721;--panel:#15222f;--panel-2:#1a2937;--sunk:#1c2c3b;--active:#1c2c3b;--ink:#edf3f6;--ink-2:#b7c6d1;--ink-3:#8da0ae;--line:#223344;--line-2:#30465a;'+
  '--glow:#8fd3ea;--glow-ink:#bfe8f5;--glow-soft:rgba(143,211,234,.13);--on-glow:#08202b;--sel:rgba(143,211,234,.24);--ok:#7fcf9f;--ok-soft:rgba(127,207,159,.13);--warn:#ffc36b;--warn-soft:rgba(255,195,107,.13);--bad:#ff8f86;--bad-soft:rgba(255,143,134,.13);--info:#8fd3ea;--info-soft:rgba(143,211,234,.13);--lamp:#ffc36b;--on-lamp:#2b1a02;'+
  '--card-sh:none;--card-sh-hi:0 0 0 1px var(--line-2)';
var LIGHT='--ground:#eaf0f4;--rail:#eaf0f4;--panel:#ffffff;--panel-2:#f5f8fa;--sunk:#e3ebf0;--active:#dbe6ed;--ink:#11212d;--ink-2:#3f5362;--ink-3:#5a6d7b;--line:#dae4ea;--line-2:#c4d2db;'+
  '--glow:#17657f;--glow-ink:#0f4a5e;--glow-soft:#dcedf3;--on-glow:#ffffff;--sel:#c5e1eb;--ok:#1f7a4d;--ok-soft:#def1e6;--warn:#945300;--warn-soft:#fdeed3;--bad:#b8372f;--bad-soft:#fbe5e3;--info:#17657f;--info-soft:#dcedf3;--lamp:#ffc36b;--on-lamp:#2b1a02;'+
  '--card-sh:none;--card-sh-hi:0 0 0 1px var(--line-2)';
var K=".hx-kpis,.fz-kpis,.ku-kpis,.kx-kpis,.mp-kpis,.nk-kpis,.pr-kpis,.rk-kpis,.seo-kpis,.tk-kpis", T=".hx-kpi,.fz-kpi,.ku-kpi,.kx-kpi,.mi-kpi,.mp-kpi,.nk-kpi,.pr-kpi,.rk-kpi,.seo-k,.tk-kpi,.kpi";
var IC=".hx-ni,.hx-ti,.hx-qi,.ku-ic,.tk-ni,.fz-ni,.fz-ic,.nk-ic,.pr-ni,.mp-ni,.rk-ni,.kx-ni";
F.css([
':root:root[data-theme="dark"]{'+DARK+'}',
'@media (prefers-color-scheme:dark){:root:root:not([data-theme="light"]){'+DARK+'}}',
':root:root[data-theme="light"]{'+LIGHT+'}',
'@media (prefers-color-scheme:light){:root:root:not([data-theme]){'+LIGHT+'}}',
/* Flächen */
':root{--r-card:18px}.view::before{display:none!important}',
':root .btn.primary{box-shadow:none}:root .btn{border-radius:10px}',
':root .count,:root .v.num,:root .kpi .v,:root .num{font-family:var(--f-body)}',
/* Seitentitel: groß und ruhig, ohne Farbklötzchen */
'.view>.head h1{font-size:30px;letter-spacing:-.03em}.view>.head h1::before,.mh-t b::before{display:none!important}',
/* Menü: ein Farbton, aktive Seite als ruhige Fläche; Zähler = Fensterlicht */
'.rail{border-right:0!important}.rail .nav-btn svg{color:var(--ink-3);opacity:1;filter:none!important}.rail .nav-btn:hover svg{color:var(--ink);transform:none}',
'.rail .nav-btn{border-radius:12px}@media (min-width:1181px){.rail .nav-btn{padding:9px 12px;font-size:14.5px}}.rail .nav-btn[aria-current="page"],.rail.lq-on .nav-btn[aria-current="page"]{background:var(--sunk);color:var(--ink);box-shadow:none;font-weight:700}.rail .nav-btn[aria-current="page"] svg{color:var(--glow)}.rail .nav-btn[aria-current]::before{display:none}',
'.rail .count,.tabbar .count{background:var(--lamp)!important;color:var(--on-lamp)!important;font-weight:800!important}',
'@media (min-width:1181px){.nav-g{font-size:12.5px;letter-spacing:0;text-transform:none;font-weight:700;padding:18px 12px 6px}}',
'.nav-f{display:flex;align-items:center;gap:8px;width:100%;margin:0;border:0;background:none;color:var(--ink-3);font-family:inherit;text-align:left;cursor:pointer}.nav-f:hover{color:var(--ink)}.nav-f svg{width:15px;height:15px;margin-left:auto;transition:transform .2s}.nav-f .count{font-size:11px;padding:0 6px;line-height:18px}.nav-f[aria-expanded=true] svg{transform:rotate(180deg)}.nav-b{display:grid;gap:2px}',
'@media (min-width:1181px){.nav-b.zu{display:none}}@media (max-width:1180px){.nav-f svg,.nav-f .count{display:none}.nav-f{pointer-events:none;width:auto;border-top:1px solid var(--line)}}',
/* geschlossene Schublade warf ihren Schatten auf den rechten Seitenrand */
'.drawer:not(.on){box-shadow:none!important}:root .lq-drop>i{border-radius:12px;background:var(--sunk);box-shadow:none}',
/* Kopfleiste */
'.brand .bm{background:var(--lamp);color:var(--on-lamp)}',
/* Kennzahlen: eine Leiste mit feinen Trennlinien statt einzelner bunter Kacheln */
':root :is('+T+').hero{background:var(--panel)!important;color:var(--ink)!important;box-shadow:none!important}:root :is('+T+').hero>:is(span,i){color:var(--ink-3)!important;opacity:1!important}:root :is('+T+').hero>b{font-size:34px}',
':root :is('+T+').hero u{background:var(--sunk)!important}:root :is('+T+').hero u s,:root :is('+T+').hero s{background:var(--glow)!important}',
':root :is('+T+'):is(.bad,.warn,.ok){background:var(--panel)!important}',
'@media (min-width:901px){:root :is('+K+'){gap:1px!important;border-radius:var(--r-card);background:var(--line);overflow:hidden}:root :is('+K+')>*{border-radius:0!important;box-shadow:none!important;transform:none!important}:root :is('+K+')>button:hover{background:var(--panel-2)!important}}',
/* Symbole ohne bunte Kachel */
':root :is('+IC+'){background:var(--sunk)!important}:root .ku-av,:root .view-heute .ag-av[class*=" c"]{background:var(--sunk)!important;color:var(--ink-2)!important}',
/* Karten eine Spur kompakter, Trennlinien statt Schatten */
':root .view-heute :is(.hx-nl,.hx-card,.hx-tile,.hx-quick,.hx-strip){border-radius:var(--r-card)}',
/* „Braucht dich“: Lampe links zeigt, was wartet */
'.view-heute .hx-badge,.view-heute .hx-needs .hx-h .hx-badge{background:var(--lamp);color:var(--on-lamp)}',
':root .view-heute .hx-need .t .tag{background:none;padding:0;margin-right:8px;color:var(--warn);font-size:12.5px}:root .view-heute .hx-need .t .tag.bad{color:var(--bad)}:root .view-heute .hx-need .t .tag:is(.info,.grey,.ok){color:var(--ink-3)}',
/* In der Liste nur EIN gefüllter Knopf: oben bzw. unter der Maus – der Rest ruhig */
'@media (min-width:901px){:root .view-heute .hx-nl .acts .btn.primary{background:var(--glow-soft);color:var(--glow-ink);border-color:transparent}:root .view-heute .hx-nl li:first-child>.acts .btn.primary,:root .view-heute .hx-need:hover .acts .btn.primary{background:var(--glow);color:var(--on-glow)}}',
/* Aufträge-Board */
'.ka-col>header i{color:var(--ink)}.ka-col{background:none;border-top:0;padding:0}.ka-col>header{padding:0 4px 10px;border-bottom:2px solid var(--c)}.ka-col.angebot{--c:var(--lamp)}.ka-card{border-radius:16px;transition:background .15s}.ka-card:hover{background:var(--panel-2)}.ka-col.ldrop{background:var(--glow-soft)}',
'.ka-card:not(:hover) .ka-b .btn:not(.primary){box-shadow:none;color:var(--ink-3)}',
'@media (max-width:900px){.ka-card .ka-b .btn:not(.primary){color:var(--ink-2)!important}.view>.head h1{font-size:26px}:root :is('+T+'){box-shadow:none}}',
/* Handy-Leiste */
'.tabbar{border-top:1px solid var(--line)!important}.tabbar [data-go] svg,.tabbar [data-act] svg{color:inherit!important}.tabbar [aria-current]{color:var(--glow)!important}'
].join(""));
})();
