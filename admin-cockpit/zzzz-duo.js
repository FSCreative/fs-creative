/* Aufgeklapptes Falt-Handy (Wunsch Simon 24.12.2026: „E-Mails fangen erst unter der Hälfte an“): Desktop-Ansicht mit flacher Kopfzeile.
   Greift nur bei Touch-Geräten im Querformat (901–1000 px breit, höchstens 760 px hoch; die App legt dort auf 920 px aus, siehe admin-cockpit.html) – Mac, iPad und zugeklapptes Handy bleiben unverändert. */
(function(){
"use strict";
var F=window.FSC; if(!F||!F.css) return;
var P=":root .view-post", KOPF=":is(.dhead,.fsd-head,.ch-top,.cn-top,.view-kal>.head)", DH=":root #main .fsd-duo>.fsd-main>.fsd-dhead", H=":root .view-heute .hx-strip.has-alp";
F.css("@media (min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){"+
  ":root{--rail-w:calc(86px + env(safe-area-inset-left,0px));--top-h:calc(54px + env(safe-area-inset-top,0px))}"+
  /* Leiste links: sieben große, beschriftete Bereiche (Daumen), der Rest unter „Mehr“ */
  ":root .rail-in>:not(#duoNav){display:none}#duoNav{display:grid;grid-auto-rows:minmax(0,1fr);gap:4px;height:100%;min-height:0}"+
  "#duoNav button{position:relative;display:grid;align-content:center;justify-items:center;gap:5px;min-width:0;padding:0 2px;border:0;border-radius:16px;background:none;color:var(--ink-2);font-family:inherit;font-size:12.5px;line-height:1.15;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:background .15s}#duoNav svg{width:24px;height:24px;color:var(--ink-3)}"+
  "#duoNav button:active{background:var(--sunk)}#duoNav [aria-current=page]{background:var(--sunk);color:var(--ink);font-weight:700}#duoNav [aria-current=page] svg{color:var(--glow)}"+
  "#duoNav i{position:absolute;top:max(4px,calc(50% - 32px));left:calc(50% + 5px);min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:var(--lamp,var(--glow));color:var(--on-lamp,var(--on-glow));font:normal 700 11.5px/20px var(--f-mono);text-align:center}#duoNav i.bad{min-width:10px;width:10px;height:10px;padding:0;background:var(--bad)}"+
  /* Kopfzeile: Suche, Assistent, Mitteilungen, Neu – Beträge, Einstellungen, Aktualisieren stehen unter „Mehr“ */
  ":root .topbar :is([data-act=priv],[data-act=settings],#refresh,.stamp){display:none!important}.nm-grid .nm-f,.qreply .qh,:root .view-post [data-act=mrefresh]{display:none}"+
  "html{overscroll-behavior-y:none}"+   /* beim Herunterziehen federt nicht die ganze Seite mit */
  /* Tippflächen */
  ":root main .btn:not(.icon),:root .dialog .btn,:root .drawer .btn{min-height:42px}:root main .chip,:root main .subnav button{min-height:38px}:root main :is(.btn,.chip,button){touch-action:manipulation}:root :is(input,textarea,select).f{font-size:16px}"+
  /* Fenster: „Speichern“ bleibt immer sichtbar */
  ":root .modal .dialog .foot{position:sticky;bottom:-20px;z-index:3;margin:0 -20px -20px;padding:12px 20px 14px;background:var(--panel-solid,var(--panel));border-top:1px solid var(--line)}"+
  /* Titel und Schließen bleiben beim Scrollen langer Fenster stehen (z. B. Einstellungen – das ✕ war sofort weg) */
  ":root .modal .dialog :is(.row-between,.kdx-mh,.tk-dh):first-child:has(>[data-closemodal]){position:sticky;top:-20px;z-index:4;margin:-20px -20px 0;padding:12px 20px 8px;background:var(--panel-solid,var(--panel))}:root .modal .set-jump{top:42px}:root .set .set-sec{padding:14px 0 6px;scroll-margin-top:120px}:root .modal .seg button{min-height:40px;text-align:center;justify-content:center}"+
  ":root :is(.dialog,.drawer,.kichat) .btn.icon{width:42px;min-width:42px;height:42px;min-height:42px;padding:0;justify-content:center}:root .modal .dialog.wide{width:min(860px,100%)}:root .modal .dialog{scroll-padding:16px 0 84px}"+
  /* Suche: oben am Bildschirm, damit über der Tastatur viele Treffer Platz haben */
  ":root .cmdk{padding:8px 16px}:root .cmdk .box{width:min(800px,100%);max-height:calc(100dvh - 16px - var(--kb,0px))}:root .cmdk .foot{display:none}:root .cmdk .it{min-height:46px}:root .cmdk.leer .res{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px 6px;align-content:start}:root .cmdk.leer .grp{grid-column:1/-1}:root .cmdk.leer .it .ss{display:none}:root .cmdk.leer .it .tt{white-space:normal;line-height:1.2;font-size:14px}"+
  /* „Mehr“ als Raster */
  ":root .ka-b{display:flex;flex-wrap:wrap;gap:6px}:root .ka-b .btn{flex:1 1 0;justify-content:center;padding-inline:6px;background:var(--sunk)}:root .ka-b .btn.primary{flex:1 1 100%;background:var(--glow)}.fsd-nav kbd,.fsd-nav .kbd{display:none}"+
  ".msheet .seg button{text-align:center;justify-content:center}.fsd-nav .fsd-search{display:none}.dialog.msheet{width:min(800px,100%);gap:10px}.msheet-t{font-size:13px;color:var(--ink-3);font-weight:700}.mtiles{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}.msheet .seg button{min-height:40px}.mquick{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}"+
  ".mtile,.mquick>*{position:relative;display:grid;justify-items:center;align-content:center;gap:7px;min-height:84px;padding:8px 2px;border:0;border-radius:16px;background:var(--sunk);color:var(--ink);font-family:inherit;font-size:12.5px;line-height:1.2;font-weight:600;text-align:center;text-decoration:none}.mquick>*{min-height:66px;color:var(--ink-2)}.mtile svg{width:26px;height:26px}.mquick svg{width:21px;height:21px}.mtile:active,.mquick>:active{transform:scale(.96)}"+
  ".mtile[aria-current=page]{box-shadow:inset 0 0 0 2px var(--glow)}.mt-i{position:relative;display:grid}.mt-c{position:absolute;top:-7px;left:16px;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:var(--lamp,var(--glow));color:var(--on-lamp,var(--on-glow));font:700 11.5px/20px var(--f-mono)}"+
  ".mconn{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 14px;border:0;border-radius:14px;background:var(--bad-soft);color:var(--ink);font:inherit;font-weight:600;text-align:left}.mconn svg{width:20px;height:20px;color:var(--bad)}.mconn span{flex:1}.mq-dot{position:absolute;top:10px;left:calc(50% + 10px);width:9px;height:9px;border-radius:50%;background:var(--bad)}"+
  /* Wischgesten: gleiche Farben wie am Handy */
  ":is(.msw,.gsw){position:relative;overflow:hidden}:is(.msw,.gsw)>:not(.msw-bg){position:relative;z-index:1;background:var(--panel-solid,var(--panel))}.msw-bg{display:flex!important;position:absolute;inset:0;align-items:center;gap:10px;padding:0 24px;color:var(--on-glow);font-weight:700;font-size:15px}.msw-bg svg{width:23px;height:23px;transition:transform .18s}.msw-bg.go svg,.gbg.go span{transform:scale(1.15)}"+
  ".msw-bg.l{justify-content:flex-end;background:var(--bad)}.msw-bg.r{background:var(--glow)}.msw-bg.a-trash{background:var(--bad)}.msw-bg.a-read{background:var(--glow)}.msw-bg:is(.a-archive,.a-restore){background:var(--ok)}.msw-bg.a-move{background:var(--warn)}.gbg:is(.c-l,.c-l2){background:var(--warn)}.gbg.c-g{background:var(--ink-3)}:is(.msw,.gsw).out{transition:height .22s ease,opacity .22s ease}"+
  P+" .mptr{display:grid;place-items:center;position:absolute;left:0;right:0;top:52px;z-index:4;height:0;overflow:hidden;background:var(--panel-solid,var(--panel));color:var(--glow);transition:height .2s}"+P+" .mptr svg{width:22px;height:22px;transition:transform .2s}"+P+" .mptr.ready svg{transform:rotate(180deg)}.mptr.spin svg,.gptr.spin svg{animation:duospin .8s linear infinite}"+
  ".gptr{display:grid;place-items:center;position:fixed;top:8px;left:50%;z-index:60;width:42px;height:42px;border-radius:50%;background:var(--panel-solid,var(--panel));color:var(--glow);box-shadow:var(--shadow-pop);transform:translate(-50%,-60px);opacity:0;transition:transform .25s,opacity .25s;pointer-events:none}.gptr svg{width:22px;height:22px;transition:transform .2s}.gptr.ready svg{transform:rotate(180deg)}"+
  /* Kopfzeile flacher */
  ":root .topbar{gap:6px;padding-inline:14px calc(14px + env(safe-area-inset-right,0px))}:root .tb-search kbd,"+P+" kbd,:root :is(.btn,.chip) :is(kbd,.kbd){display:none}"+
  ":root .topbar .tb-new,:root .topbar .tb-i{height:40px;min-height:40px}"+
  /* Seitentitel, Knöpfe der Seite und Suche/Assistent/Mitteilungen/Neu in EINER klebenden Zeile (Simon 28.12.2026: 54 px mehr Inhalt auf jeder Seite);
     passt es nicht nebeneinander, rutschen die Knöpfe der Seite in eine zweite Zeile. --duo-tb = gemessene Breite der vier Symbole */
  ":root .app:not(:has(.view-post)) .topbar{z-index:37;justify-content:flex-end;background:none;backdrop-filter:none;-webkit-backdrop-filter:none;pointer-events:none}:root .app:not(:has(.view-post)) .topbar>*{pointer-events:auto}"+
  ":root .app:not(:has(.view-post)) .topbar::before{content:'';position:absolute;z-index:-1;right:0;top:0;height:calc(var(--top-h) - 2px);width:calc(var(--duo-tb,186px) + 14px + env(safe-area-inset-right,0px));background:var(--ground)}"+
  ":root .topbar .tb-search{flex:none;width:40px;min-width:40px;height:40px;padding:0;justify-content:center;color:var(--ink-2)}:root .topbar .tb-search span{display:none}:root .topbar .tb-search svg{width:18px;height:18px}"+
  ":root .topbar .tb-new{width:40px;padding:0;gap:0;font-size:0;justify-content:center;background:var(--glow-soft);color:var(--glow)}:root .topbar .tb-new svg{width:20px;height:20px}"+
  ":root main:has(>.view:not(.view-post) "+KOPF+"){margin-top:calc(-1*var(--top-h));padding-top:0}"+
  ":root #main .view:not(.view-post) "+KOPF+"{position:sticky;top:0;z-index:36;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 10px;min-height:var(--top-h);margin:0 calc(-14px - env(safe-area-inset-right,0px)) -4px -14px;padding:env(safe-area-inset-top,0px) calc(var(--duo-tb,186px) + 14px + env(safe-area-inset-right,0px)) 0 14px;background:var(--ground)}"+
  ":root #main .view:not(.view-post) "+KOPF+">div:first-child{flex:1 1 0;min-width:min-content;display:grid;gap:1px;align-content:center;min-height:52px}"+
  ":root #main "+KOPF+" h1{display:block;margin:0;font-size:22px;line-height:1.15;font-weight:800;letter-spacing:-.025em;white-space:nowrap}:root #main "+KOPF+">div:first-child p{width:0;min-width:100%;max-width:none;margin:0;font-size:12.5px;line-height:1.3;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
  ":root #main "+KOPF+">:is(.head-r,.fsd-btns,.ch-tr){display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:flex-end;width:auto}:root #main "+KOPF+" .btn{height:40px;min-height:40px;padding-inline:10px;font-size:13px}:root #main "+KOPF+" .seg button{padding-inline:10px}:root #main "+KOPF+" .btn.icon{width:40px;padding:0;justify-content:center}"+
  "html.app-bar:root #main .view>"+KOPF+",html.app-bar:root #main .prg>"+KOPF+",html.app-bar:root #main .stackf>"+KOPF+"{padding-left:22px}"+
  /* Rechnungsdetail: eigener Kopf (Anordnung in zfin.js) klebt wie alle anderen */
  DH+"{position:sticky;top:0;z-index:36;background:var(--ground)}"+
  ":root #main "+KOPF+" p.kurz{position:relative;padding-right:20px;cursor:pointer}:root #main "+KOPF+" p.kurz::after{content:'';position:absolute;right:4px;top:3px;width:6px;height:6px;border-right:2px solid var(--glow);border-bottom:2px solid var(--glow);transform:rotate(45deg)}:root #main "+KOPF+" p.kurz.voll{white-space:normal;padding-bottom:8px}:root #main "+KOPF+" p.kurz.voll::after{top:7px;transform:rotate(-135deg)}:root #main "+KOPF+">div:first-child:has(>p.voll){padding-top:7px}"+
  ":root #main .fsd-main{padding-top:0}:root #main .fsd-head{margin-inline:0 calc(-14px - env(safe-area-inset-right,0px));padding-left:0}"+
  ":root #main .view-conn .cn{max-width:none}:root #main .view-conn .cn-lead{display:none}:root #main .view-conn .cn-top .cn-tt{display:flex;width:100%;flex-wrap:nowrap}:root #main .view-conn .cn-tt h1{flex:1 1 auto}"+
  ":root .rail-in{padding:calc(8px + env(safe-area-inset-top,0px)) 5px max(8px,calc(env(safe-area-inset-bottom,0px) - 14px)) calc(5px + env(safe-area-inset-left,0px))}"+
  /* Inhalt */
  ":root main{padding:2px calc(14px + env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) 14px}:root .view{gap:12px}"+
  
  /* Postfach: Mailsuche rückt in die Kopfzeile (statt zweier Suchfelder), Ordner und Knöpfe teilen sich eine Zeile, darunter sofort die Mails */
  ":root main:has(>.view-post){height:100vh;height:100dvh;margin-top:calc(-1*var(--top-h));padding:calc(env(safe-area-inset-top,0px) + 7px) calc(10px + env(safe-area-inset-right,0px)) max(8px,calc(env(safe-area-inset-bottom,0px) - 18px)) 10px}"+
  ":root .app:has(.view-post) .topbar{background:none;backdrop-filter:none;-webkit-backdrop-filter:none;pointer-events:none;justify-content:flex-end}:root .app:has(.view-post) .topbar>*{pointer-events:auto}:root .app:has(.view-post) .tb-search{display:none}"+
  ":root main>.view.view-post{display:grid;grid-template:40px 40px / minmax(0,1fr) auto;grid-auto-rows:auto;grid-auto-flow:row;gap:8px;align-content:stretch}"+
  P+">.head{display:contents}"+P+">.head>div:first-child{display:none}"+
  P+" .mtools.mtools-h{grid-row:1;grid-column:1/-1;margin:0 var(--duo-tb,300px) 0 0;min-width:0;align-self:center}"+P+" .mtools-h .msearch{max-width:none}"+P+" .mtools-h .msearch input{height:40px;min-height:40px}"+
  P+" .head-r{grid-row:2;grid-column:2;display:flex;flex-wrap:nowrap;gap:6px;align-items:center}"+P+" .head-r .btn{height:38px;min-height:38px;white-space:nowrap}"+P+" .head-r [data-act=mkeys],"+P+" .head-r [data-act=mwebmail],"+P+" .mempty .hide-m{display:none}"+
  P+" .head-r [data-act=mailrules]{width:38px;padding:0;font-size:0;gap:0;justify-content:center}"+
  P+" .mfstrip{grid-row:2;grid-column:1;min-width:0;align-self:center;margin:0;padding:0}"+
  P+">.mbox{grid-column:1/-1;margin:0;gap:8px;min-height:0;grid-template-columns:minmax(0,min(var(--mlist-w,390px),37%)) minmax(0,1fr)}"+
  P+">.mbanner,"+P+">.mbulk{grid-column:1/-1}"+
  /* Listenkopf in einer Zeile: Auswahl, Filter, Sortierung (Ordner und Anzahl stehen schon im Reiter darüber) */
  P+" .mlistp{display:grid;grid-template:auto minmax(0,1fr) / auto minmax(0,1fr) auto}"+P+" .mlh{display:contents}"+P+" .mlh-t{display:none}"+
  P+" .mlh-ck{grid-row:1;grid-column:1;margin:10px 0 6px 12px;align-self:center}"+P+" .mchips{grid-row:1;grid-column:2;padding:10px 8px 6px;min-width:0}"+
  P+" .mlh-so{grid-row:1;grid-column:3;align-self:center;margin:10px 12px 6px 0;width:34px;padding:0;justify-content:center}"+P+" .mlh-so span,"+P+" .mlh-th{display:none}"+
  P+" .mlh .link{grid-row:1;grid-column:3;align-self:center;margin:10px 52px 6px 0}"+P+" .mscroll{grid-row:2;grid-column:1/-1;min-height:0}"+
  P+" .mlistp,"+P+" .mread{min-height:0;border-radius:18px}"+
  /* Mail lesen: mehr Platz; Knopf ↗ blendet Liste und Kopfzeile aus */
  P+" .rtool .mgr{display:inline-flex}"+P+" .rin{padding:14px 12px 18px;gap:12px;overflow-x:hidden;touch-action:pan-y}"+P+" .rin>.mhero:first-child{margin:-14px -12px 2px}"+P+" .rin .mframe{min-height:0}"+
  "html.m-gross .view-post>:is(.mtools,.mfstrip,.head,.mbanner),html.m-gross .view-post .mlistp{display:none!important}html.m-gross .app:has(.view-post) .topbar,html.m-gross .app:has(.view-post) .topbar *{visibility:hidden!important;pointer-events:none!important}html.m-gross:root main>.view.view-post{grid-template:minmax(0,1fr) / minmax(0,1fr)}html.m-gross"+P+">.mbox{grid-row:1;grid-column:1;grid-template-columns:minmax(0,1fr)}"+
  /* Eigene App: Felder in den Bildschirmecken folgen der Rundung des Geräts (55 pt laut Apple-Geräteprofil = 58 px hier, minus Abstand 10 px) */
  "html.app-bar:root main:has(>.view-post){padding-bottom:10px}html.app-bar"+P+" .mlistp{border-bottom-left-radius:48px;overflow:hidden}html.app-bar"+P+" .mscroll{padding-bottom:26px}html.app-bar"+P+" .mtools.mtools-h{margin-left:22px}html.app-bar:root .topbar{padding-left:26px}"+
  "html.app-bar"+P+" .mfstrip{margin-left:4px}html.app-bar.m-gross"+P+" .mread{border-radius:48px 26px 26px 48px;overflow:hidden}html.app-bar.m-gross"+P+" .rtool{padding-left:26px}html.app-bar:root #mcDlg{border-radius:40px}html.app-bar:root #mcDlg .mchead{padding-left:28px}html.app-bar:root #mcDlg .foot{padding-left:26px}"+
  /* Kalender: die Woche füllt den Bildschirm, Kennzahlen und „Braucht dich“ stehen darunter (Seite scrollt) */
  ":root main:has(>.view-kal .kd){height:auto;display:block}:root main>.view-kal:has(.kd){gap:10px}:root .view-kal>.head p{display:none}"+
  ":root .view-kal>*{order:2;margin-bottom:0}:root .view-kal>.head,:root .view-kal>.kn{order:0}:root .view-kal>.kd{order:1;flex:none;display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch}"+
  ":root .view-kal .kd-main{order:-1;height:calc(100vh - var(--top-h) - 18px);height:calc(100dvh - var(--top-h) - 18px)}:root .view-kal .kd-side{overflow:visible;height:auto;max-height:none}:root .view-kal .kd-bar{flex-wrap:nowrap}:root .view-kal .kd-bar .t{font-size:16px;white-space:nowrap}"+
  /* Heute: Dorf kleiner, Wetter rechts daneben untereinander (Wunsch Simon 24.12.2026) */
  H+"{--fw:264px;--ph:190px}"+H+">.ag-alp{right:var(--fw)}"+H+" .hx-now{left:18px;top:14px;right:calc(var(--fw) + 16px)}"+H+" .hx-clock{font-size:42px}"+
  H+" .hx-fc{position:absolute;right:0;top:0;width:var(--fw);height:var(--ph);grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(4,minmax(0,1fr))}"+
  H+" .hx-fd{align-content:center;padding:4px 18px;border-left:0;border-top:1px solid var(--line)}"+H+" .hx-fd:first-child{border-top:0}"+H+" .hx-fx{display:none}"+H+" .hx-fh svg{width:30px;height:30px}"+
  H+">.hx-chips{position:absolute;left:16px;top:142px;flex-basis:auto}"+H+" .hx-chip.bad{min-height:36px;background:var(--panel-solid,var(--panel))}"+
  /* Reihenfolge wie der Tag: Braucht dich, Kennzahlen, Termine neben Druck und Aufgaben, dann Überblick und Listen – ohne Löcher zwischen den Spalten */
  ":root .view-heute .hx-d{gap:12px}:root .view-heute .hx-d>.hx-main{display:contents}:root .view-heute .hx-d>.hx-strip{order:0}:root .view-heute .hx-d>.hx-quick{order:1}:root .view-heute .hx-main>*{order:2;grid-column:1/-1}:root .view-heute .hx-main>.hx-kpis{order:3}:root .view-heute .hx-d>.hx-side{order:4}:root .view-heute .hx-main>.hx-ov{order:5}:root .view-heute .hx-main>.hx-pair{order:6}"+
  ":root .view-heute .hx-side{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:auto 1fr;gap:12px;align-items:stretch}:root .view-heute .hx-side>*{grid-column:2}:root .view-heute .hx-side>.hx-cal{grid-column:1;grid-row:1/span 2}:root .view-heute .hx-side>.hx-tasks:nth-child(2){grid-row:1/span 2}:root .view-heute :is(.hx-pair,.hx-col){gap:12px}"+
  ":root .view-heute .hx-nl .acts .btn{min-height:40px}:root .view-heute .hx-nl .acts .btn.icon{width:40px;padding:0;justify-content:center;box-shadow:none;color:var(--ink-3)}:root .view-heute .hx-need{padding-block:9px}:root .view-heute .hx-ib{width:40px;height:40px;margin-block:-6px}:root .view-heute :is(.hx-lk,.hx-pill){min-height:40px;margin-block:-6px;padding-inline:8px 0}:root .view-heute .hx-pill{padding-inline:12px}"+
  ":root .view-heute .hx-tasks .tdrow{grid-template-columns:28px minmax(0,1fr);padding:0;min-height:46px}:root .view-heute .hx-tasks .tdrow input{width:24px;height:24px}:root .view-heute .hx-tasks .tdrow .todo-t{min-height:44px;font-size:14.5px}"+
  ":root .view-heute .hx-quick{padding:6px;border-radius:18px}:root .view-heute .hx-d>.hx-quick .hx-q{flex-direction:row;gap:10px;min-height:46px;padding:4px 8px;font-size:14px}:root .view-heute .hx-qi{width:38px;height:38px;border-radius:12px}"+
"}@keyframes duospin{to{transform:rotate(360deg)}}#duoNav[hidden]{display:none!important}");
/* Blatt „Aktionen“ (F.mActSheet, mhmore): ruhige Liste wie am Handy, schmal in der Mitte */
F.duoCss(":root .dialog.msheet:has(.msheet-l){width:min(460px,100%);gap:10px}.msheet-l{display:grid;border-radius:16px;overflow:hidden;background:var(--sunk)}.msheet-l button{min-height:50px;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);font:inherit;font-size:16px;font-weight:600;text-align:left;padding:12px 18px;cursor:pointer}.msheet-l button:first-child{border-top:0}.msheet-l button:active{background:var(--line)}.msheet-x{min-height:48px;border:0;border-radius:16px;background:var(--sunk);color:var(--ink);font:inherit;font-weight:700;font-size:16px;cursor:pointer}.msheet-x:active{background:var(--line)}");
/* Gekürzte Unterzeile im Seitenkopf: kleiner Pfeil; Antippen von Titel oder Unterzeile zeigt sie ganz */
var SUB="#main "+KOPF+">div:first-child";
function subs(){ var on=!!(F.duo&&F.duo()); document.querySelectorAll(SUB+">p").forEach(function(p){ if(on&&p.classList.contains("voll")) return; var k=on&&p.clientWidth>0&&p.scrollWidth>p.clientWidth+1; if(p.classList.contains("kurz")===k) return;
  p.classList.toggle("kurz",k); p.classList.remove("voll"); if(k){ p.setAttribute("role","button"); p.setAttribute("aria-expanded","false"); p.tabIndex=0; } else ["role","aria-expanded","tabindex"].forEach(function(a){ p.removeAttribute(a); }); }); }
function subTap(e){ var t=e.target, d=t.closest&&t.closest(SUB), p=d&&d.querySelector(":scope>p.kurz"); if(!p||t.closest("button,a,input,select,label")) return; e.preventDefault(); p.setAttribute("aria-expanded",p.classList.toggle("voll")?"true":"false"); }
document.addEventListener("click",subTap); document.addEventListener("keydown",function(e){ if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches("p.kurz")) subTap(e); });
/* Kurzmeldung: bei offenem Fenster, Schublade, Mailfenster oder Studio oben unter dessen Kopfzeile – unten verdeckte sie „Speichern“. Nur Handy und Duo. */
var TQ=window.matchMedia&&matchMedia("(max-width:1000px) and (pointer:coarse)"), TO=document.getElementById("toast");
function lay(){ return ["#modalHost .modal",".stu","#kiChat:not([hidden])","#mcompose:not([hidden])","#drawer.on"].map(function(q){ return document.querySelector(q); }).filter(function(e){ return e&&e.getClientRects().length; })[0]||null; }
function toastPos(){ var l=TQ&&TQ.matches&&lay(); if(!l){ TO.removeAttribute("data-oben"); return; }
  var d=l.querySelector(".dialog")||l, top=d.getBoundingClientRect().top, y=0;
  if(top<110) d.querySelectorAll(".mchead,.row-between,.kdx-mh,.tk-dh,.stu-top,.kich-h,h2").forEach(function(h){ if(y) return; var b=h.getBoundingClientRect(); if(b.height&&b.top<top+70) y=b.bottom+8; });
  if(!y||y>innerHeight/2) y=top<110?Math.max(8,top+8):12;   /* niedriges Blatt: Meldung ganz oben am Bildschirm */
  var r=d.getBoundingClientRect(), dr=l.id==="drawer"; TO.style.setProperty("--toast-x",Math.round(dr?innerWidth-r.width/2:r.left+r.width/2)+"px"); TO.style.setProperty("--toast-w",Math.round(r.width)+"px");   /* Schublade: mittig über ihr, auch während sie hereinfährt */
  TO.style.setProperty("--toast-y",Math.round(y)+"px"); TO.setAttribute("data-oben",""); }
if(TO){ F.css(":root .toast[data-oben]{top:max(var(--toast-y),calc(env(safe-area-inset-top,0px) + 8px));bottom:auto!important;left:var(--toast-x,50%);right:auto;width:max-content;max-width:min(560px,calc(100% - 24px),calc(var(--toast-w,100vw) - 24px));transform:translate(-50%,-12px)}:root .toast[data-oben].on{transform:translate(-50%,0)}");
  var _t=F.toast; F.toast=function(){ toastPos(); var r=_t.apply(this,arguments); setTimeout(toastPos,280); return r; };   /* nach dem Einblenden des Fensters noch einmal messen */
  if(window.MutationObserver){ var tm=new MutationObserver(function(){ if(TO.classList.contains("on")){ toastPos(); setTimeout(toastPos,280); } }); tm.observe(document.getElementById("modalHost"),{childList:true}); tm.observe(document.getElementById("drawer"),{attributes:true,attributeFilter:["class"]}); tm.observe(document.body,{attributes:true,attributeFilter:["class"],childList:true}); } }
/* Platz der Knöpfe rechts oben messen, damit die Mailsuche genau daneben endet */
var Q=window.matchMedia&&matchMedia("(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse)");
function fit(){ setTimeout(subs,0); if(F.M&&F.M.gross&&(!Q||!Q.matches||F.current!=="post"||!document.querySelector(".mread .rtool"))) F.M.gross(false); if(!Q||!Q.matches) return; var x=innerWidth; document.querySelectorAll(".topbar>*").forEach(function(e){ var b=e.getBoundingClientRect(); if(b.width) x=Math.min(x,b.left); });
  var m=document.getElementById("main"); if(!m||x>=innerWidth) return; var r=m.getBoundingClientRect(), w=Math.max(0,Math.round(r.right-parseFloat(getComputedStyle(m).paddingRight)-x+8))+"px";
  if(document.documentElement.style.getPropertyValue("--duo-tb")!==w) document.documentElement.style.setProperty("--duo-tb",w); }
var p=0; function soon(){ if(!p) p=requestAnimationFrame(function(){ p=0; fit(); }); }
window.addEventListener("resize",soon); var mn=document.getElementById("main"); if(mn&&window.MutationObserver) new MutationObserver(soon).observe(mn,{childList:true}); soon();
/* Bildschirmtastatur (Web-App: sie legt sich über die Seite, in der eigenen App schrumpft die Seite und --kb bleibt 0): Fenster, Suche und Assistent enden darüber */
var VV=window.visualViewport; function kb(){ var h=Math.round(innerHeight-VV.height-VV.offsetTop), v=(VV.scale<1.1&&h>120?h:0)+"px", s=document.documentElement.style; if((s.getPropertyValue("--kb")||"0px")!==v) s.setProperty("--kb",v); }
if(VV&&matchMedia("(pointer:coarse)").matches){ VV.addEventListener("resize",kb); VV.addEventListener("scroll",kb);
  F.css("@media (pointer:coarse){.modal{padding-bottom:calc(16px + var(--kb,0px))}:root .modal .dialog{max-height:calc(100dvh - 32px - var(--kb,0px))}:root .kichat{bottom:calc(16px + var(--kb,0px))}}@media (max-width:900px) and (pointer:coarse){.modal:not(:has(.sheetdlg)){padding-bottom:var(--kb,0px)}:root .modal .dialog:not(.sheetdlg){max-height:calc(94dvh - var(--kb,0px))}}@media (max-width:700px) and (pointer:coarse){:root .kichat{bottom:var(--kb,0px)}}"); }
/* Leiste mit Namen: Zähler wie in der normalen Leiste; was unter „Mehr“ liegt, zählt dort zusammen */
var BAR=[["heute","Heute"],["post","Postfach"],["kunden","Aufträge"],["kal","Kalender"],["geld","Finanzen"],["print","Druckshop"]], bar=null; F.duoBar=BAR.map(function(b){ return b[0]; });
function cnt(v){ try{ return F.D&&v&&v.count?+v.count()||0:0; }catch(e){ return 0; } }
function draw(){ var host=document.getElementById("railIn"); if(!host) return; if(!bar){ bar=document.createElement("nav"); bar.id="duoNav"; bar.setAttribute("aria-label","Bereiche"); host.appendChild(bar); }
  bar.hidden=!(F.duo&&F.duo()); if(bar.hidden) return;
  var vis=F.views.filter(function(v){ return !v.hidden; }), cv=F.views.find(function(v){ return v.id===F.current; }), cur=cv&&cv.parent||F.current, inBar=BAR.some(function(b){ return b[0]===cur; }), rest=0, bad=F.connErrors?F.connErrors():0;
  vis.forEach(function(v){ if(!BAR.some(function(b){ return b[0]===v.id; })) rest+=cnt(v); });
  var one=function(attr,ic,name,on,badge){ return '<button type="button" '+attr+(on?' aria-current="page"':'')+'>'+ic+'<span>'+name+'</span>'+badge+'</button>'; };
  var h=BAR.map(function(b){ var v=vis.find(function(x){ return x.id===b[0]; }); if(!v) return ""; var c=cnt(v); return one('data-go="'+b[0]+'"',F.navIcon(v),b[1],cur===b[0],c?'<i>'+c+'</i>':''); }).join("")+
    one('data-act="moresheet"',F.svg("more"),"Mehr",!inBar,rest?'<i>'+rest+'</i>':bad?'<i class="bad"></i>':'');
  if(bar._h!==h){ bar.innerHTML=h; bar._h=h; } }
var rn=F.renderNav; F.renderNav=function(){ var r=rn.apply(this,arguments); draw(); return r; };
window.addEventListener("resize",draw);
/* Eigene App (Simon 24.12.2026): die Menüpunkte stehen auf- und zugeklappt im leeren Streifen rechts unter Uhr und Akku. Den Streifen zeichnet die App selbst,
   die Seite meldet ihr nur Bereich, Zähler und ob ein Fenster offen ist, und blendet dafür ihre eigene Leiste (unten bzw. links) aus. Im Browser passiert hier nichts. */
var AB=null, al=""; try{ AB=window.webkit&&webkit.messageHandlers&&webkit.messageHandlers.leiste||null; }catch(e){}
function tell(){ if(!AB||!F.D) return; var cv=F.views.find(function(v){ return v.id===F.current; }), cur=cv&&cv.parent||F.current, c={}, rest=0;
  F.views.forEach(function(v){ if(v.hidden) return; if(F.duoBar.indexOf(v.id)>-1) c[v.id]=cnt(v); else rest+=cnt(v); }); c.mehr=rest;
  var m={cur:F.duoBar.indexOf(cur)>-1?cur:"mehr",c:c,zu:!!(F.modalOpen&&F.modalOpen())}, k=JSON.stringify(m); if(k===al) return; al=k; try{ AB.postMessage(m); }catch(e){} }
F.setAppBar=function(on){ F.appBar=!!on; document.documentElement.classList.toggle("app-bar",F.appBar); };
if(AB){ var rn2=F.renderNav; F.renderNav=function(){ var r=rn2.apply(this,arguments); tell(); return r; }; var mh=document.getElementById("modalHost"); if(mh&&window.MutationObserver) new MutationObserver(tell).observe(mh,{childList:true});
  /* öffnet die App selbst ein Formular, blieb dessen Einblenden bis zum ersten Antippen stehen → in der App ohne Animation */
  F.css(".modal,.modal .dialog{animation:none!important}html.app-bar .tabbar{display:none!important}html.app-bar :is(.mfab,.mfabx){bottom:calc(18px + env(safe-area-inset-bottom,0px))!important}html.app-bar body:not(.mc-min) .toast{bottom:calc(24px + env(safe-area-inset-bottom,0px))}html.app-bar body main{padding-bottom:84px}@media (min-width:901px){html.app-bar:root{--rail-w:0px}html.app-bar .rail{display:none!important}}"); }
/* leichtes Antippen spürbar (nur in der eigenen iPhone-App vorhanden) */
document.addEventListener("click",function(e){ if(F.duo&&F.duo()&&navigator.vibrate&&e.target.closest&&e.target.closest("#duoNav button,.btn.primary,.mtile,.tb-new")) try{ navigator.vibrate(5); }catch(x){} },true);
/* Leiste gedrückt halten → gleich etwas anlegen (Simon 24.12.2026: wie die Schnellaktionen am App-Symbol, das kann eine Web-App am iPhone nicht).
   Gilt für die Leiste am aufgeklappten Duo und die untere Leiste am Handy; nur Formulare öffnen, nie etwas speichern. */
var K={mail:["post","Neue Mail","compose"],termin:["kal","Neuer Termin","newevent"],aufgabe:["check","Neue Aufgabe","tknew"],rechnung:["euro","Neue Rechnung","newinvoice"],angebot:["offer","Neues Angebot","newoffer"],auftrag:["board","Neuer Auftrag","newproj"],kunde:["kunden","Neuer Kunde / Lead","newlead"],beleg:["camera","Beleg erfassen",""]};
var HOLD={heute:["mail","termin","rechnung","beleg"],post:["mail"],kal:["termin","aufgabe"],kunden:["kunde","angebot","auftrag"],geld:["rechnung","beleg"]};
function beleg(){ var i=document.createElement("input"); i.type="file"; i.className="fsd-scan"; i.accept="image/*,application/pdf"; i.multiple=true; i.hidden=true; document.querySelectorAll("body>.fsd-scan").forEach(function(o){ o.remove(); }); document.body.appendChild(i); i.click(); }
function holdMenu(b){ var l=(HOLD[b.getAttribute("data-go")]||[]).filter(function(k){ return !K[k][2]||F.actions[K[k][2]]; }); if(!l.length||!F.M||!F.M.ctx) return false;
  var r=b.getBoundingClientRect(), side=!!b.closest("#duoNav");
  F.M.ctx(side?r.right+8:r.left,side?r.top:r.top-l.length*48-22,l.map(function(k){ return {icon:K[k][0],label:K[k][1],act:function(){ if(K[k][2]) F.actions[K[k][2]](""); else beleg(); }}; }),"",true); return true; }
var hb=null, ht=0, hx=0, hy=0, eat=0;
function off(){ clearTimeout(ht); ht=0; hb=null; }
document.addEventListener("pointerdown",function(e){ off(); eat=0; if(e.pointerType==="mouse"||!e.isPrimary) return; hb=e.target.closest&&e.target.closest("#duoNav [data-go],.tabbar [data-go]"); if(!hb) return; hx=e.clientX; hy=e.clientY;
  ht=setTimeout(function(){ var b=hb; ht=0; if(b&&b.isConnected&&holdMenu(b)) eat=1; },450); },true);
document.addEventListener("pointermove",function(e){ if(ht&&Math.abs(e.clientX-hx)+Math.abs(e.clientY-hy)>12) off(); },true);
["pointerup","pointercancel"].forEach(function(t){ document.addEventListener(t,function(){ off(); if(eat) setTimeout(function(){ eat=0; },350); },true); });
window.addEventListener("click",function(e){ if(!eat) return; e.preventDefault(); e.stopImmediatePropagation(); },true);   /* Loslassen nach dem Halten wechselt nicht zusätzlich die Seite */
document.addEventListener("contextmenu",function(e){ if(e.target.closest&&e.target.closest("#duoNav,.tabbar")&&matchMedia("(pointer:coarse)").matches) e.preventDefault(); });
F.css("#duoNav button,.tabbar button{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}@media (pointer:coarse){.mctx button{min-height:48px;font-size:16px;padding:8px 16px}.mctx .mci{width:24px;height:24px}.mctx .mci svg{width:21px;height:21px}}");
})();
