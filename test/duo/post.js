/* Postfach, Chat, WhatsApp, FS Cloud und VIW Cloud am iPhone Duo (auf- und zugeklappt), mit echten Tippern */
"use strict";
const FX = require("./fix-post.js");
module.exports = async (h) => {
  const { assert } = h;
  const open = async (v, o) => { await h.open(v, o); await h.ev("var s=document.getElementById('fsSplash');if(s)s.remove()"); };
  const da = async (css) => { for (let i = 0; i < 40; i++) { if (await h.ev("return !!document.querySelector(" + JSON.stringify(css) + ")")) return; await h.wait(100); } assert.fail("fehlt: " + css); };
  const box = (css) => h.ev("var e=document.querySelector(" + JSON.stringify(css) + ");if(!e)return null;var b=e.getBoundingClientRect();return {x:b.left,y:b.top,r:b.right,u:b.bottom,w:b.width,h:b.height,H:innerHeight,W:innerWidth}");
  const gut = async (wo) => { const c = await h.check(); assert.ok(c.over <= 1, wo + ": ragt " + c.over + " px hinaus"); };
  const gross = async (css, min) => { const b = await h.ev("return [].map.call(document.querySelectorAll(" + JSON.stringify(css) + "),function(e){var b=e.getBoundingClientRect();return [b.width,b.height]}).filter(function(b){return b[0]})"); assert.ok(b.length, "nicht sichtbar: " + css); b.forEach((x) => assert.ok(x[0] >= (min || 40) - .5 && x[1] >= (min || 40) - .5, css + " nur " + x.map(Math.round).join("×"))); };
  const drin = async (css) => { const b = await box(css); assert.ok(b && b.w && b.y >= -1 && b.u <= b.H + 1 && b.x >= -1 && b.r <= b.W + 1, css + " nicht im Bild: " + JSON.stringify(b)); return b; };

  for (const zu of [0, 1]) {
    const Z = zu ? "zu" : "auf";
    await h.t("Chat " + Z, async () => {
      const n = h.writes.length; await open("chat", { zu }); await h.ev("FSC.actions.chmode('web')"); await da('.ch-c[data-act="chopen:c1"]'); await gut("Liste");
      if (!zu) { const a = await drin(".ch-app"); assert.ok(a.h > 600, "Chat füllt die Höhe: " + a.h); }
      await h.tap('.ch-c[data-act="chopen:c1"]'); await da("#chText"); await h.wait(300);
      await drin(".ch-comp"); await drin(".ch-hd"); await gut("Unterhaltung"); await gross(".ch-comp .btn"); await gross(".ch-morebtn");
      assert.strictEqual(await h.ev("return document.activeElement.id==='chText'"), false, "Tastatur öffnet sich nicht von selbst");
      await h.tap(".ch-morebtn"); await drin('.ch-x [data-act="chdel"],.ch-x .btn.danger'); await h.tap(".ch-morebtn");
      await h.size(Z + "-tast"); await h.ev("document.getElementById('chText').focus()"); await h.wait(150); await drin("#chText"); assert.ok((await box(".ch-msgs,.ch-th,.ch-log") || { h: 99 }).h > 80);
      await h.size(Z); assert.strictEqual(h.writes.slice(n).filter((w) => /send|reply|delete/.test(JSON.stringify(w))).length, 0);
      const enter = "var t=document.getElementById('chText'),o=FSC.forms.chsend,k=0;FSC.forms.chsend=function(){k++};t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));FSC.forms.chsend=o;return k";
      assert.strictEqual(await h.ev(enter), 0, "Finger: Enter macht eine neue Zeile");
      if (zu) { await h.ev("FSC.actions.chback()"); await h.wait(200); await gross(".ch-such"); await h.tap(".ch-such"); await h.wait(300); assert.ok(await h.ev("return !!document.querySelector('.cmdk,[role=dialog] input[type=search],#searchHost input,.srch input,input:focus')"), "Suche geht auf"); }
    });
    if (zu) await h.t("Chat im schmalen Fenster am Mac", async () => {
      await h.send("Emulation.setTouchEmulationEnabled", { enabled: false });
      try { await h.size([880, 800]); await open("chat", {}); await h.size([880, 800]); await h.ev("FSC.actions.chmode('web')"); await da('.ch-c[data-act="chopen:c1"]'); await h.ev("FSC.actions.chopen('c1')"); await da("#chText");
        assert.match(await h.ev("return document.getElementById('chText').placeholder"), /Enter = senden/);
        assert.strictEqual(await h.ev("var t=document.getElementById('chText'),o=FSC.forms.chsend,k=0;FSC.forms.chsend=function(){k++};t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));FSC.forms.chsend=o;return k"), 1, "Maus: Enter sendet");
      } finally { await h.send("Emulation.setTouchEmulationEnabled", { enabled: true }); }
    });
    await h.t("WhatsApp " + Z, async () => {
      await open("chat", { zu }); await h.ev("FSC.actions.chmode('wa')"); await da(".wa-app .ch-c"); await gut("Liste"); await h.tap(".wa-app .ch-c"); await h.wait(400); await gut("Verlauf"); await drin(".wa-app .ch-hd"); await gross("[data-act=wadel]");
      assert.strictEqual(await h.ev("return [].filter.call(document.querySelectorAll('.wa-app .ch-hd .t>*'),function(e){return e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2}).length"), 0, "Name und Nummer ganz lesbar");
      await h.ev("FSC.actions.chmode('web')");
    });
    await h.t("FS Cloud " + Z, async () => {
      const n = h.writes.length; await open("uploads", { zu }); await da(".up-tab"); await gut("Übersicht"); await h.wait(300); assert.strictEqual(h.writes.length, n, "Öffnen der Seite markiert nichts als gesehen"); await h.tap('.up-tab[data-act="upsel:u2"]'); await h.wait(900);
      const w = await box(".up-wrap"); assert.ok(w.y >= 0 && w.y < 140, "gewählter Ordner steht oben: " + w.y); if (!zu) assert.ok(w.x > 250, "Ordner rechts neben der Liste");
      await gross(".up-r .btn"); await h.ev("document.querySelector('.up-f').scrollIntoView({block:'center'})"); await h.wait(300); await h.tap(".up-f .up-m"); assert.match(await h.ev("return document.querySelector('.mctx').textContent"), /Datei löschen/); await h.ev("document.body.click()");
      assert.strictEqual(await h.ev("return [].filter.call(document.querySelectorAll('.up-end'),function(e){return e.getClientRects().length>1}).length"), 0, "Dateiendung nicht getrennt");
      if (zu) { await h.size("zu-tast"); await h.ev("document.querySelector('.up-cf textarea').focus()"); await h.wait(200); assert.strictEqual(await h.ev("return getComputedStyle(document.querySelector('.mfabx')).display"), "none", "Knopf verdeckt Senden nicht"); await h.size("zu"); }
      assert.strictEqual(await h.ev("return /hierher ziehen/.test(document.querySelector('.view-uploads').innerText)"), false);
      assert.strictEqual(h.writes.slice(n).filter((x) => !(x.b && x.b.op === "seen")).length, 0, "nur Ansehen");
    });
    await h.t("VIW Cloud " + Z, async () => {
      const n = h.writes.length; await open("viw", { zu }); await h.ev("FSC.actions.viwgo('/')"); await da(".vw-row"); await h.wait(300); await gut("Liste"); await gross(".vw-row .btn.icon"); await gross(".vw-row .vw-ck", 30);
      if (!zu) { const k = await box(".view-viw>.head"); assert.ok(k.h <= 64, "Kopf in einer Zeile: " + k.h); await gross(".vw-hm"); await h.tap(".vw-hm"); assert.match(await h.ev("return document.querySelector('.mctx').textContent"), /Abmelden/); await h.ev("document.body.click()"); }
      await h.tap(".vw-row:nth-of-type(2) .vw-sub, .vw-row .vw-nm"); await h.wait(500); assert.ok(await h.ev("return document.querySelectorAll('.vw-cr').length>1"), "Ordner öffnet per Tipp auf die Zeile");
      assert.strictEqual(h.writes.length, n);
    });
    await h.t("Postfach " + Z, async () => {
      await open("post", { zu }); await h.ev("FSC.M.store.messages=FSC.M.store.messages.concat(" + JSON.stringify(FX.mails) + ");FSC._forceRender=true;FSC.render()"); await gut("Liste");
      await h.tap('.mrow2[data-mid="m1"]'); await h.wait(500); await gut("Mail"); await gross(".att>.attm"); await h.tap(".att>.attm"); assert.match(await h.ev("return document.querySelector('.mctx').textContent"), /Als Beleg erfassen/); await h.ev("document.body.click()");
      await h.ev("FSC.M.reply(FSC.M.find('m1'),'reply')"); await h.wait(500); await h.size(Z + "-tast"); await h.wait(300);
      const t = await drin("#mcBody"); assert.ok(t.h > 150, "Text beim Tippen: " + t.h); await drin(".mcsend-top"); await h.size(Z); await h.ev("FSC.actions.mcclose('')"); await h.wait(400);
      await h.ev("FSC.UI.msel=null;FSC.UI.mpick={m1:1,x0:1};FSC._forceRender=true;FSC.render()"); await h.wait(200); await drin(zu ? ".mselbar" : ".mbulk"); await gut("Auswahl"); await gross((zu ? ".mselbar button" : ".mbulk .btn"));
      if (!zu) { await h.ev("FSC.UI.mpick={};FSC.UI.mq='beispiel';FSC._forceRender=true;FSC.render()"); await h.wait(500); await drin(".msline [data-act=msrall]"); assert.strictEqual(await h.ev("return document.querySelectorAll('.msinfo').length"), 1); }
      await h.ev("FSC.UI.mpick={};FSC.UI.mq='';FSC._forceRender=true;FSC.render()");
      assert.strictEqual(h.writes.filter((w) => /mail-send|"(trash|move|spam)"/.test(JSON.stringify(w))).length, 0);
    });
    await h.t("Verfassen mit Tastatur, Cursor im Kopf " + Z, async () => {
      await open("post", { zu }); await h.ev("FSC.compose({})"); await h.wait(400); await h.size(Z + "-tast"); await h.ev("document.getElementById('mcSubj').focus()"); await h.wait(300);
      const f = await box(".mcfields"), t = await box("#mcBody"), l = await box(".mcfields label"); assert.ok(f.h < 125, "Felder dicht: " + f.h); assert.ok(l.x >= 14, "Abstand links: " + l.x); assert.ok(t.h > 110, "Text sichtbar: " + t.h); await h.size(Z);
    });
  }
  await h.t("Schnellantwort geht beim Zuklappen mit", async () => {
    await open("post", {}); await h.ev("localStorage.clear()"); const drafts = () => h.ev("return FSC.M.draftItems().map(function(d){return (d.dr.text.match(/angefangener/g)||[]).length})");
    await h.tap('.mrow2[data-mid="m1"]'); await h.wait(500); await h.ev("var t=document.getElementById('mqr');t.value='Mein angefangener Text';t.dispatchEvent(new Event('input',{bubbles:true}))");
    await h.size("zu"); await h.wait(300); await h.ev("FSC.M.reply(FSC.M.find('m1'),'reply')"); await h.wait(400); await h.shot("qr-zu");
    assert.match(await h.ev("return document.getElementById('mcBody').innerText"), /^Mein angefangener Text/); assert.strictEqual(await h.ev("return FSC.UI.mqr"), "");
    await h.ev("FSC.actions.mcclose('')"); await h.wait(400); assert.deepStrictEqual(await drafts(), [1], "bleibt ungeändert als Entwurf");
    await h.ev("FSC.M.reply(FSC.M.find('m1'),'reply')"); await h.wait(300); assert.doesNotMatch(await h.ev("return document.getElementById('mcBody').innerText"), /angefangener/); await h.ev("FSC.actions.mcclose('')"); await h.wait(300); assert.deepStrictEqual(await drafts(), [1], "nicht doppelt");
    await h.size("auf"); await h.wait(300); assert.strictEqual(await h.ev("return (document.getElementById('mqr')||{value:''}).value"), ""); await h.ev("localStorage.clear()");
  });
};
