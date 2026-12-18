/* Fußzeile der Auslandsshops (Prüfung 18.12.2026): print.html enthält die österreichische Fußzeile (EPS, Rechnung für Firmen, „Lieferung in ganz Österreich“,
   Cricket-Feuerzeug). Im Ausland gilt: nur Vorkasse online (Karte, Apple Pay, Banküberweisung über Mollie – keine Rechnung, kein EPS, kein PayPal), nur Firmen,
   Lieferung ins Land des Shops, Links nur auf Produkte, die dorthin geliefert werden. Eigennamen (FS Creative, Simon Felder, Gaschurn, Montafon) bleiben unübersetzt.
   pre(): deutsches HTML vor Links/Wörterbuch (Produkt-Links tauschen/weglassen), post(): fertig übersetztes HTML (Texte direkt in der Landessprache, data-noi18n). */
"use strict";
const T = {
  fr: { bank: "Virement bancaire (paiement anticipé)", svc: "Aide & service", legal: "Informations légales",
    brand: "Créez vos imprimés en ligne, voyez le prix immédiatement et commandez – avec contrôle automatique des fichiers. Agence de communication à Gaschurn, Montafon (AT) – livraison en France, uniquement pour les entreprises." },
  cs: { bank: "Bankovní převod (platba předem)", svc: "Pomoc a služby", legal: "Právní informace",
    brand: "Navrhněte tiskoviny online, hned uvidíte cenu a objednáte – s automatickou kontrolou dat. Reklamní agentura z obce Gaschurn, Montafon (AT) – doprava do Česka, pouze pro firmy." },
  et: { bank: "Pangaülekanne (ettemaks)", svc: "Abi ja teenindus", legal: "Õiguslik teave",
    brand: "Kujundage trükised veebis, näete hinda kohe ja tellite – automaatse failikontrolliga. Reklaamiagentuur: Gaschurn, Montafon (AT) – tarne Eestisse, ainult ettevõtetele." },
  it: { bank: "Bonifico bancario (pagamento anticipato)", svc: "Assistenza", legal: "Note legali",
    brand: "Crei i Suoi stampati online, veda subito il prezzo e ordini – con controllo automatico dei file. Agenzia pubblicitaria di Gaschurn, Montafon (AT) – consegna in Italia, solo per aziende." },
  es: { bank: "Transferencia bancaria (pago por adelantado)", svc: "Ayuda y servicio", legal: "Información legal",
    brand: "Diseñe sus impresos online, vea el precio al instante y haga su pedido, con revisión automática de archivos. Agencia de publicidad de Gaschurn, Montafon (AT) – envío a España, solo para empresas." },
  pl: { bank: "Przelew bankowy (przedpłata)", svc: "Pomoc i obsługa", legal: "Informacje prawne",
    brand: "Druki online: projekt, cena od razu i zamówienie – z automatyczną kontrolą plików. Agencja reklamowa z Gaschurn, Montafon (AT) – dostawa do Polski, tylko dla firm." },
  pt: { bank: "Transferência bancária (pagamento antecipado)", svc: "Ajuda e apoio", legal: "Informação legal",
    brand: "Crie impressos online, veja o preço de imediato e encomende – com verificação automática dos ficheiros. Agência de publicidade de Gaschurn, Montafon (AT) – envio para Portugal, apenas para empresas." },
  sv: { bank: "Banköverföring (förskottsbetalning)", svc: "Hjälp & service", legal: "Juridisk information",
    brand: "Skapa trycksaker online, se priset direkt och beställ – med automatisk filkontroll. Reklambyrå från Gaschurn, Montafon (AT) – leverans till Sverige, endast till företag." },
  da: { bank: "Bankoverførsel (forudbetaling)", svc: "Hjælp & service", legal: "Juridisk information",
    brand: "Design tryksager online, se prisen med det samme og bestil – med automatisk filkontrol. Reklamebureau fra Gaschurn, Montafon (AT) – levering til Danmark, kun til virksomheder." },
  nl: { bank: "Bankoverschrijving (vooruitbetaling)", svc: "Hulp & service", legal: "Juridische informatie",
    brand: "Ontwerp drukwerk online, zie meteen de prijs en bestel – met automatische bestandscontrole. Reclamebureau uit Gaschurn, Montafon (AT) – levering in België, alleen aan bedrijven." },
  fi: { bank: "Tilisiirto (ennakkomaksu)", svc: "Ohjeet ja palvelu", legal: "Oikeudelliset tiedot",
    brand: "Suunnittele painotuotteet verkossa, näe hinta heti ja tilaa – automaattisella tiedostotarkistuksella. Mainostoimisto: Gaschurn, Montafon (AT) – toimitus Suomeen vain yrityksille." },
  sk: { bank: "Bankový prevod (platba vopred)", svc: "Pomoc a služby", legal: "Právne informácie",
    brand: "Navrhnite tlačoviny online, hneď uvidíte cenu a objednáte – s automatickou kontrolou dát. Reklamná agentúra z obce Gaschurn, Montafon (AT) – doprava na Slovensko, len pre firmy." },
  hu: { bank: "Banki átutalás (előre fizetés)", svc: "Segítség és szolgáltatás", legal: "Jogi információk",
    brand: "Tervezze meg nyomdai termékeit online, azonnal látja az árat, és rendelhet – automatikus fájlellenőrzéssel. Reklámügynökség: Gaschurn, Montafon (AT) – szállítás Magyarországra, kizárólag cégeknek." },
  sl: { bank: "Bančno nakazilo (predplačilo)", svc: "Pomoč in storitve", legal: "Pravne informacije",
    brand: "Oblikujte tiskovine na spletu, takoj vidite ceno in naročite – s samodejnim preverjanjem datotek. Oglaševalska agencija iz kraja Gaschurn, Montafon (AT) – dostava v Slovenijo, samo za podjetja." },
  hr: { bank: "Bankovna uplata (plaćanje unaprijed)", svc: "Pomoć i usluge", legal: "Pravne informacije",
    brand: "Dizajnirajte tiskanice online, odmah vidite cijenu i naručite – uz automatsku provjeru datoteka. Agencija za oglašavanje iz mjesta Gaschurn, Montafon (AT) – dostava u Hrvatsku, samo za tvrtke." },
  ro: { bank: "Transfer bancar (plată în avans)", svc: "Ajutor și servicii", legal: "Informații legale",
    brand: "Creați materiale tipărite online, vedeți prețul imediat și comandați – cu verificare automată a fișierelor. Agenție de publicitate din Gaschurn, Montafon (AT) – livrare în România, doar pentru firme." },
  bg: { bank: "Банков превод (авансово плащане)", svc: "Помощ и обслужване", legal: "Правна информация",
    brand: "Проектирайте печатни материали онлайн, вижте цената веднага и поръчайте – с автоматична проверка на файловете. Рекламна агенция от Gaschurn, Montafon (AT) – доставка до България, само за фирми." },
  el: { bank: "Τραπεζική μεταφορά (προπληρωμή)", svc: "Βοήθεια & εξυπηρέτηση", legal: "Νομικές πληροφορίες",
    brand: "Σχεδιάστε έντυπα online, δείτε αμέσως την τιμή και παραγγείλτε – με αυτόματο έλεγχο αρχείων. Διαφημιστική εταιρεία από το Gaschurn, Montafon (AT) – παράδοση στην Ελλάδα, μόνο για επιχειρήσεις." },
  lv: { bank: "Bankas pārskaitījums (priekšapmaksa)", svc: "Palīdzība un serviss", legal: "Juridiskā informācija",
    brand: "Veidojiet drukas produktus tiešsaistē, uzreiz redziet cenu un pasūtiet – ar automātisku failu pārbaudi. Reklāmas aģentūra no Gaschurn, Montafon (AT) – piegāde uz Latviju, tikai uzņēmumiem." },
  lt: { bank: "Banko pavedimas (išankstinis mokėjimas)", svc: "Pagalba ir paslaugos", legal: "Teisinė informacija",
    brand: "Kurkite spaudinius internetu, iš karto matykite kainą ir užsakykite – su automatine failų patikra. Reklamos agentūra iš Gaschurn, Montafon (AT) – pristatymas į Lietuvą, tik įmonėms." },
  en: { bank: "Bank transfer (prepayment)", svc: "Help & service", legal: "Legal information",
    brand: "Design print products online, see the price instantly and order – with automatic file check. Advertising agency from Gaschurn, Montafon (AT) – delivery to Ireland, Malta, Cyprus, Estonia, Latvia, Lithuania, Bulgaria, Croatia and Slovenia, for businesses only." } };
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Footer-Bereich (nur dort wird getauscht): <footer class="ps-foot …"> … </footer>
const inFoot = (html, f) => html.replace(/<footer class="ps-foot[\s\S]*?<\/footer>/, x => f(x));
/* vor Links + Wörterbuch: Produkt-Links der Fußzeile prüfen. ok(slug) → true (bleibt), false (Listeneintrag weg) oder ein anderer Slug (Link tauschen,
   z. B. Cricket-Feuerzeug → BIC-Feuerzeug) */
function pre(html, ok) {
  return inFoot(html, f => f.replace(/<li><a href="\/print\/([\w-]+)">([^<]*)<\/a><\/li>/g, (x, sl, txt) => {
    const r = ok(sl); if (r === true || r == null) return x; if (!r) return ""; return '<li><a href="/print/' + r + '">' + txt + "</a></li>"; }));
}
// nach dem Wörterbuch: Zahlarten, Firmentext, Service-Überschrift, Rechtliches (Texte schon in der Landessprache, vom Wörterbuch im Browser ausgenommen)
function post(html, lg) {
  const L = T[lg]; if (!L) return html;
  return inFoot(html, f => f
    .replace(/(<div class="ps-fpay")>(<span>[^<]*<\/span>)(?:<b>[^<]*<\/b>)+/, (x, a, s) => a + " data-noi18n>" + s + ["Visa", "Mastercard", "Apple Pay", L.bank].map(b => "<b>" + esc(b) + "</b>").join(""))
    .replace(/(<div class="ps-fbrand">[\s\S]*?<\/a>\s*)<p>[\s\S]*?<\/p>/, (x, a) => a + "<p data-noi18n>" + esc(L.brand) + "</p>")
    .replace(/<nav aria-label="[^"]*"><h3>[^<]*<\/h3>(?=<ul><li><a href="[^"]*#so-gehts")/, () => '<nav aria-label="' + esc(L.svc) + '"><h3 data-noi18n>' + esc(L.svc) + "</h3>")
    .replace(/(<div class="ps-flegal">)<span>[^<]*?(20\d\d)[^<]*<\/span><nav aria-label="[^"]*">/, (x, a, y) => a + "<span data-noi18n>© " + y + " FS Creative · Simon Felder · Gaschurn, Montafon (AT)</span><nav aria-label=\"" + esc(L.legal) + '">'));
}
module.exports = { T, pre, post };
