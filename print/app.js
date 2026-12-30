/* FS Creative Druckshop – Ablauf auf /print: 1 Produkt → 2 Optionen & Menge (Live-Preis) → 3 Gestalten/Hochladen → 4 Warenkorb → 5 Adresse → 6 Prüfen & Bezahlen.
   Warenkorb: localStorage (30 Tage), bei Anmeldung zusätzlich im Kundenkonto. Kundenkonto (Login, Registrierung mit Mail-Code, Profil, Bestellungen) unter /print?konto.
   Preise kommen immer vom Server (/print/api/price), bestellt wird über /print/api/checkout (alle Positionen, eine Zahlung); der Designer (/print/designer.js) wird erst in Schritt 3 geladen.
   Produktarten (kind): flat (Drucksachen, auch eigenes Format), banner (Wunschgröße in cm), textile (Logo je Druckposition, Größen-Mix), promo (Logo auf Druckfläche).
   Produkte, Bilder und Kategorien stammen von Print.com (Sortiment im Cockpit freigeschaltet); allgemeine Produkte werden erst beim Öffnen geladen (/print/api/product). */
(function () {
  "use strict";
  /* Shops im Ausland (Simon 02.12.2026 Frankreich, 16.12.2026 allgemein + Tschechien): gleiche App, eigene Sprache. Sichtbare Texte übersetzt print/i18n-<lang>.js
     im DOM (Wörterbuch, nur auf /print/fr bzw. /print/cz geladen) – hier nur, was die App selbst wissen muss: Pfade, Sprache für die API (fr: Produktdaten aus
     dem französischen CMS; cs: deutscher Katalog, das Wörterbuch übersetzt), Zahlen/Datum im Landesformat, Land fest, nur Firmen mit UID des Landes.
     FRS = „Shop im Ausland“ (fr oder cs) – der Name bleibt, weil die App ihn an vielen Stellen verwendet. Ohne PS_LANG bleibt alles wie bisher. */
  var LANGS = { fr: { base: "/print/fr", loc: "fr-FR", cc: "FR", map: { hilfe: "aide", kontakt: "contact", agb: "cgv" }, ds: "/print/fr/confidentialite", imp: "/print/fr/mentions-legales", cms: 1 },
    cs: { base: "/print/cz", loc: "cs-CZ", cc: "CZ", map: { hilfe: "napoveda", kontakt: "kontakt", agb: "obchodni-podminky" }, ds: "/print/cz/ochrana-osobnich-udaju", imp: "/print/cz/tiraz" },
    et: { base: "/print/ee", loc: "et-EE", cc: "EE", map: { hilfe: "abi", kontakt: "kontakt", agb: "muugitingimused" }, ds: "/print/ee/privaatsus", imp: "/print/ee/ettevotte-andmed" },
    it: { base: "/print/it", loc: "it-IT", cc: "IT", map: { hilfe: "aiuto", kontakt: "contatti", agb: "condizioni-di-vendita" }, ds: "/print/it/privacy", imp: "/print/it/note-legali", cms: 1 },
    /* Spanien, Polen, Portugal, Schweden, Dänemark (Simon 17.12.2026): Sprachkarte mit allem, was die App selbst in der Landessprache zeigt
       (mon/wd: Kalender, ship: Lieferhinweis, tax: Steuerhinweis eu3, hint/sub/uidL/uidPh: Adressformular); cms: Produktdaten aus dem Print.com-CMS der Sprache */
    es: { base: "/print/es", loc: "es-ES", cc: "ES", map: { hilfe: "ayuda", kontakt: "contacto", agb: "condiciones-de-venta" }, ds: "/print/es/privacidad", imp: "/print/es/aviso-legal", cms: 1,
      mon: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"], wd: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"],
      ship: "Envío a España incluido", tax: "sin IVA – operación triangular intracomunitaria: el IVA lo liquida el destinatario (inversión del sujeto pasivo)",
      hint: "Obligatorio – se verifica automáticamente en la base de datos VIES de la UE. Precios sin IVA (operación triangular), pago anticipado online.",
      sub: "Entregamos en esta dirección – o indique abajo otra dirección de entrega en España. Tienda reservada a empresas con NIF-IVA español válido (ES…); operación triangular, el IVA lo liquida el destinatario (inversión del sujeto pasivo). Pago anticipado online.",
      uidL: "NIF-IVA (ES…) *", uidPh: "p. ej. ESB12345678" },
    pl: { base: "/print/pl", loc: "pl-PL", cc: "PL", map: { hilfe: "pomoc", kontakt: "kontakt", agb: "regulamin" }, ds: "/print/pl/polityka-prywatnosci", imp: "/print/pl/nota-prawna",
      mon: ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"], wd: ["nd.", "pn.", "wt.", "śr.", "czw.", "pt.", "sob."],
      ship: "Dostawa do Polski w cenie", tax: "netto bez VAT – wewnątrzwspólnotowa transakcja trójstronna: VAT rozlicza nabywca (odwrotne obciążenie)",
      hint: "Obowiązkowo – sprawdzamy automatycznie w unijnej bazie VIES. Ceny netto bez VAT (transakcja trójstronna), przedpłata online.",
      sub: "Dostarczymy pod ten adres – lub prosimy podać poniżej inny adres dostawy w Polsce. Sklep wyłącznie dla firm z ważnym polskim numerem NIP UE (PL…); transakcja trójstronna, VAT rozlicza nabywca. Przedpłata online.",
      uidL: "NIP UE (PL…) *", uidPh: "np. PL1234567890" },
    pt: { base: "/print/pt", loc: "pt-PT", cc: "PT", map: { hilfe: "ajuda", kontakt: "contactos", agb: "condicoes-de-venda" }, ds: "/print/pt/privacidade", imp: "/print/pt/informacao-legal",
      mon: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"], wd: ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"],
      ship: "Envio para Portugal incluído", tax: "sem IVA – operação triangular intracomunitária: IVA autoliquidado pelo adquirente",
      hint: "Obrigatório – verificado automaticamente na base de dados VIES da UE. Preços sem IVA (operação triangular), pagamento antecipado online.",
      sub: "Entregamos nesta morada – ou indique abaixo outra morada de entrega em Portugal. Loja reservada a empresas com NIF intracomunitário português válido (PT…); operação triangular, o IVA é autoliquidado pelo adquirente. Pagamento antecipado online.",
      uidL: "NIF intracomunitário (PT…) *", uidPh: "p. ex. PT123456789" },
    sv: { base: "/print/se", loc: "sv-SE", cc: "SE", map: { hilfe: "hjalp", kontakt: "kontakt", agb: "kopvillkor" }, ds: "/print/se/integritetspolicy", imp: "/print/se/foretagsinformation", cms: 1,
      mon: ["jan.", "feb.", "mars", "apr.", "maj", "juni", "juli", "aug.", "sep.", "okt.", "nov.", "dec."], wd: ["sön", "mån", "tis", "ons", "tors", "fre", "lör"],
      ship: "Frakt till Sverige ingår", tax: "exkl. moms – unionsintern trepartshandel: köparen redovisar momsen (omvänd betalningsskyldighet)",
      hint: "Obligatoriskt – kontrolleras automatiskt i EU-databasen VIES. Priser exkl. moms (trepartshandel), förskottsbetalning online.",
      sub: "Vi levererar till den här adressen – eller ange en annan leveransadress i Sverige nedan. Butiken är endast för företag med giltigt svenskt momsregistreringsnummer (SE…); trepartshandel, köparen redovisar momsen. Förskottsbetalning online.",
      uidL: "Momsregistreringsnummer (SE…) *", uidPh: "t.ex. SE123456789001" },
    da: { base: "/print/dk", loc: "da-DK", cc: "DK", map: { hilfe: "hjaelp", kontakt: "kontakt", agb: "handelsbetingelser" }, ds: "/print/dk/privatlivspolitik", imp: "/print/dk/virksomhedsoplysninger", cms: 1,
      mon: ["jan.", "feb.", "mar.", "apr.", "maj", "jun.", "jul.", "aug.", "sep.", "okt.", "nov.", "dec."], wd: ["søn.", "man.", "tir.", "ons.", "tor.", "fre.", "lør."],
      ship: "Levering til Danmark inkluderet", tax: "ekskl. moms – trekantshandel inden for EU: køber afregner momsen (omvendt betalingspligt)",
      hint: "Obligatorisk – kontrolleres automatisk i EU-databasen VIES. Priser ekskl. moms (trekantshandel), forudbetaling online.",
      sub: "Vi leverer til denne adresse – eller angiv en anden leveringsadresse i Danmark nedenfor. Butikken er kun for virksomheder med gyldigt dansk momsnummer (DK…); trekantshandel, køber afregner momsen. Forudbetaling online.",
      uidL: "Momsnummer (DK…) *", uidPh: "f.eks. DK12345678" },
    /* zweite Welle (Simon 17.12.2026): Belgien (nl, CMS), Finnland, Slowakei, Ungarn, Slowenien, Kroatien, Rumänien, Bulgarien, Griechenland, Lettland, Litauen (Wörterbuch),
       Englisch für Irland/Malta/Zypern (CMS en). ccs = mehrere Lieferländer (Länderauswahl im Adressformular), Rechnungs- = Lieferland bleibt Pflicht. */
    nl: { base: "/print/be", loc: "nl-BE", cc: "BE", map: { hilfe: "hulp", kontakt: "contact", agb: "algemene-voorwaarden" }, ds: "/print/be/privacybeleid", imp: "/print/be/wettelijke-vermeldingen", cms: 1,
      mon: ["jan.", "feb.", "mrt.", "apr.", "mei", "jun.", "jul.", "aug.", "sep.", "okt.", "nov.", "dec."], wd: ["zo", "ma", "di", "wo", "do", "vr", "za"],
      ship: "Levering in België inbegrepen", tax: "excl. btw – intracommunautaire driehoeksverrichting: btw verlegd naar de afnemer",
      hint: "Verplicht – wordt automatisch gecontroleerd in de EU-databank VIES. Prijzen excl. btw (driehoeksverrichting), vooraf online betalen.",
      sub: "We leveren op dit adres – of vermeld hieronder een ander leveradres in België. Shop alleen voor bedrijven met een geldig Belgisch btw-nummer (BE…); driehoeksverrichting, de btw is verschuldigd door de afnemer (verlegging van heffing). Vooraf online betalen.",
      uidL: "Btw-nummer (BE…) *", uidPh: "bijv. BE0123456789" },
    fi: { base: "/print/fi", loc: "fi-FI", cc: "FI", map: { hilfe: "ohjeet", kontakt: "yhteystiedot", agb: "toimitusehdot" }, ds: "/print/fi/tietosuojaseloste", imp: "/print/fi/yritystiedot",
      mon: ["tammi", "helmi", "maalis", "huhti", "touko", "kesä", "heinä", "elo", "syys", "loka", "marras", "joulu"], wd: ["su", "ma", "ti", "ke", "to", "pe", "la"],
      ship: "Toimitus Suomeen sisältyy", tax: "alv 0 % – yhteisöjen sisäinen kolmikantakauppa: ostaja suorittaa arvonlisäveron (käännetty verovelvollisuus)",
      hint: "Pakollinen – tarkistetaan automaattisesti EU:n VIES-tietokannasta. Hinnat alv 0 % (kolmikantakauppa), ennakkomaksu verkossa.",
      sub: "Toimitamme tähän osoitteeseen – tai anna alla toinen toimitusosoite Suomessa. Kauppa on vain yrityksille, joilla on voimassa oleva suomalainen ALV-tunniste (FI…); kolmikantakauppa, ostaja suorittaa arvonlisäveron. Ennakkomaksu verkossa.",
      uidL: "ALV-tunniste (FI…) *", uidPh: "esim. FI12345678" },
    sk: { base: "/print/sk", loc: "sk-SK", cc: "SK", map: { hilfe: "pomoc", kontakt: "kontakt", agb: "obchodne-podmienky" }, ds: "/print/sk/ochrana-osobnych-udajov", imp: "/print/sk/prevadzkovatel",
      mon: ["jan.", "feb.", "mar.", "apr.", "máj", "jún", "júl", "aug.", "sep.", "okt.", "nov.", "dec."], wd: ["ne", "po", "ut", "st", "št", "pi", "so"],
      ship: "Doprava na Slovensko v cene", tax: "bez DPH – trojstranný obchod v rámci EÚ: daň odvedie príjemca (prenesenie daňovej povinnosti)",
      hint: "Povinné – automaticky overujeme v databáze EÚ VIES. Ceny bez DPH (trojstranný obchod), platba vopred online.",
      sub: "Doručíme na túto adresu – alebo nižšie uveďte inú dodaciu adresu na Slovensku. E-shop je určený len firmám s platným slovenským IČ DPH (SK…); trojstranný obchod, daň odvedie príjemca. Platba vopred online.",
      uidL: "IČ DPH (SK…) *", uidPh: "napr. SK1234567890" },
    hu: { base: "/print/hu", loc: "hu-HU", cc: "HU", map: { hilfe: "sugo", kontakt: "kapcsolat", agb: "aszf" }, ds: "/print/hu/adatvedelem", imp: "/print/hu/impresszum",
      mon: ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."], wd: ["V", "H", "K", "Sze", "Cs", "P", "Szo"],
      ship: "A szállítás Magyarországra az árban", tax: "nettó, áfa nélkül – közösségen belüli háromszögügylet: az áfát a beszerző fizeti meg (fordított adózás)",
      hint: "Kötelező – automatikusan ellenőrizzük az uniós VIES adatbázisban. Nettó árak áfa nélkül (háromszögügylet), előre fizetés online.",
      sub: "Erre a címre szállítunk – vagy adjon meg alább másik magyarországi szállítási címet. A webáruház csak érvényes magyar közösségi adószámmal (HU…) rendelkező cégeknek szól; háromszögügylet, az áfát a beszerző fizeti meg. Előre fizetés online.",
      uidL: "Közösségi adószám (HU…) *", uidPh: "pl. HU12345678" },
    sl: { base: "/print/si", loc: "sl-SI", cc: "SI", map: { hilfe: "pomoc", kontakt: "kontakt", agb: "splosni-pogoji" }, ds: "/print/si/varstvo-osebnih-podatkov", imp: "/print/si/pravno-obvestilo",
      mon: ["jan.", "feb.", "mar.", "apr.", "maj", "jun.", "jul.", "avg.", "sep.", "okt.", "nov.", "dec."], wd: ["ned.", "pon.", "tor.", "sre.", "čet.", "pet.", "sob."],
      ship: "Dostava v Slovenijo vključena", tax: "brez DDV – tristranski posel znotraj Skupnosti: DDV obračuna prejemnik (obrnjena davčna obveznost)",
      hint: "Obvezno – samodejno preverimo v podatkovni zbirki EU VIES. Cene brez DDV (tristranski posel), plačilo vnaprej prek spleta.",
      sub: "Dostavimo na ta naslov – ali spodaj vnesite drug naslov za dostavo v Sloveniji. Trgovina je samo za podjetja z veljavno slovensko ID-številko za DDV (SI…); tristranski posel, DDV obračuna prejemnik. Plačilo vnaprej prek spleta.",
      uidL: "ID za DDV (SI…) *", uidPh: "npr. SI12345678" },
    hr: { base: "/print/hr", loc: "hr-HR", cc: "HR", map: { hilfe: "pomoc", kontakt: "kontakt", agb: "uvjeti-poslovanja" }, ds: "/print/hr/politika-privatnosti", imp: "/print/hr/impresum",
      mon: ["sij", "velj", "ožu", "tra", "svi", "lip", "srp", "kol", "ruj", "lis", "stu", "pro"], wd: ["ned", "pon", "uto", "sri", "čet", "pet", "sub"],
      ship: "Dostava u Hrvatsku uključena", tax: "bez PDV-a – trostrani posao unutar Zajednice: PDV obračunava primatelj (prijenos porezne obveze)",
      hint: "Obavezno – automatski provjeravamo u EU bazi VIES. Cijene bez PDV-a (trostrani posao), plaćanje unaprijed online.",
      sub: "Dostavljamo na ovu adresu – ili u nastavku unesite drugu adresu za dostavu u Hrvatskoj. Trgovina je samo za tvrtke s važećim hrvatskim PDV ID brojem (HR…); trostrani posao, PDV obračunava primatelj. Plaćanje unaprijed online.",
      uidL: "PDV ID broj (HR…) *", uidPh: "npr. HR12345678901" },
    ro: { base: "/print/ro", loc: "ro-RO", cc: "RO", map: { hilfe: "ajutor", kontakt: "contact", agb: "termeni-si-conditii" }, ds: "/print/ro/politica-de-confidentialitate", imp: "/print/ro/informatii-legale",
      mon: ["ian.", "feb.", "mar.", "apr.", "mai", "iun.", "iul.", "aug.", "sept.", "oct.", "nov.", "dec."], wd: ["dum.", "lun.", "mar.", "mie.", "joi", "vin.", "sâm."],
      ship: "Livrarea în România inclusă", tax: "fără TVA – operațiune triunghiulară intracomunitară: TVA se datorează de beneficiar (taxare inversă)",
      hint: "Obligatoriu – se verifică automat în baza de date UE VIES. Prețuri fără TVA (operațiune triunghiulară), plată în avans online.",
      sub: "Livrăm la această adresă – sau indicați mai jos o altă adresă de livrare în România. Magazinul este destinat doar firmelor cu cod de TVA românesc valabil (RO…); operațiune triunghiulară, TVA se datorează de beneficiar. Plată în avans online.",
      uidL: "Cod de TVA (RO…) *", uidPh: "de ex. RO12345678" },
    bg: { base: "/print/bg", loc: "bg-BG", cc: "BG", map: { hilfe: "pomosht", kontakt: "kontakti", agb: "obshti-uslovia" }, ds: "/print/bg/poveritelnost", imp: "/print/bg/pravna-informatsia",
      mon: ["яну", "фев", "мар", "апр", "май", "юни", "юли", "авг", "сеп", "окт", "ное", "дек"], wd: ["нд", "пн", "вт", "ср", "чт", "пт", "сб"],
      ship: "Доставката до България е включена", tax: "без ДДС – вътреобщностна тристранна операция: ДДС се дължи от получателя (обратно начисляване)",
      hint: "Задължително – проверява се автоматично в базата данни на ЕС VIES. Цени без ДДС (тристранна операция), предплащане онлайн.",
      sub: "Доставяме на този адрес – или посочете по-долу друг адрес за доставка в България. Магазинът е само за фирми с валиден български ДДС номер (BG…); тристранна операция, ДДС се дължи от получателя. Предплащане онлайн.",
      uidL: "ДДС номер (BG…) *", uidPh: "напр. BG123456789" },
    el: { base: "/print/gr", loc: "el-GR", cc: "GR", map: { hilfe: "voitheia", kontakt: "epikoinonia", agb: "oroi-polisis" }, ds: "/print/gr/aporrito", imp: "/print/gr/nomiki-simeiosi",
      mon: ["Ιαν", "Φεβ", "Μαρ", "Απρ", "Μαΐ", "Ιουν", "Ιουλ", "Αυγ", "Σεπ", "Οκτ", "Νοε", "Δεκ"], wd: ["Κυρ", "Δευ", "Τρι", "Τετ", "Πεμ", "Παρ", "Σαβ"],
      ship: "Η αποστολή στην Ελλάδα περιλαμβάνεται", tax: "χωρίς ΦΠΑ – ενδοκοινοτική τριγωνική συναλλαγή: τον ΦΠΑ τον οφείλει ο λήπτης (αντίστροφη επιβάρυνση)",
      hint: "Υποχρεωτικό – ελέγχεται αυτόματα στη βάση δεδομένων VIES της ΕΕ. Τιμές χωρίς ΦΠΑ (τριγωνική συναλλαγή), προπληρωμή online.",
      sub: "Παραδίδουμε σε αυτή τη διεύθυνση – ή δηλώστε παρακάτω άλλη διεύθυνση παράδοσης στην Ελλάδα. Το κατάστημα απευθύνεται μόνο σε επιχειρήσεις με έγκυρο ελληνικό ΑΦΜ (EL…)· τριγωνική συναλλαγή, τον ΦΠΑ τον οφείλει ο λήπτης. Προπληρωμή online.",
      uidL: "ΑΦΜ (EL…) *", uidPh: "π.χ. EL123456789" },
    lv: { base: "/print/lv", loc: "lv-LV", cc: "LV", map: { hilfe: "palidziba", kontakt: "kontakti", agb: "pardosanas-noteikumi" }, ds: "/print/lv/privatuma-politika", imp: "/print/lv/juridiska-informacija",
      mon: ["janv.", "febr.", "marts", "apr.", "maijs", "jūn.", "jūl.", "aug.", "sept.", "okt.", "nov.", "dec."], wd: ["svētd.", "pirmd.", "otrd.", "trešd.", "ceturtd.", "piektd.", "sestd."],
      ship: "Piegāde uz Latviju iekļauta", tax: "bez PVN – Kopienas iekšējs trīspusējs darījums: PVN maksā saņēmējs (nodokļa apgrieztā maksāšana)",
      hint: "Obligāti – automātiski pārbaudām ES datubāzē VIES. Cenas bez PVN (trīspusējs darījums), priekšapmaksa tiešsaistē.",
      sub: "Piegādājam uz šo adresi – vai zemāk norādiet citu piegādes adresi Latvijā. Veikals paredzēts tikai uzņēmumiem ar derīgu Latvijas PVN numuru (LV…); trīspusējs darījums, PVN maksā saņēmējs. Priekšapmaksa tiešsaistē.",
      uidL: "PVN numurs (LV…) *", uidPh: "piem., LV12345678901" },
    lt: { base: "/print/lt", loc: "lt-LT", cc: "LT", map: { hilfe: "pagalba", kontakt: "kontaktai", agb: "pardavimo-salygos" }, ds: "/print/lt/privatumo-politika", imp: "/print/lt/teisine-informacija",
      mon: ["saus.", "vas.", "kov.", "bal.", "geg.", "birž.", "liep.", "rugp.", "rugs.", "spal.", "lapkr.", "gruod."], wd: ["sk", "pr", "an", "tr", "kt", "pn", "št"],
      ship: "Pristatymas į Lietuvą įskaičiuotas", tax: "be PVM – trišalis sandoris Bendrijos viduje: PVM moka pirkėjas (atvirkštinis apmokestinimas)",
      hint: "Privaloma – automatiškai tikriname ES duomenų bazėje VIES. Kainos be PVM (trišalis sandoris), išankstinis apmokėjimas internetu.",
      sub: "Pristatome šiuo adresu – arba žemiau nurodykite kitą pristatymo adresą Lietuvoje. Parduotuvė skirta tik įmonėms su galiojančiu Lietuvos PVM mokėtojo kodu (LT…); trišalis sandoris, PVM moka pirkėjas. Išankstinis apmokėjimas internetu.",
      uidL: "PVM mokėtojo kodas (LT…) *", uidPh: "pvz., LT123456789" },
    /* Englisch: neun Lieferländer – Länderauswahl im Adressformular, Texte je gewähltem Land über shipCc/uidCc/uidLCc.
       EE/LV/LT/BG/HR/SI (Simon 17.12.2026): Merchant Center erlaubt dort nur Englisch – die Landesshops /print/ee … bleiben Hauptsprache. */
    en: { base: "/print/en", loc: "en-IE", cc: "IE", ccs: ["IE", "MT", "CY", "EE", "LV", "LT", "BG", "HR", "SI"], map: { hilfe: "help", kontakt: "contact", agb: "terms-of-sale" }, ds: "/print/en/privacy", imp: "/print/en/legal-notice", cms: 1,
      mon: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      ship: "Delivery to your country included", tax: "excl. VAT – intra-Community triangular transaction: VAT is accounted for by the recipient (reverse charge)",
      shipCc: { IE: "Delivery to Ireland included", MT: "Delivery to Malta included", CY: "Delivery to Cyprus included", EE: "Delivery to Estonia included", LV: "Delivery to Latvia included",
        LT: "Delivery to Lithuania included", BG: "Delivery to Bulgaria included", HR: "Delivery to Croatia included", SI: "Delivery to Slovenia included" },
      hint: "Required – checked automatically in the EU VIES database. Prices excl. VAT (triangular transaction), payment in advance online.",
      sub: "We deliver to this address – or enter a different delivery address below (same country). Shop for businesses in Ireland, Malta, Cyprus, Estonia, Latvia, Lithuania, Bulgaria, Croatia and Slovenia with a valid VAT number of that country only; triangular transaction, VAT is accounted for by the recipient. Payment in advance online.",
      uidLCc: { IE: "VAT number (IE…) *", MT: "VAT number (MT…) *", CY: "VAT number (CY…) *", EE: "VAT number (EE…) *", LV: "VAT number (LV…) *", LT: "VAT number (LT…) *", BG: "VAT number (BG…) *", HR: "VAT number (HR…) *", SI: "VAT number (SI…) *" },
      uidL: "VAT number *", uidPh: "e.g. IE1234567T", uidCc: { IE: "e.g. IE1234567T", MT: "e.g. MT12345678", CY: "e.g. CY12345678X", EE: "e.g. EE123456789", LV: "e.g. LV12345678901",
        LT: "e.g. LT123456789", BG: "e.g. BG123456789", HR: "e.g. HR12345678901", SI: "e.g. SI12345678" } } };
  // Pfadkürzel aller Auslandsshops aus LANGS (/print/fr, /print/cz … /print/dk) – eine Quelle für Pfad-Erkennung und Link-Ausnahmen
  var LG_PATHS = Object.keys(LANGS).map(function (k) { return LANGS[k].base.slice(7); }).join("|");
  var LANG = window.PS_I18N && LANGS[window.PS_LANG] ? window.PS_LANG : "", LG = LANGS[LANG] || null;
  /* NLOC: Zahlen und Preise – deutscher Shop „1.000 Stk.“, „6.438,96 €“ (de-AT schreibt „1 000“ und „€ 6 438,96“; Simon 11.12.2026), Datumsangaben weiter mit LOC (Jänner) */
  var FRS = !!LG, LOC = LG ? LG.loc : "de-AT", NLOC = LG ? LG.loc : "de-DE", TR = function (s) { return FRS ? window.PS_I18N.t(s) : s; };
  var psPath = function () { return location.pathname.replace(new RegExp("^\\/print\\/(" + LG_PATHS + ")(?=\\/|$)"), "/print"); }, HOME = LG ? LG.base : "/print", CART_KEY = LANG ? "fsc-print-cart-" + LANG : "fsc-print-cart";
  if (FRS) (function () {
    var MAP = LG.map, KEEP = new RegExp("^(api|og|bild|ratgeber|preise|online-designer|qr-code-generator|weihnachten|l|newsletter|projekte|fonts|garments|" + LG_PATHS + "|print-files|eigen|produkte)$|\\.(js|css|ase|jpe?g|png|webp|pdf|md|glb|svg)$");
    var frU = function (u) { if (typeof u !== "string") return u; var h = u.indexOf("#") > -1 ? u.slice(u.indexOf("#")) : "";
      if (/^\/datenschutz/.test(u)) return LG.ds + h; if (/^\/impressum/.test(u)) return LG.imp;
      var m = u.match(/^\/print(?:\/([\w.-]+))?(\/[^?#]*)?([?#].*)?$/); if (!m || (m[1] && (KEEP.test(m[1]) || m[2]))) return u;
      return LG.base + (m[1] ? "/" + (MAP[m[1]] || m[1]) : "") + (m[3] || ""); };
    window.PS_I18N.hrefFix = frU;
    ["pushState", "replaceState"].forEach(function (k) { var o = history[k]; history[k] = function (st, t, u) { return o.call(history, st, t, frU(u)); }; });
    var f0 = window.fetch; window.fetch = function (u, o) { if (typeof u === "string" && /^\/print\/api\//.test(u)) { o = Object.assign({}, o || {}); var hd = new Headers(o.headers || {}); hd.set("X-Print-Lang", LANG); o.headers = hd;
      if ((!o.method || /^get$/i.test(o.method)) && !/[?&]lang=/.test(u)) u += (u.indexOf("?") > -1 ? "&" : "?") + "lang=" + LANG; } return f0.call(window, u, o); };
    var xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.send;   // Uploads (Fortschrittsanzeige) laufen über XHR
    XMLHttpRequest.prototype.open = function (m, u) { this._psFr = typeof u === "string" && /^\/print\/api\//.test(u); return xo.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function () { if (this._psFr) try { this.setRequestHeader("X-Print-Lang", LANG); } catch (e) {} return xs.apply(this, arguments); };
    ["alert", "confirm"].forEach(function (k) { var o = window[k]; window[k] = function (m) { return o.call(window, TR(m)); }; });
    var p0 = window.prompt; window.prompt = function (m, d) { return p0.call(window, TR(m), d); };
  })();
  /* Monats-/Wochentagsnamen je Sprache (Kalender, Liefertermine) */
  var MON_S = LANG === "fr" ? ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."] : LANG === "cs" ? ["led.", "úno.", "bře.", "dub.", "kvě.", "čvn.", "čvc.", "srp.", "zář.", "říj.", "lis.", "pro."] : LANG === "et" ? ["jaan", "veebr", "märts", "apr", "mai", "juuni", "juuli", "aug", "sept", "okt", "nov", "dets"] : LANG === "it" ? ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"] : LG && LG.mon ? LG.mon : null;
  var WD_S = LANG === "fr" ? ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."] : LANG === "cs" ? ["ne", "po", "út", "st", "čt", "pá", "so"] : LANG === "et" ? ["P", "E", "T", "K", "N", "R", "L"] : LANG === "it" ? ["dom", "lun", "mar", "mer", "gio", "ven", "sab"] : LG && LG.wd ? LG.wd : null;
  // französische Namen aus Katalog/Produkt vor dem Wörterbuch schützen (z. B. „Flyers A5“ nicht weiter ersetzen) – nur fr: tschechisch kommt der Katalog deutsch, das Wörterbuch übersetzt ihn
  function frProtect(list) { if (!LG || !LG.cms) return; /* Sprachen mit Print.com-CMS (fr, it, es, sv, da) */ var a = []; (list || []).forEach(function (p) { if (!p) return; a.push(p.title, p.desc); if (p.cat) a.push(p.cat.mainName, p.cat.subName);
    (p.props || []).forEach(function (pr) { a.push(pr.title); (pr.options || []).forEach(function (o) { a.push(o.name); }); }); }); try { window.PS_I18N.protect(a.filter(Boolean)); } catch (e) {} }
  // Live-Besucher fürs Cockpit (auf allen /print-Seiten, auch Preise/Ratgeber/Hilfe): anonymes Lebenszeichen alle 25 s, im Hintergrund-Tab jede Minute (Zufalls-ID nur für diesen Tab in sessionStorage, kein Cookie, nichts Persönliches)
  (function () { var sid = ""; try { sid = sessionStorage.getItem("psSid") || ""; if (!sid) { sid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); sessionStorage.setItem("psSid", sid); } } catch (e) { sid = Math.random().toString(36).slice(2, 14) + "t"; }
    // Tab länger als 12 h unbenutzt im Hintergrund → zurück auf die Startseite (Simon 10.11.2026: alte Tabs hängen sonst tagelang in „Gestalten“/„Bezahlen“). Warenkorb bleibt (localStorage).
    var act = Date.now(), IDLE = 12 * 3600e3, home = function () { var p = psPath().replace(/\/+$/, ""); return p === "/print" && !location.search && !location.hash; };
    ["pointerdown", "keydown", "wheel", "touchstart", "scroll"].forEach(function (ev) { window.addEventListener(ev, function () { act = Date.now(); }, { passive: true, capture: true }); });
    var idleHome = function () { if (Date.now() - act < IDLE || home()) return false; beat(true); try { location.replace(HOME); } catch (e) {} return true; };
    var lastBg = 0, beat = function (bye) { var bg = document.hidden && !bye; if (bg) { if (idleHome()) return; if (Date.now() - lastBg < 55000) return; lastBg = Date.now(); } try { fetch("/print/api/hb", { method: "POST", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json", "X-Print-Shop": "1" },
      body: JSON.stringify({ sid: sid, path: location.pathname, step: S ? S.step || 0 : 0, prod: S && S.prod ? S.prod.title : "", view: S ? S.view || "" : "", cart: S ? (S.cart || []).length : 0, ord: !!(S && S.ordered), pay: S ? S.payment || "" : "", items: S ? (S.cart || []).slice(0, 8).map(function (x) { return { t: String(x.title || "").slice(0, 60), n: +x.n || +x.copies || 0, u: x.unit || "", g: (x.price ? +x.price.gross || 0 : 0) + (x.designFee ? +x.designFee.gross || 0 : 0) }; }) : [], bg: bg, bye: !!bye, o: typeof ORIGIN === "object" ? ORIGIN : null }) }).then(function (r) { return r.json(); }).then(function (j) { if (!j || !S || bye) return; var ch = S.liveSame !== j.same || S.liveWeek !== j.week; S.liveSame = +j.same || 0; S.liveWeek = +j.week || 0; if (ch && !document.hidden) renderPrice(); }).catch(function () {}); } catch (e) {} };
    setTimeout(beat, 1500); setInterval(beat, 25000); document.addEventListener("visibilitychange", function () { if (document.hidden) return; if (idleHome()) return; act = Date.now(); beat(); }); window.addEventListener("pagehide", function () { beat(true); });
  })();
  var root = document.getElementById("shop");
  if (!root) return;
  // Neue Startseite + Header (Entwurf Simon 04.11.2026) – vorerst nur als Vorschau: /print?vorschau=start (bleibt für den Besuch an), /print?vorschau=aus beendet sie
  var V2 = !!window.__psV2;   // neuer Look (Header baut print.html, siehe window.psV2)
  if (V2) setTimeout(function () { try { v2Header(); } catch (e) {} }, 0);   // erst nach dem Laden des Skripts (Symbole/Kategorien sind dann definiert)
  var H = { "Content-Type": "application/json", "X-Print-Shop": "1" };
  var S = { ddGrp: {}, ddCat: {}, cat: null, step: 1, prod: null, sel: {}, copies: 0, urgency: "standard", country: "AT", zip: "", ctype: "private", uid: "", uidRes: null, group: "", sub: "", q: "", gal: 0,
    custom: { w: 0, h: 0 }, textile: null, logos: {}, price: null, priceErr: "", priceBusy: false, file: null, previews: null, design: null, mode: "", customer: { country: "AT" }, payment: "", accept: {}, busy: false, err: "" };
  var STEPS = ["Produkt", "Ausführung", "Gestalten", "Warenkorb", "Lieferung", "Bezahlen"];
  // Herkunft (Wunsch Simon 30.10.2026): Vorseite + Einstieg dieses Seitenaufrufs – nur im Speicher, nichts im Browser abgelegt; geht nur mit der Bestellung an uns
  var ORIGIN = { ref: String(document.referrer || "").slice(0, 400), land: (location.pathname + location.search).slice(0, 400) };
  function frForce() { if (!FRS) return; S.ctype = "company"; S.country = LG.cc; S.customer = S.customer || {}; S.customer.country = LG.cc; if (S.ship) S.ship.country = LG.cc; }   // Shop im Ausland: nur Firmen, Land fest
  frForce();
  S.page = "home"; S.check = "self"; S.cart = []; S.me = null; S.orders = []; S.view = ""; S.acct = { mode: "login", email: "", msg: "", err: "" };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var eur = function (n) { return (+n || 0).toLocaleString(NLOC, { style: "currency", currency: "EUR" }).replace(/\s/g, " "); };   // „€ 95,24“ nie umbrechen
  var deDate = function (iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return ""; var d = new Date(+m[1], +m[2] - 1, +m[3]); return d.toLocaleDateString(LOC, { weekday: "short", day: "numeric", month: "long" }); };
  // Zahl + Einheit und Datumsangaben bleiben zusammen (geschütztes Leerzeichen)
  var nbsp = function (s) { return String(s).replace(/ /g, " "); };
  // Mengeneinheit des Produkts: meist Stück; Meterware (z. B. Geschenkbänder: Menge = Meter Band) → „m“
  function U(p) { p = p || S.prod || {}; return p.unit || "Stk."; }
  var stk = function (n) { return (+n || 0).toLocaleString(NLOC) + " Stk."; };
  var pDay = function (v) { var m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})$/), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v || NaN); return isNaN(d) ? null : d; };
  var dNum = function (v) { var d = pDay(v); return d ? d.getDate() + "." + (d.getMonth() + 1) + "." : ""; };   // „4.11.“ (nicht dShort: das ist die Liefertermin-Anzeige „Mi., 4. Nov.“)
  var dLong = function (v, wd) { var d = pDay(v); return d ? nbsp(d.toLocaleDateString(LOC, wd ? { weekday: "short", day: "numeric", month: "long" } : { day: "numeric", month: "long" })) : ""; };
  var dPast = function (v, now) { var d = pDay(v); if (!d) return false; var t = new Date(now || Date.now()); t.setHours(0, 0, 0, 0); return d < t; };
  // Texte aus dem Print.com-CMS: HTML/Markdown/Links entfernen (teils abgeschnittene <a href=…)
  var txt = function (v) { return String(v || "").replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, "$1").replace(/<[^>]*>?/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/&nbsp;/g, " ").replace(/\*\*|__/g, "").replace(/[ \t]{2,}/g, " ").trim(); };
  // erste Aussage einer Beschreibung (für Untertitel/Karten): keine Aufzählung, max. ~140 Zeichen
  /* Rohtext abfangen (Komplett-Check 18.12.2026, „Lookbook Sticky enthält die folgenden Kategorien:“ ohne Liste): Satz mit Doppelpunkt → mit der Aufzählung dahinter, sonst weglassen;
     Verweise wie „Möchtest du … bestellen? Dann klicke hier“ sind keine Beschreibung */
  var lead = function (v) { var t = txt(v); if (/^\s*[-*•]/.test(t)) return "";
    var ls = t.split(/\n/).map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^möchtest\b|^dann klick|klicke? (hier|\[)|\(hier\)$|\[hier\]|findest du hier/i.test(x); }), f = (ls[0] || "").split(/ - /)[0].trim();
    if (/:$/.test(f)) { var it = ls.slice(1).filter(function (x) { return /^[-*•]/.test(x); }).map(function (x) { return x.replace(/^[-*•]\s*/, ""); }).filter(Boolean); f = it.length ? f.replace(/\s*:$/, ": ") + it.join(", ") : ""; }
    t = f; return t.length > 140 ? t.slice(0, 137).replace(/\s+\S*$/, "").replace(/[,:;]$/, "") + " …" : t; };
  // Produktbilder (CMS von Print.com auf images.ctfassets.net) über unseren Server laden: /print/bild/… – keine direkte Verbindung zu Contentful
  var CTF = "https://images.ctfassets.net/";
  var viaUs = function (v) { if (typeof v === "string") return v.indexOf(CTF) === 0 ? "/print/bild/" + v.slice(CTF.length) : v; if (v && typeof v === "object") Object.keys(v).forEach(function (k) { v[k] = viaUs(v[k]); }); return v; };
  var imgOk = function (u) { return /^(https:\/\/images\.ctfassets\.net\/|\/print\/bild\/|\/print\/eigen\/|\/print\/bic\/)/.test(String(u || "")); };   // /print/eigen/ = gezeichnete Bilder der eigenen Produkte (Werbefeuerzeuge), /print/bic/ = BIC-Fotos über unseren Server (17.12.2026)
  // Warenkorb erst hier laden: cartLoad braucht viaUs – vorher lief es ins Leere und jede neu geladene Seite (z. B. Klick ins Menü) hatte einen leeren Warenkorb (Simon 09.11.2026)
  S.cart = cartLoad(); setTimeout(cartKeep, 2500);
  function api(path, body, method, tries) {
    return fetch(path, { method: method || (body ? "POST" : "GET"), headers: body ? H : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: "Fehler " + r.status, noJson: true }; }).then(function (j) { j = viaUs(j); j.status = r.status; return j; }); })
      .then(function (j) {
        // Preis-Bremse (429, z. B. viele Optionen schnell am Handy durchgeklickt): kurz warten und still erneut fragen statt „Preis folgt“ im Warenkorb (06.11.2026)
        if (j && j.status === 429 && /^\/print\/api\/price/.test(path) && (tries || 0) < 3) return new Promise(function (ok) { setTimeout(ok, 4000 * ((tries || 0) + 1)); }).then(function () { return api(path, body, method, (tries || 0) + 1); });
        return j; })
      .then(function (j) {   // POST blockiert (z. B. eingeschränkte Browser-Umgebungen, „Fehler 501“): Preis lesend per GET nachfragen
        if (j && j.noJson && path === "/print/api/price" && body && !method) { var q = JSON.stringify(body); if (q.length < 7000) return api(path + "?q=" + encodeURIComponent(q), null, "GET"); }
        if (j && j.noJson) j.error = "Der Preis konnte gerade nicht berechnet werden – bitte die Seite neu laden. Preise je Menge stehen auch in der Preisübersicht unter /print/preise.";
        return j; });
  }
  var toastT;
  function toast(msg, bad) { var t = document.getElementById("psToast"); if (!t) { t = document.createElement("div"); t.id = "psToast"; t.className = "ps-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); } t.textContent = msg; t.className = "ps-toast on" + (bad ? " bad" : ""); clearTimeout(toastT); toastT = setTimeout(function () { t.className = "ps-toast"; }, bad ? 5000 : 2600); }
  window.PrintShop = { toast: toast, api: api, esc: esc };

  // Hinweis, wenn der Shop nicht lädt – erst hier gesetzt (nicht im HTML), damit Suchmaschinen ihn nicht als Seitentext übernehmen
  function showSetup(setup) {
    var e = document.getElementById("psSetup"); if (!e) return;
    e.innerHTML = '<div class="ps-setup-ic" aria-hidden="true">' + (setup ? "🛠️" : "⚠️") + "</div><h2>" + (setup ? "Shop wird gerade eingerichtet" : "Der Druckshop lädt gerade nicht") + "</h2><p>" +
      (setup ? "Der Online-Druckshop geht in Kürze live. Bis dahin gestalten und drucken wir deine Drucksachen gern persönlich – mit kostenlosem Entwurf." : "Bitte lade die Seite in ein paar Sekunden neu – oder schick uns einfach deine Anfrage, wir melden uns rasch.") +
      '</p><div class="btn-row"><a class="btn primary" href="/kontakt?von=print&amp;thema=Druck">Druck anfragen</a><a class="btn ghost" href="/druck">Mehr zu Druck &amp; Print</a></div>';
    e.hidden = false;
  }
  // ── Start ──
  var q = new URLSearchParams(location.search);
  // Weihnachtsabteilung (/print/weihnachten, saisonal): vom Server fertig gerendert – dieselbe Ansicht bleibt nach dem Laden des Shops stehen (S.view „xmas“)
  var XMP = function () { return /^\/print\/weihnachten\/?$/.test(psPath()); };
  var XM_HTML = (function () { var e = XMP() && document.querySelector("#psLoading [data-xmas]"); return e ? e.outerHTML : ""; })();
  (window.__catP ? window.__catP.then(viaUs).catch(function () { return api("/print/api/catalog"); }) : api("/print/api/catalog")).then(function (c) {
    document.getElementById("psLoading").hidden = true;
    if (!c || !c.ready) { showSetup(c && c.reason === "setup"); return; }
    S.cat = c; window.PrintShop.ai = !!c.ai; gtInit(); fixLabels(c.products); frProtect(c.products); if (XM_HTML) S.view = "xmas";
    if (q.get("bestellung") && q.get("t")) return showStatus(q.get("bestellung"), q.get("t"));
    if (q.get("entwurf") && q.get("t")) return loadDraft(q.get("entwurf"), q.get("t"));
    if (q.get("wk") && q.get("t")) return cartRestore(q.get("wk"), q.get("t"), q.get("wkop"));
    if (q.get("probe") && q.get("t")) return probeLoad(q.get("probe"), q.get("t"));
    if (q.get("team")) teamInvStart(q.get("team"));   // Einladung ins Firmen-Team (Link aus der Mail)
    if (q.has("konto")) S.view = "konto"; else if (q.has("warenkorb")) S.step = 4; else if (q.has("produkte") || q.has("themen") || q.get("thema") || q.get("marke") || q.get("q") || q.get("kategorie")) { S.page = "produkte"; S.q = q.get("q") || ""; S.theme = q.has("themen") ? "*" : q.get("marke") ? "marke-" + q.get("marke") : q.get("thema") || ""; S.bkat = q.get("kat") || ""; if (S.theme) S.page = "produkte"; S.group = q.get("kategorie") || ""; S.sub = q.get("unter") || ""; if (S.group) LAND_T = { k: S.group + "|" + S.sub, t: document.title }; S.cg = (function (v) { var m = String(v || "").match(/^(type|brand)-(.+)$/); return m ? m[1] + ":" + m[2] : ""; })(q.get("auswahl")); }
    var pm = psPath().match(/^\/print\/([a-z0-9-]+)\/?$/), pk = q.get("produkt") || (pm && (c.products.filter(function (p) { return p.slug === pm[1]; })[0] || c.products.filter(function (p) { return p.slugDe === pm[1]; })[0] || {}).key);   // sprechende Adresse /print/<slug> (Ausland: Slug der Landessprache, slugDe = deutscher)
    if (pk && c.products.some(function (p) { return p.key === pk; })) { pickProduct(pk, function () { if (q.get("c") && cfgApply(q.get("c"))) { if (!q.get("angebot")) toast("Gespeicherte Konfiguration geladen"); loadPrice(); } else { setFormat(q.get("format")); setAusf(q.get("ausfuehrung")); setColor(q.get("farbe")); setCopies(q.get("menge")); } S.step = 2; render(); if (q.get("angebot")) offerLoad(q.get("angebot"));
      // Direkteinstieg ?gestalten (Startseite, Landingpages): gleich in Schritt 3 und Designer öffnen – Textil im Shirt-Designer
      if (q.has("gestalten") && (kind() === "textile" || S.prod.designer)) { S.step = 3; if (kind() !== "textile") S.mode = "design"; render(); setTimeout(function () { if (kind() === "textile") openTexDesigner(); else openDesigner(); }, 400); try { history.replaceState(history.state, "", location.pathname); } catch (e) {} } }); }
    render();
  }).catch(function () { document.getElementById("psLoading").hidden = true; showSetup(false); });

  loadMe();

  // ── Konfiguration teilen & merken: alles Gewählte steckt im Link (?produkt=…&c=…), kein Server nötig ──
  var b64e = function (t) { return btoa(unescape(encodeURIComponent(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  var b64d = function (t) { t = String(t).replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return decodeURIComponent(escape(atob(t))); };
  function cfgPack() { var c = { s: S.sel, q: S.copies, u: S.urgency }; if (S.pm && S.pm !== "auto") c.m = S.pm; if (isCustom()) c.c = S.custom; if (kind() === "textile" && S.textile) c.t = S.textile;
    // Link zum Weiterschicken (Wunsch Simon 04.11.2026): auch Motive + Aufteilung und hochgeladene Dateien (Datei-ID + Zugangsschlüssel) mitnehmen
    var fr = function (f) { return f && f.fileId && f.token ? [f.fileId, f.token] : null; };
    if (S.mot && S.mot.n > 1) { if (typeof motSave === "function") motSave(); c.mo = { n: S.mot.n, sp: S.mot.split.slice(), f: S.mot.files.map(function (x) { return fr(x && x.file); }) }; }
    else if (S.file && S.mode !== "design") { var f0 = fr(S.file); if (f0) c.f = f0; }
    var lg = {}; Object.keys(S.logos || {}).forEach(function (k) { var x = fr(S.logos[k]); if (x) lg[k] = x; }); if (Object.keys(lg).length) c.lg = lg;
    return b64e(JSON.stringify(c)); }
  // Dateien aus einem geteilten Link nachladen (nur mit gültigem Zugangsschlüssel) und in Schritt 3 zeigen
  function linkFiles(c) {
    var get = function (r) { return r && /^f[a-f0-9]{24}$/.test(r[0]) ? api("/print/api/file/" + r[0] + "?t=" + encodeURIComponent(r[1]), null, "GET").then(function (j) { return j && j.ok ? j : null; }).catch(function () { return null; }) : Promise.resolve(null); };
    var jobs = [];
    if (c.mo && c.mo.f) jobs.push(Promise.all(c.mo.f.map(get)).then(function (l) { l.forEach(function (f, i) { if (f) S.mot.files[i] = { file: f, previews: null, design: null, mode: "upload" }; }); if (l[0]) { S.mot.i = 0; S.file = l[0]; S.mode = "upload"; } }));
    if (c.f) jobs.push(get(c.f).then(function (f) { if (f) { S.file = f; S.mode = "upload"; S.previews = null; } }));
    if (c.lg) Object.keys(c.lg).forEach(function (k) { jobs.push(get(c.lg[k]).then(function (f) { if (f) { S.logos = S.logos || {}; S.logos[k] = f; } })); });
    if (!jobs.length) return; Promise.all(jobs).then(function () { if (S.file || Object.keys(S.logos || {}).length) { S.step = 3; render(); if (S.file) pollPreflight(); toast("Konfiguration mit Druckdaten geladen ✓"); } });
  }
  function cfgLink(p, code) { var x = prodByKey(p); return location.origin + (x && x.slug ? HOME + "/" + x.slug + "?c=" : HOME + "?produkt=" + encodeURIComponent(p) + "&c=") + code; }   // Ausland: Adresse der Sprache
  function cfgApply(code) {
    var c; try { c = JSON.parse(b64d(code)); } catch (e) { return false; } if (!c || typeof c !== "object") return false;
    var p = S.prod; (p.props || []).forEach(function (pr) { var v = c.s && c.s[pr.slug]; if (v != null && pr.options.some(function (o) { return String(o.slug) === String(v); })) S.sel[pr.slug] = String(v); });
    if (+c.q > 0 && +c.q <= 1e6) S.copies = Math.round(+c.q); if (c.u && (p.urgency || []).some(function (u) { return u.slug === c.u; })) S.urgency = c.u; if (c.m && typeof c.m === "string") S.pm = c.m;
    if (c.c && c.c.w && c.c.h && p.custom) S.custom = { w: String(+c.c.w || ""), h: String(+c.c.h || "") };
    if (c.ck === "pro" || c.ck === "graphic") S.check = c.ck;   // Link mit vorgewähltem Datencheck (Simon 12.11.2026: „mit 20 € Grafikaufbereitung“)
    if (c.mo && +c.mo.n > 1 && +c.mo.n <= motMax()) { var sp = (c.mo.sp || []).map(function (v) { return Math.max(0, Math.round(+v || 0)); }).slice(0, +c.mo.n); S.mot = { n: +c.mo.n, split: sp, files: [], i: 0 }; if (sp.length !== S.mot.n || sp.reduce(function (a, b) { return a + b; }, 0) !== +S.copies) motBalance(); }
    if (c.f || (c.mo && c.mo.f) || c.lg) setTimeout(function () { linkFiles(c); }, 0);
    if (c.t && kind() === "textile" && S.textile && p.methods) { var m = p.methods.filter(function (x) { return x.key === c.t.method; })[0];
      if (m) { S.textile.method = m.key; var cpm = c.t.pm && typeof c.t.pm === "object" ? c.t.pm : {}, pmOk = function (x) { return cpm[x] && p.methods.some(function (y) { return y.key === cpm[x] && y.positions.indexOf(x) > -1; }); };
        var ps = (c.t.positions || []).filter(function (x) { return m.positions.indexOf(x) > -1 || pmOk(x); }); if (ps.length) S.textile.positions = ps;
        var npm = {}; ps.forEach(function (x) { if (pmOk(x) && cpm[x] !== m.key) npm[x] = cpm[x]; }); if (Object.keys(npm).length) S.textile.pm = npm; else delete S.textile.pm;
        var sz = {}; Object.keys(c.t.sizes || {}).forEach(function (k) { if (p.sizes.some(function (x) { return x.slug === k; }) && +c.t.sizes[k] > 0) sz[k] = Math.min(5000, Math.round(+c.t.sizes[k])); }); if (Object.keys(sz).length) S.textile.sizes = sz; } }
    fixSel(); return true;
  }
  function cfgSum() { var pr = S.price || {}, l = (pr.labels || []).filter(function (x) { return x && x[1] && !/auflage|druckverfahren|lieferzeit/i.test(x[0]) && !NONE_RX.test(String(x[1]).trim()); }).slice(0, 4).map(function (x) { return x[1]; });
    return (isCustom() && S.custom ? [S.custom.w + " × " + S.custom.h + " " + S.prod.custom.unit] : []).concat(l).join(" · ").slice(0, 210); }
  function savedLocal(v) { try { if (v) { localStorage.setItem("fsc-print-saved", JSON.stringify(v.slice(0, 30))); return v; } var l = JSON.parse(localStorage.getItem("fsc-print-saved") || "[]"); return Array.isArray(l) ? viaUs(l) : []; } catch (e) { return []; } }
  function savedList() { return S.me ? (S.me.saved || []) : savedLocal(); }
  function cfgSavedNow() { if (!S.prod) return null; var code = cfgPack(); return savedList().filter(function (x) { return x.product === S.prod.key && x.c === code; })[0] || null; }
  // Im Cockpit angemeldet? (nur Komfort-Knöpfe für Simon – der Server prüft jede Admin-Aktion selbst)
  function adminProbe() { if (S.isAdmin !== undefined) return; S.isAdmin = false; fetch("/admin/api/version", { credentials: "same-origin", cache: "no-store", redirect: "manual" }).then(function (r) { if (r.ok && r.type !== "opaqueredirect" && !r.redirected && /json/.test(r.headers.get("content-type") || "")) { S.isAdmin = true; render(); } }).catch(function () {}); }
  function copyText(t) { if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t); return new Promise(function (ok, no) { var a = document.createElement("textarea"); a.value = t; a.setAttribute("readonly", ""); a.style.position = "fixed"; a.style.opacity = "0"; document.body.appendChild(a); a.select(); var r = false; try { r = document.execCommand("copy"); } catch (e) {} a.remove(); r ? ok() : no(); }); }
  function shareLink(url, title, text) {
    if (navigator.share && (navigator.maxTouchPoints > 0 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent))) { navigator.share({ title: title, text: text, url: url }).catch(function () {}); return; }
    copyText(url).then(function () { toast("Link kopiert – einfach einfügen und teilen"); }, function () { window.prompt("Link zum Teilen (kopieren):", url); });
  }
  function cfgShare() { shareLink(cfgLink(S.prod.key, cfgPack()), S.prod.title + " – FS Creative Druckshop", S.prod.title + " · " + totalCopies().toLocaleString(NLOC) + "\u00a0" + U() + "" + (cfgSum() ? " · " + cfgSum() : "") + (S.price ? " · " + eur(S.price.gross) + " inkl. USt & Versand" : "")); }
  function cfgSave() {
    var had = cfgSavedNow(); if (had) { savDel(had.id); return; }   // zweiter Klick = wieder entfernen
    var it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), product: S.prod.key, title: S.prod.title, unit: S.prod.unit || "", img: imgOk(S.prod.img) ? S.prod.img : "", sum: cfgSum(), n: totalCopies(), gross: S.price ? S.price.gross : null, c: cfgPack(), at: new Date().toISOString() };
    if (S.me) api("/print/api/account/saved", { op: "add", item: it }).then(function (j) { if (!j.ok) { toast(j.error || "Merken hat nicht geklappt", true); return; } S.me = j.customer; toast("Gemerkt – in deinem Konto unter „Merkliste“"); cfgBarUpd(); }).catch(function () { toast("Keine Verbindung", true); });
    else { var l = savedLocal(); l.unshift(it); savedLocal(l); toast("Gemerkt – auf diesem Gerät. Mit Kundenkonto auf allen Geräten."); cfgBarUpd(); }
  }
  function savDel(id) {
    if (S.me) api("/print/api/account/saved", { op: "del", id: id }).then(function (j) { if (j.ok) { S.me = j.customer; toast("Aus der Merkliste entfernt"); if (S.view || S.step === 1) render(); else cfgBarUpd(); } });
    else { savedLocal(savedLocal().filter(function (x) { return x.id !== id; })); toast("Aus der Merkliste entfernt"); if (S.view || S.step === 1) render(); else cfgBarUpd(); }
  }
  function cfgBarHtml() { var on = !!cfgSavedNow();
    return '<div class="ps-cfgbar"><button type="button" class="ps-cfgb' + (on ? " on" : "") + '" data-act="cfgsave" aria-pressed="' + on + '"><span aria-hidden="true">' + (on ? "♥" : "♡") + "</span>" + (on ? "Gemerkt" : "Merken") + '</button><button type="button" class="ps-cfgb" data-act="cfgshare"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>Teilen</button></div>'; }
  function cfgBarUpd() { [].forEach.call(document.querySelectorAll(".ps-cfgbar"), function (b) { b.outerHTML = cfgBarHtml(); }); }
  function savedCard(x) { var url = cfgLink(x.product, x.c);
    return '<div class="ps-sav"><a class="im" href="' + esc(url) + '">' + (x.img ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : "") + '</a><div class="tx"><a href="' + esc(url) + '"><b>' + esc(x.title) + "</b></a><span>" + esc([(+x.n || +x.copies || 0).toLocaleString(NLOC) + "\u00a0" + (x.unit || "Stk.") + ""].concat(x.sum ? [x.sum] : []).join(" · ")) + "</span>" +
      (x.gross != null ? '<small>beim Merken ' + eur(x.gross) + " · aktueller Preis beim Öffnen</small>" : "") + '</div><div class="ac"><a class="ps-btn primary small" href="' + esc(url) + '">Öffnen</a><button type="button" class="ps-link" data-act="savshare:' + esc(x.id) + '">Teilen</button><button type="button" class="ps-link" data-act="savdel:' + esc(x.id) + '">Entfernen</button></div></div>'; }

  // ── Warenkorb (30 Tage im Browser, angemeldet zusätzlich im Konto) ──
  /* Positionen aus einem Warenkorb-Link (Cockpit) haben keine ID/Titel – ohne ID ließ sich die Stückzahl im Warenkorb nicht umstellen (Simon 27.11.2026, Rümpelfix) */
  function cartFix(a) { (a || []).forEach(function (x, i) { if (!x || typeof x !== "object") return; if (!x.id) x.id = Date.now().toString(36) + i + Math.random().toString(36).slice(2, 6);
    var p = null; try { p = x.product ? prodByKey(x.product) : null; } catch (e) {} if (p) { if (!x.title) x.title = p.title; if (!x.unit && p.unit) x.unit = p.unit; } if (!x.n && +x.copies) x.n = +x.copies; }); return a; }
  function cartLoad() { try { var c = JSON.parse(localStorage.getItem(CART_KEY) || "null"); if (c && Array.isArray(c.items) && Date.now() - (+c.at || 0) < 30 * 864e5) return cartFix(viaUs(c.items)); } catch (e) {} return []; }
  // Dateien des Warenkorbs beim Server „festhalten“ (sonst nach 3 Tagen gelöscht) – nicht mehr vorhandene melden (Simon 01.12.2026)
  var keepT = 0, keepWarned = {};
  function cartKeep() { var fl = [], who = {}; (S.cart || []).forEach(function (x) { [x].concat(x.motifs || []).forEach(function (m) { if (m && /^f[a-f0-9]{24}$/.test(m.fileId || "") && m.fileToken) { fl.push({ id: m.fileId, t: m.fileToken }); who[m.fileId] = x.title; } }); if (/^f[a-f0-9]{24}$/.test(x.coverId || "") && x.coverToken) { fl.push({ id: x.coverId, t: x.coverToken }); who[x.coverId] = x.title; } });
    if (!fl.length) return; clearTimeout(keepT); keepT = setTimeout(function () { api("/print/api/cartkeep", { files: fl.slice(0, 120) }).then(function (j) { var gone = (j && j.missing || []).filter(function (id) { return !keepWarned[id]; }); if (!gone.length) return; gone.forEach(function (id) { keepWarned[id] = 1; });
      var t = gone.map(function (id) { return who[id]; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }); toast("Die Druckdatei für „" + (t.join("“, „") || "ein Produkt") + "“ ist nicht mehr gespeichert – bitte im Warenkorb über „Bearbeiten“ neu hochladen.", true); }).catch(function () {}); }, 1200); }
  function cartSave(noSync) {
    cartKeep();
    try { localStorage.setItem(CART_KEY, JSON.stringify({ at: Date.now(), items: S.cart })); } catch (e) { try { localStorage.setItem(CART_KEY, JSON.stringify({ at: Date.now(), items: S.cart.map(function (x) { return Object.assign({}, x, { preview: "" }); }) })); } catch (e2) {} }
    if (S.me && !noSync) api("/print/api/account/cart", { items: S.cart.map(function (x) { return Object.assign({}, x, { preview: "" }); }) });
    headUpdate();
  }
  /* Gestaltungsangebot (Cockpit → Gestaltungsanfrage → „Angebot senden“): Link ?angebot=… lädt Konfiguration + fertige Druckdatei;
     der Grafik-Aufschlag hängt fest an dieser Datei (Server rechnet ihn an der Kasse immer dazu) – im Warenkorb nicht entfernbar */
  function offerLoad(code) {
    api("/print/api/brief/offer?e=" + encodeURIComponent(code)).then(function (j) {
      if (!j.ok) { toast(j.error || "Dieses Angebot ist nicht mehr gültig", true); return; }
      // Ausführung immer aus dem gespeicherten Angebot – auch alte Links zeigen nach einer Änderung im Cockpit den neuen Stand (Simon 16.11.2026)
      if (j.code && S.prod && S.prod.key === j.product && cfgApply(j.code)) loadPrice();
      S.file = j.file; S.previews = null; S.design = null; S.fileFront = null; S.mode = "upload"; S.offer = { fileId: j.file.fileId, fee: j.fee, note: j.note || "" };
      S.step = 3; render(); pollPreflight(); toast("Deine fertige Gestaltung ist geladen ✓");
    }).catch(function () { toast("Angebot konnte nicht geladen werden", true); });
  }
  function offerOn() { return !!(S.offer && S.file && S.file.fileId === S.offer.fileId); }
  /* Datencheck-Aufpreise im Warenkorb sichtbar (Simon 12.11.2026: „die 20 € Datenaufbereitung fehlen“) – Zeilen über der Summe und Hinweis je Position */
  function cartFeeRows(t, co) { if (!t || !t.fee) return ""; var fx = function (g) { return eur(co ? g / (1 + (t.rate || 0) / 100) : g); };
    return '<div class="ps-feerows">' + (t.nGra ? '<div><span>Grafikaufbereitung' + (t.nGra > 1 ? " × " + t.nGra : "") + '</span><b>' + fx(t.graSum) + "</b></div>" : "") + (t.nPro ? '<div><span>Profi-Datencheck' + (t.nPro > 1 ? " × " + t.nPro : "") + '</span><b>' + fx(t.nPro * PRO_CHECK) + "</b></div>" : "") + "</div>"; }
  /* Zusammenfassung bei der Summe (Simon 12.11.2026): jede Position mit Preis, darunter Liefertermin + „Lieferzeit anpassen“ (Kalender im Pop-up, Preis passt sich an) */
  function dDue(d) { if (!d) return ""; var x = new Date(d + "T12:00:00"); if (isNaN(x)) return ""; if (FRS) return x.toLocaleDateString(LOC, { weekday: "short", day: "numeric", month: "short" }); return ["So.", "Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa."][x.getDay()] + ", " + x.getDate() + ". " + ["Jän.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."][x.getMonth()]; }
  /* Grafikaufbereitung / Profi-Datencheck als eigene Position (Simon 12.11.2026) – ergibt sich aus der Datencheck-Wahl der jeweiligen Druckposition */
  function svcList() { var r = (S.price && S.price.rate) || 20, out = []; S.cart.forEach(function (x) { var v = itemCheck(x); if (v === "graphic" || v === "pro") out.push({ x: x, v: v, g: v === "graphic" ? gFee(x) : PRO_CHECK, r: r }); }); return out; }
  function svcRows(co) { return svcList().map(function (s0) { var t = s0.v === "graphic" ? (s0.x.cap ? "Datenaufbereitung (Stick)" : "Grafikaufbereitung") : "Profi-Datencheck";
    return '<li class="ps-ci-svc"><span class="ps-ci-svcic" aria-hidden="true">' + (s0.v === "graphic" ? "✎" : "✓") + '</span><div class="ps-ci-bd"><b>' + t + "</b><span>" + (s0.v === "graphic" ? (s0.x.cap ? "Wir machen aus deinen Vorgaben die fertige Stickdatei und senden sie dir vorab zur Freigabe" : "Wir machen die Druckdaten druckfertig und senden dir vorab eine Vorschau zur Freigabe") : "Wir sehen uns die Druckdaten vor dem Druck persönlich an") + " · für: " + esc(s0.x.title) + (s0.x.fileName ? " (" + esc(s0.x.fileName) + ")" : "") + '</span></div><div class="ps-ci-pr"><b>' + eur(co ? s0.g / (1 + s0.r / 100) : s0.g) + "</b><small>" + (co ? "netto" : "inkl. USt") + '</small><button type="button" class="ps-link" data-act="svcdel:' + esc(s0.x.id) + '">Entfernen</button></div></li>'; }).join(""); }
  function cartSumList(co) { if (!S.cart.length) return "";
    return '<ul class="ps-sumlist">' + S.cart.map(function (x) { var pr = x.price, dd = pr && pr.deliveryDate;
      return '<li><div class="r"><span>' + esc(x.title) + (+x.copies > 1 ? ' <small>· ' + (+x.copies).toLocaleString(NLOC) + "\u00a0" + esc(x.unit || "Stk.") + "</small>" : "") + '</span><b>' + (pr ? eur(itemTotal(x, co)) : "…") + "</b></div>" +
        '<div class="ps-sl-d">' + (dd ? '<span class="l1">Lieferung ' + esc(dDue(dd)) + (x.wish ? " (Wunschtermin)" : "") + '</span><span class="l2">Bei Bestellung bis ' + esc(dueCut()) + "</span>" : S.quoting ? '<span class="l1">Liefertermin wird berechnet …</span>' : "") + '<button type="button" class="ps-dayadj" data-act="cartday:' + esc(x.id) + '"><span aria-hidden="true">📅</span> Lieferzeit anpassen</button></div></li>'; }).join("") +
      svcList().map(function (s0) { return '<li><div class="r"><span>' + (s0.v === "graphic" ? "Grafikaufbereitung" : "Profi-Datencheck") + '</span><b>' + eur(co ? s0.g / (1 + s0.r / 100) : s0.g) + "</b></div></li>"; }).join("") + crLi(co, true) + "</ul>"; }
  function crLi(co, r) { var c = S.quoting ? null : cartTotals().cr; if (!c) return !S.quoting && S.voucherErr && /^PROBE-/.test(S.voucher || "") ? '<li class="ps-crno">' + esc(S.voucherErr) + "</li>" : ""; var s = "<span>Probedruck-Gutschrift</span><b>− " + eur(co ? c.net : c.gross) + "</b>"; return r ? '<li><div class="r">' + s + "</div></li>" : "<li>" + s + "</li>"; }
  function cartDay(id) {
    var x = S.cart.filter(function (c) { return c.id === id; })[0]; if (!x) return; var co = S.ctype === "company";
    var back = document.activeElement, ov = document.createElement("div"); ov.className = "ps-pop ps-daypop"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Lieferzeit anpassen");
    ov.innerHTML = '<div class="ps-pop-c ps-daypop-c"><div class="ps-daypop-h"><div><b>Lieferzeit anpassen</b><small>' + esc(x.title) + " · " + esc(itemLine(x)) + '</small></div><button type="button" class="ps-pv-x" data-dpx aria-label="Schließen">✕</button></div><div class="ps-daypop-b"><span class="ps-spin"></span> Liefertermine werden geladen …</div></div>';
    document.body.appendChild(ov); document.documentElement.classList.add("ps-noscroll");
    var close = function () { document.removeEventListener("keydown", key); ov.remove(); document.documentElement.classList.remove("ps-noscroll"); if (back && back.focus) back.focus(); };
    var key = function (e) { if (e.key === "Escape") close(); }; document.addEventListener("keydown", key);
    ov.addEventListener("click", function (e) { if (e.target === ov || e.target.closest("[data-dpx]")) { close(); return; }
      var c = e.target.closest("[data-dp]"); if (!c) return; var v = c.getAttribute("data-dp").split("|");
      x.urgency = v[0]; x.wish = v[1] || undefined; cartSave(true); close(); toast("Liefertermin geändert – Preis wird aktualisiert"); requoteCart(); render(); });
    var q = function (u) { return api("/print/api/price", { product: x.product, sel: x.sel, copies: x.copies, urgency: u, pm: x.pm, custom: x.custom, textile: x.textile, country: S.customer.country || "AT", zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "" }).then(function (j) { return j && j.ok ? { u: u, j: j } : null; }).catch(function () { return null; }); };
    api("/print/api/product?key=" + encodeURIComponent(x.product), null, "GET").then(function (pj) { var pp = (pj && (pj.product || pj)) || {}, urg = (pp.urgency || []).map(function (u) { return u.slug; }); if (!urg.length) urg = [x.urgency || "standard"];
      return Promise.all(urg.map(q)); }).then(function (rs) {
      var C = { standard: "g", quick: "p", urgent: "y" }, ORD = ["standard", "quick", "urgent"], by = {};
      rs.filter(Boolean).forEach(function (r) { var lg = function (o) { var f = x.designFee; return (co ? o.net : o.gross) + (f ? (co ? f.net : f.gross) : 0); }; (r.j.price.days && r.j.price.days.length ? r.j.price.days : [{ d: r.j.price.deliveryDate, net: r.j.price.net, gross: r.j.price.gross }]).forEach(function (o) { if (!o.d) return; var pr = lg(o);
        if (!by[o.d] || pr < by[o.d].p - 0.004 || (Math.abs(pr - by[o.d].p) < 0.005 && ORD.indexOf(r.u) < ORD.indexOf(by[o.d].u))) by[o.d] = { u: r.u, p: pr, c: C[r.u] || "g" }; }); });
      var dates = Object.keys(by).sort(); if (!dates.length) { ov.querySelector(".ps-daypop-b").innerHTML = '<p class="pd-muted">Für diese Ausführung sind gerade keine Liefertermine abrufbar.</p>'; return; }
      var iso = function (d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
      var t0 = new Date(), start = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + 1), last = new Date(dates[dates.length - 1] + "T12:00:00");
      var mon = new Date(start.getFullYear(), start.getMonth(), start.getDate() - ((start.getDay() + 6) % 7)), cells = [];
      for (var d1 = new Date(mon); d1 <= last || cells.length % 7; d1 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate() + 1)) { cells.push(d1); if (cells.length > 42) break; }
      var cur = x.price && x.price.deliveryDate, MO = MON_S || ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."], used = {}; dates.forEach(function (k) { used[by[k].c] = 1; });
      ov.querySelector(".ps-daypop-b").innerHTML = '<p class="pd-muted">Tippe auf einen Tag – der Preis der Position passt sich an (' + (co ? "netto" : "inkl. USt") + ', inkl. Versand).</p><div class="ps-urk" role="grid" aria-label="Liefertermine"><div class="hd">' + (WD_S ? WD_S.slice(1).concat(WD_S[0]) : ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]).map(function (w) { return "<span>" + w + "</span>"; }).join("") + "</div>" +
        [0, 1, 2, 3, 4, 5].filter(function (w) { return w * 7 < cells.length; }).map(function (w) { return '<div class="wk">' + cells.slice(w * 7, w * 7 + 7).map(function (d, j) { var k = iso(d), o = by[k], on = k === cur, past = d < start;
          return '<div class="c' + (j > 4 ? " we" : "") + (past ? " past" : o ? " has" : " none") + (on ? " on" : "") + '"' + (o ? ' role="button" tabindex="0" data-dp="' + esc(o.u) + "|" + k + '"' : "") + '><span class="n">' + d.getDate() + (j === 0 || d.getDate() === 1 ? "<small>" + MO[d.getMonth()] + "</small>" : "") + "</span>" + (o ? '<span class="pp"><i class="d ' + o.c + '"></i>' + eur(o.p) + "</span>" : "") + "</div>"; }).join("") + "</div>"; }).join("") + "</div>" +
        '<div class="ps-urk-l">' + [["g", "Standard"], ["p", "Schnell"], ["y", "Express"]].filter(function (z) { return used[z[0]]; }).map(function (z) { return '<span><i class="d ' + z[0] + '"></i>' + z[1] + "</span>"; }).join("") + "</div>" +
        '<p class="pd-muted" style="font-size:12.5px">Lieferung frei Haus innerhalb Österreichs · Zustellung durch den Paketdienst, in Einzelfällen auch erst am darauffolgenden Werktag.</p>';
    });
  }
  function checkLine(x) { var v = itemCheck(x), co = S.ctype === "company", g = v === "graphic" ? gFee(x) : v === "pro" ? PRO_CHECK : 0; if (!g) return "";
    var r = (S.price && S.price.rate) || 20; return '<span class="ps-ci-fee">+ ' + (v === "graphic" ? (x.cap ? "Datenaufbereitung" : "Grafikaufbereitung") : "Profi-Datencheck") + ": <b>" + eur(co ? g / (1 + r / 100) : g) + "</b> " + (co ? "netto" : "inkl. USt") + "</span>" + (v === "graphic" && x.brief ? '<span class="ps-ci-fee">Deine Vorgaben: ' + esc(String(x.brief).slice(0, 160)) + (String(x.brief).length > 160 ? " …" : "") + "</span>" : ""); }
  function feeLine(x) { var f = x.designFee; if (!f || f.merge) return ""; var co = S.ctype === "company"; return '<span class="ps-ci-fee">inkl. ' + esc(f.label || "Grafikbearbeitung") + ' durch FS Creative: <b>' + eur(co ? f.net : f.gross) + "</b> " + (co ? "netto" : "inkl. USt") + " · fester Bestandteil dieses Angebots</span>"; }
  // Positionspreis inkl. Grafikbearbeitung – sonst passt er nicht zur Summe (Simon 16.11.2026: Kundin sah 41,04 € in der Position, 71,04 € in der Summe)
  function itemTotal(x, co) { var f = x.designFee, v = co ? x.price.net : x.price.gross; return v + (f ? (co ? f.net : f.gross) : 0); }
  function cartAdd() {
    var pr = S.price || {}, pv = S.previews && S.previews[0];
    var it = JSON.parse(JSON.stringify(cfgOf()));
    Object.assign(it, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: S.prod.title, unit: S.prod.unit || "", tiers: (S.prod.tiers || []).slice(0, 30), img: imgOk(S.prod.img) ? S.prod.img : "", icon: S.prod.icon || "",
      fileId: S.file.noFile || S.file.needFile ? "" : S.file.fileId, fileToken: S.file.noFile || S.file.needFile ? "" : S.file.token, noFile: S.file.noFile ? true : undefined, needFile: S.file.needFile ? true : undefined, fileName: S.file.noFile ? "Unbedruckt – keine Druckdaten nötig" : S.file.needFile ? "Druckdatei folgt" : S.file.kind === "design" ? "Eigene Gestaltung" : (S.file.name || "Druckdatei"), preview: pv && pv.length < 90000 ? pv : "",
      n: pr.copies || totalCopies(), labels: (pr.labels || []).slice(0, 12), size: isCustom() && sizeOf() ? S.custom.w + " × " + S.custom.h + " " + S.prod.custom.unit : labelOf("size"),
      price: S.price ? { net: pr.net, gross: pr.gross, vat: pr.vat, rate: pr.rate, deliveryDate: pr.deliveryDate } : null, warn: (S.file.checks || []).some(function (c) { return c.level !== "ok"; }) || !!(S.file.edgeWarn && S.file.edgeWarn.length), clientWarn: (S.file.edgeWarn || []).map(function (w) { return w.replace(/^!/, ""); }).slice(0, 10), bleedOk: !!S.file.bleedOk, checks: (S.file.checks || []).filter(function (c) { return c.level !== "ok"; }).map(function (c) { return { level: c.level, text: String(c.text || "").slice(0, 400) }; }).slice(0, 10), at: Date.now() });
    if (S.mot.n > 1 && motOk() && !S.file.needFile) { it.motifs = S.mot.split.map(function (v, i) { var f = S.mot.files[i]; return { copies: v, fileId: f.file.fileId, fileToken: f.file.token, fileName: f.file.kind === "design" ? "Eigene Gestaltung" : (f.file.name || "Druckdatei"), preview: f.thumb || (f.previews && f.previews[0] && f.previews[0].length < 60000 ? f.previews[0] : "") }; }); it.fileName = it.motifs.length + " Motive (" + S.mot.split.join(" / ") + " Stk.)"; }
    if (offerOn() && S.offer.fee && S.offer.fee.net > 0) { var fe = S.offer.fee; it.designFee = { net: fe.net, gross: fe.gross, vat: Math.round((fe.gross - fe.net) * 100) / 100 }; }
    // Gestaltung im Warenkorb änderbar (Wunsch Simon 06.11.2026): Designer-Stand als Entwurf auf dem Server (nicht in der Merkliste), Position merkt sich den Link;
    // kommt der Kunde über „Gestaltung ändern“, ersetzt die neue Fassung die alte Position statt eine zweite anzulegen
    if (flipNeed()) it.flip = S.file && S.file.flip === "done" && S.file.kind !== "design" ? "done" : "auto";
    if (coverNeed() && S.cover) { it.coverId = S.cover.fileId; it.coverToken = S.cover.token; it.coverName = S.cover.name; }
    if (!it.motifs && S.file && !S.file.noFile && !S.file.needFile) { var F0 = S.file; it.fm = { kind: F0.kind, name: F0.name, pages: F0.pages, bytes: F0.bytes, size: F0.size, bleed: F0.bleed, blocked: !!F0.blocked, needBack: !!F0.needBack, bleedOk: !!F0.bleedOk, checks: (F0.checks || []).slice(0, 30), adj: !!F0.adj, place: F0.place || null, pvk: F0.pvk || "" }; }   // adj/place: „Anpassen“ auch beim erneuten Öffnen aus dem Warenkorb
    if (S.fixByUs && S.file && S.file.blocked) { it.fixByUs = true; it.check = S.check === "graphic" ? "graphic" : "pro"; }   // „Für mich richten lassen“: Position bleibt beim Profi-Datencheck
    if (S.upWho === "pro" && S.file && !S.file.noFile && !S.file.needFile && S.file.kind !== "design") { it.check = S.check === "graphic" ? "graphic" : "pro"; if (S.file.blocked) it.fixByUs = true; }   /* Profi-Datencheck beim Hochladen gewählt: nur diese Position; Pflicht (nicht entfernbar) nur bei gesperrter Datei */
    if (S.prod.cap) it.cap = true;
    if (S.prod.bicImgs) { var bk0 = S.prod.bicFam ? S.sel.ausfuehrung + "|" + S.sel.color : S.sel.color, bi = (S.prod.bicTh && S.prod.bicTh[bk0]) || galImgs(S.prod)[0]; if (bi) it.img = bi; }   // BIC (17.12.2026): Warenkorb zeigt das Foto der gewählten Ausführung + Farbe (klein)
    if (S.prod.cap && S.upWho === "graphic" && S.file && !S.file.noFile && !S.file.needFile) { it.check = "graphic"; it.brief = String(S.capBrief || "").trim().slice(0, 2000); if (S.file.blocked) it.fixByUs = true; }   /* Caps: Datenaufbereitung durch uns (25 €) – Vorgaben + Upload */
    S.fixByUs = false; S.upWho = ""; S.capBrief = "";
    var rep = S.cartEdit && S.cart.filter(function (x) { return x.id === S.cartEdit && x.product === it.product; })[0]; S.cartEdit = "";
    if (rep) { it.id = rep.id; S.cart = S.cart.map(function (x) { return x === rep ? it : x; }); } else S.cart.push(it); cartSave();
    if (S.design && S.file.kind === "design" && !it.motifs && !it.textile) api("/print/api/draft", Object.assign(cfgOf(), { design: S.design, cart: true })).then(function (j) {
      if (j && j.ok) { it.draft = { id: j.id, t: j.token }; cartSave(); if (S.step === 4) render(); } }).catch(function () {});
    if (it.motifs) it.motifs.forEach(function (m, i) { var f = S.mot.files[i], src = f && f.previews && f.previews[0]; if (!m.preview && src) mkThumb(src, function (t) { m.preview = t; cartSave(); if (S.step === 4) render(); }); });
    S.file = null; S.cover = null; S.previews = null; S.design = null; S.mode = ""; S.logos = {}; S.accept = {}; motReset();
    toast(rep ? "Gestaltung von „" + it.title + "“ im Warenkorb aktualisiert ✓" : "„" + it.title + "“ liegt im Warenkorb");
  }
  var PRO_CHECK = 5, GRAPHIC_CHECK = 20, CAP_GRAPHIC = 25;   // Caps: Datenaufbereitung durch uns 25 € (Simon 07.12.2026)
  var gFee = function (x) { return x && x.cap ? CAP_GRAPHIC : GRAPHIC_CHECK; };
  // Sorglos-Schutz (Simon 07.12.2026): nur Firmen, 3 % vom Warenwert netto, mind. 2,90 €, höchstens 29 € je Bestellung – gleiche Rechnung wie am Server (print-shop.js PROTECT)
  var protOn = function () { return S.ctype === "company" && !!S.protect && S.cart.length > 0; };
  var protNet = function (base) { return Math.round(Math.min(29, Math.max(2.9, (+base || 0) * 0.03)) * 100) / 100; };   // Datencheck: Profi (5 €) bzw. mit Grafikaufbereitung (20 €, Wunsch Simon 05.11.2026)
  // Datencheck je Position (Wunsch Simon 09.11.2026): x.check überschreibt die Auswahl für alle (S.check)
  var ckNorm = function (v) { return v === "pro" || v === "graphic" ? v : "self"; };
  var itemCheck = function (x) { if (x && (x.noFile || x.needFile)) return "self"; var v = ckNorm(x && x.check ? x.check : S.check); return x && x.fixByUs && v === "self" ? "pro" : v; };   // Datei mit Fehlern („für mich richten“) nie ohne Datencheck   // unbedruckt: kein Datencheck
  var ckFee = function (v, x) { return v === "graphic" ? gFee(x) : v === "pro" ? PRO_CHECK : 0; };
  var checkFee = function () { return S.cart.reduce(function (a, x) { return a + ckFee(itemCheck(x), x); }, 0); };
  var anyCheck = function () { return S.cart.some(function (x) { return itemCheck(x) !== "self"; }); };
  /* Auf mehrere Adressen aufteilen (Simon 29.12.2026): S.ship.multi + S.ship.rows = [{ Adresse, n: { Warenkorb-ID: Stück } }]; vorerst nur Österreich.
     SPLIT_NET = Aufpreis netto je zusätzlicher Adresse und Artikel, gleicher Wert wie FEE in print-split.js */
  var SPLIT_NET = 19, SPLIT_MAX = 10, SPLIT_F = ["company", "firstName", "lastName", "street", "zip", "city", "phone"];
  /* Lieferadressen im Warenkorb-Link (Simon 30.12.2026): Zeilen wie S.ship.rows, Stückzahlen n als Liste in der Reihenfolge der Positionen. Im Browser-Tab gemerkt, damit sie beim Neuladen nicht verloren gehen */
  var splitLoaded = false;
  function splitStore() { try { if (S.ship && S.ship.multi && S.ship.rows) sessionStorage.setItem("fsSplit", JSON.stringify(S.ship.rows)); else sessionStorage.removeItem("fsSplit"); } catch (e) {} }
  function splitLoad() { if (splitLoaded || !S.cart.length) return; splitLoaded = true; if (S.ship && S.ship.rows) return;
    try { var rows = JSON.parse(sessionStorage.getItem("fsSplit") || "null");
      if (Array.isArray(rows) && rows.length > 1 && rows.some(function (r) { return S.cart.some(function (x) { return r && r.n && r.n[x.id]; }); })) { S.ship = S.ship || { country: "AT" }; S.ship.on = false; S.ship.multi = true; S.ship.rows = rows; } } catch (e) {} }
  function splitRestore(j) { splitLoaded = true; S.ship = S.ship || { on: false, country: "AT" }; S.ship.multi = false; S.ship.rows = null;
    if (Array.isArray(j.ship) && j.ship.length > 1 && j.items.length === S.cart.length) { S.ship.on = false; S.ship.multi = true;
      S.ship.rows = j.ship.map(function (r) { var a = { n: {} }; SPLIT_F.forEach(function (k) { a[k] = r[k] || ""; }); S.cart.forEach(function (x, i) { if (+(r.n || [])[i] > 0) a.n[x.id] = String(r.n[i]); }); return a; }); }
    splitStore(); }
  function splitLink() { if (!splitActive() || splitNo()) return undefined;
    return (S.ship.rows || []).map(function (r) { var a = { n: S.cart.map(function (x) { return +(r.n || {})[x.id] || 0; }) }; SPLIT_F.forEach(function (k) { a[k] = r[k] || ""; }); return a; }); }
  function splitLinkInfo() { return splitActive() && !splitNo() ? ' <b>Mit ' + S.ship.rows.length + ' Lieferadressen</b> – sie sind beim Kunden schon ausgefüllt. Wer den Link hat, sieht auch die Adressen.' : S.clLink && S.clShip ? ' <b>✓ Der Link enthält ' + S.clShip + ' Lieferadressen.</b>' : ' Lieferadressen kannst du mitgeben: unter „Lieferung“ auf mehrere Adressen aufteilen und danach hier den Link erstellen.'; }
  function splitUl(co) { var l = splitLi(co); return l ? '<ul class="ps-mini">' + l + "</ul>" : ""; }
  function splitCan() { splitLoad(); return !FRS && ((S.customer && S.customer.country) || "AT") === "AT"; }
  function splitActive() { splitLoad(); return !!(S.ship && S.ship.multi && splitCan()); }
  function splitNo() { return S.cart.filter(function (x) { return (x.motifs && x.motifs.length > 1) || x.textile || x.envelope; })[0] || null; }
  function splitFor(x) { if (!splitActive()) return null;
    return (S.ship.rows || []).filter(function (r) { return +(r.n || {})[x.id] > 0; }).map(function (r) { var a = { copies: +r.n[x.id], country: "AT" }; SPLIT_F.forEach(function (k) { a[k] = r[k] || ""; }); return a; }); }
  function splitFee() { var f = { n: 0, net: 0, vat: 0, gross: 0 }; if (!splitActive()) return f;
    S.cart.forEach(function (x) { var k = Math.max(0, (S.cart.length === 1 ? (S.ship.rows || []).length : splitFor(x).length) - 1); if (!k) return; var net = k * SPLIT_NET, vat = Math.round(net * ((x.price && x.price.rate) || 0)) / 100; f.n += k; f.net += net; f.vat += vat; f.gross += net + vat; }); return f; }
  function splitSum(x) { return (S.ship.rows || []).reduce(function (a, r) { return a + (+(r.n || {})[x.id] || 0); }, 0); }
  function splitState() { return S.cart.map(function (x) { var is = splitSum(x), all = +x.copies || 0, d = all - is, t = S.cart.length > 1 ? esc(x.title) + ": " : "";
    return '<div class="' + (d ? "bad" : "ok") + '">' + t + (d ? is.toLocaleString(NLOC) + " von " + all.toLocaleString(NLOC) + " Stück verteilt – " + (d > 0 ? "noch " + d.toLocaleString(NLOC) + " offen" : (-d).toLocaleString(NLOC) + " zu viel") : "✓ alle " + all.toLocaleString(NLOC) + " Stück verteilt") + "</div>"; }).join(""); }
  function splitErr() { if (!splitActive()) return "";
    var no = splitNo(); if (no) return "„" + no.title + "“ kann nur an eine Adresse geliefert werden.";
    var rows = S.ship.rows || [], names = { firstName: "Vorname", lastName: "Nachname", street: "Straße und Hausnummer", zip: "PLZ", city: "Ort", phone: "Telefon" };
    if (rows.length < 2) return "Bitte mindestens zwei Lieferadressen angeben.";
    for (var i = 0; i < rows.length; i++) { var r = rows[i], bad = [];
      ["firstName", "lastName", "street", "zip", "city"].forEach(function (k) { if (!r[k] || (k === "street" && !/\d/.test(r[k])) || (k === "zip" && !zipRx("AT").test(r[k]))) bad.push(names[k]); });
      if (r.phone && !/^[+0-9 ()\/-]{6,40}$/.test(r.phone)) bad.push(names.phone);
      if (bad.length) return "Adresse " + (i + 1) + " – bitte prüfen: " + bad.join(", ");
      if (!S.cart.some(function (x) { return +(r.n || {})[x.id] > 0; })) return "Adresse " + (i + 1) + ": Bitte eine Stückzahl angeben."; }
    for (var j = 0; j < S.cart.length; j++) { var x = S.cart[j], sum = splitSum(x);
      if (rows.some(function (r) { var v = (r.n || {})[x.id]; return v && (+v < 0 || +v !== Math.floor(+v)); })) return "„" + x.title + "“: Bitte ganze Stückzahlen angeben.";
      if (sum !== +x.copies) return "„" + x.title + "“: " + sum.toLocaleString(NLOC) + " von " + (+x.copies).toLocaleString(NLOC) + " Stück sind verteilt."; }
    return ""; }
  function splitSave(f) { if (!splitActive()) return; (S.ship.rows || []).forEach(function (r, i) {
    SPLIT_F.forEach(function (k) { var el = f.elements["m" + i + "_" + k]; if (el) r[k] = el.value.trim(); });
    r.n = r.n || {}; S.cart.forEach(function (x) { var el = f.elements["m" + i + "_n_" + x.id]; if (el) r.n[x.id] = el.value.trim(); }); }); }
  function splitAct(k) { saveAddr(); S.ship = S.ship || { country: "AT" };
    if (k === "split") { S.ship.multi = !S.ship.multi;
      if (S.ship.multi) { S.ship.on = false;
        if (!S.ship.rows || S.ship.rows.length < 2) { var c = S.customer || {}, a = { n: {} }; SPLIT_F.forEach(function (q) { a[q] = q === "company" && S.ctype !== "company" ? "" : c[q] || ""; }); S.ship.rows = [a, { n: {} }]; } } }
    else if (k === "splitadd") { if (S.ship.rows.length < SPLIT_MAX) S.ship.rows.push({ n: {} }); }
    else if (/^splitdel-/.test(k)) S.ship.rows.splice(+k.slice(9), 1);
    splitStore(); render(); }
  function splitBox() { if (!splitCan()) return ""; var no = splitNo(), on = splitActive(), rows = (S.ship && S.ship.rows) || [], co = S.ctype === "company", one = S.cart.length === 1;
    if (no && !on) return "";
    return '<div class="ps-shipbox"><label class="ps-cb"><input type="checkbox" data-act="split"' + (on ? " checked" : "") + '><span><b>Auf mehrere Adressen aufteilen</b> – eine Bestellung, eine Rechnung, je Adresse ein eigenes Paket. Aufpreis je zusätzlicher Adresse' + (one ? "" : " und Artikel") + ": " + eur(co ? SPLIT_NET : SPLIT_NET * 1.2) + (co ? " netto" : "") + ".</span></label>" +
      (on ? rows.map(function (r, i) { var p = "m" + i + "_";
        return '<fieldset class="ps-shipf"><legend>Adresse ' + (i + 1) + "</legend>" +
          S.cart.map(function (x) { return field(p + "n_" + x.id, (one ? "Stückzahl" : esc(x.title) + " – Stückzahl") + " (von " + (+x.copies || 0).toLocaleString(NLOC) + ")", (r.n || {})[x.id], 'type="number" min="0" step="1" inputmode="numeric" data-split="1"'); }).join("") +
          field(p + "company", "Firma / Verein", r.company) +
          '<div class="ps-row2">' + field(p + "firstName", "Vorname *", r.firstName) + field(p + "lastName", "Nachname *", r.lastName) + "</div>" +
          field(p + "street", "Straße und Hausnummer *", r.street) +
          '<div class="ps-row2"><div class="ps-zipcity">' + field(p + "zip", "PLZ *", r.zip, 'inputmode="numeric"') + field(p + "city", "Ort *", r.city) + "</div>" + field(p + "phone", "Telefon vor Ort", r.phone, 'type="tel"') + "</div>" +
          (rows.length > 2 ? '<button type="button" class="ps-link" data-act="splitdel-' + i + '">Adresse ' + (i + 1) + " entfernen</button>" : "") + "</fieldset>"; }).join("") +
        '<div class="ps-splitsum" id="psSplitSum" aria-live="polite">' + splitState() + "</div>" +
        (rows.length < SPLIT_MAX ? '<button type="button" class="ps-btn small" data-act="splitadd">+ Weitere Adresse</button>' : "") : "") + "</div>"; }
  function splitCards() { if (!splitActive()) return "";
    return (S.ship.rows || []).map(function (r, i) { return '<div class="ps-co-card"><span class="ps-co-k">Lieferadresse ' + (i + 1) + "</span><b>" + [r.company, (r.firstName + " " + r.lastName).trim()].filter(Boolean).map(esc).join("<br>") + "</b><span>" + esc(r.street) + "<br>" + esc(r.zip + " " + r.city) + (r.phone ? "<br>Tel. " + esc(r.phone) : "") +
      S.cart.filter(function (x) { return +(r.n || {})[x.id] > 0; }).map(function (x) { return "<br><b>" + (+r.n[x.id]).toLocaleString(NLOC) + "\u00a0Stk.</b>" + (S.cart.length > 1 ? " " + esc(x.title) : ""); }).join("") + "</span></div>"; }).join(""); }
  function splitLi(co) { var f = splitFee(); return f.n ? "<li><span>" + f.n + (f.n > 1 ? " zusätzliche Lieferadressen" : " zusätzliche Lieferadresse") + "</span><b>" + eur(co ? f.net : f.gross) + "</b></li>" : ""; }
  document.addEventListener("input", function (e) { var t = e.target; if (!t || !t.form || !/^m\d+_/.test(t.name || t.id || "")) return; var n0 = splitFee().n; splitSave(t.form); splitStore(); var b = document.getElementById("psSplitSum"); if (b) b.innerHTML = splitState();
    var pr = document.getElementById("psPrice"); if (pr && S.step === 5 && splitFee().n !== n0) pr.outerHTML = cartAside(); });
  function cartTotals(noFee) { var t = cartTotals0(noFee), f = noFee ? null : splitFee(); if (f && f.n) { t.net += f.net; t.vat += f.vat; t.gross += f.gross; t.split = f; } return t; }
  function cartTotals0(noFee) { var t = { net: 0, vat: 0, gross: 0, rate: null, missing: false }; S.cart.forEach(function (x) { if (!x.price) { t.missing = true; return; } t.net += +x.price.net || 0; t.vat += +x.price.vat || 0; t.gross += +x.price.gross || 0; if (x.designFee) { t.net += +x.designFee.net || 0; t.vat += +x.designFee.vat || 0; t.gross += +x.designFee.gross || 0; } if (t.rate == null) t.rate = x.price.rate; });
    var cf = checkFee(); if (!noFee && cf && S.cart.length) { var fn = cf / (1 + (t.rate || 0) / 100); t.gross += cf; t.net += fn; t.vat += cf - fn; t.fee = cf;
      t.nPro = S.cart.filter(function (x) { return itemCheck(x) === "pro"; }).length; t.nGra = S.cart.filter(function (x) { return itemCheck(x) === "graphic"; }).length; t.graSum = S.cart.reduce(function (a, x) { return a + (itemCheck(x) === "graphic" ? gFee(x) : 0); }, 0); }
    if (!noFee && protOn() && !t.missing) { var pn = protNet(S.cart.reduce(function (a, x) { return a + (x.price ? +x.price.net || 0 : 0) + (x.designFee ? +x.designFee.net || 0 : 0); }, 0)), pv = pn * (t.rate || 0) / 100; t.net += pn; t.vat += pv; t.gross += pn + pv; t.prot = pn + pv; t.protNet = pn; }
    var cr = noFee || t.missing ? null : creditOff(); if (cr) { t.net -= cr.net; t.gross -= cr.gross; t.vat = t.gross - t.net; t.cr = cr; }   // Probedruck-Gutschrift (Server rechnet genauso)
    ["net", "vat", "gross"].forEach(function (k) { t[k] = Math.round(t[k] * 100) / 100; }); return t; }
  var rqSeq = 0;
  /* Warenkorb-Erinnerung (Wunsch Simon 06.11.2026, nur mit Häkchen): Warenkorb ohne Vorschaubilder auf dem Server merken – kommt keine Bestellung,
     schickt der Server nach 1 und 5 Tagen eine Erinnerung und nach 10 Tagen den Hinweis „wird gelöscht“ mit „Nicht löschen“ (Simon 10.11.2026) – Link /print?wk=…&t=… stellt den Warenkorb wieder her */
  function cartRemind() {
    if (!S.cart.length || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(S.customer.email || "")) return;
    var items = S.cart.map(function (x) { var y = JSON.parse(JSON.stringify(x)); delete y.preview; if (y.motifs) y.motifs.forEach(function (m) { delete m.preview; }); return y; });
    api("/print/api/cartremind", { email: S.customer.email, firstName: S.customer.firstName || "", on: !!S.crOpt, items: items }).catch(function () {});
  }
  function cartRestore(id, t, op) {
    op = op === "keep" || op === "stop" ? op : "";
    var dazu = /[?&]dazu=1(&|$)/.test(location.search);   /* Simon 23.11.2026: Warenkorb-Link mit &dazu=1 legt die Positionen zum bestehenden Warenkorb dazu statt ihn zu ersetzen */
    api("/print/api/cartremind?id=" + encodeURIComponent(id) + "&t=" + encodeURIComponent(t) + (op ? "&op=" + op : ""), null, "GET").then(function (j) {
      try { history.replaceState(null, "", "/print?warenkorb"); } catch (e) {}
      if (!j.ok || !Array.isArray(j.items)) { toast(j.error || "Warenkorb nicht mehr verfügbar", true); go(4, true); return; }
      if (op === "stop") { toast("Erledigt – wir schicken dir zu diesem Warenkorb keine Erinnerungen mehr."); }
      if (op === "keep") { setTimeout(function () { toast("Dein Warenkorb bleibt gespeichert" + (j.until ? " – bis " + new Date(j.until + "T12:00:00").toLocaleDateString(LOC) : "") + "."); }, 1800); }
      var have = {}; S.cart.forEach(function (x) { have[(x.fileId || "nofile:" + JSON.stringify(x.sel)) + "|" + x.product + "|" + x.copies] = 1; });
      // fertiger Warenkorb-Link aus dem Cockpit (j.link): ersetzt den Warenkorb – keine alten Stände/fremden Positionen (Simon 12.11.2026)
      var add = cartFix(viaUs(j.items)).filter(function (x) { return x && x.product && (x.fileId || x.noFile || x.needFile) && (j.link || !have[(x.fileId || "nofile:" + JSON.stringify(x.sel)) + "|" + x.product + "|" + x.copies]) && prodByKey(x.product); });
      if (j.link && dazu) add = add.filter(function (x) { return !have[(x.fileId || "nofile:" + JSON.stringify(x.sel)) + "|" + x.product + "|" + x.copies]; });
      if (j.link && !dazu && S.cart.length) toast("Dein Warenkorb wurde durch das Angebot ersetzt");
      S.cart = j.link && !dazu ? add : S.cart.concat(add); cartSave(); if (j.link && !dazu) splitRestore(j); if (j.email && !S.customer.email) S.customer.email = j.email;
      toast(add.length ? "Dein Warenkorb ist wieder da – Preise werden aktualisiert" : "Dein Warenkorb ist schon da"); go(4, true); requoteCart();
    }).catch(function () { go(4, true); });
  }
  function requoteCart() {
    var seq = ++rqSeq; S.quoting = S.cart.length; S.cartErr = {}; S.credit = null;
    if (!S.voucher) { var pc = S.cart.filter(function (x) { return x.probe && !isSmp(x.sel); })[0]; if (pc) S.voucher = pc.probe; }   // Auflage aus dem Probedruck-Link: Code hängt an der Position
    S.cart.forEach(function (x) {
      api("/print/api/price", { product: x.product, sel: x.sel, copies: x.copies, urgency: x.urgency, wish: x.wish, pm: x.pm, custom: x.custom, textile: x.textile, country: S.customer.country || "AT", zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "", voucher: S.voucher || "" }).then(function (j) {
        if (seq !== rqSeq) return; S.quoting--;
        if (S.voucher) { if (j.voucherErr) { S.voucherErr = j.voucherErr; S.voucherOk = ""; } else if (j.voucher && j.voucher.credit) { S.credit = j.voucher.credit; S.voucherOk = "Probedruck-Gutschrift"; S.voucherErr = ""; } else if (j.voucher) { S.voucherOk = j.voucher.code + " · " + String(j.voucher.pct).replace(".", ",") + " % Rabatt"; S.voucherErr = ""; } }
        if (j.ok && j.labels && j.labels.length) x.labels = j.labels.slice(0, 12); if (j.ok) x.price = { net: j.price.net, gross: j.price.gross, vat: j.price.vat, rate: j.price.rate, deliveryDate: j.price.deliveryDate, taxNote: j.price.taxNote, bonus: j.price.bonus || null }; else { x.price = null; S.cartErr[x.id] = j.error || "Preis nicht verfügbar"; }
        if (j.qtyNext && j.qtyNext.copies) x.qtyNext = j.qtyNext; else delete x.qtyNext;
        if (!S.quoting && S.credit && !creditItem()) { S.voucherErr = S.credit.min ? "Die Probedruck-Gutschrift gilt für die Auflage desselben Produkts ab " + S.credit.min + " € netto." : "Die Probedruck-Gutschrift gilt nur für die Auflage desselben Produkts ab 2 Stück."; S.voucherOk = ""; S.credit = null; }
        if (!S.quoting) { cartSave(true); if (S.step === 6 || S.step === 4) render(); }
      }).catch(function () { if (seq !== rqSeq) return; S.quoting--; S.cartErr[x.id] = "Keine Verbindung"; if (!S.quoting && S.step === 6) render(); });
    });
  }
  // Textil: Größen und Stückzahl je Größe (Simon 02.12.2026) – aus der Beschriftung „Größen“, sonst aus den Größen-Kürzeln
  function sizeLine(x) { if (!x.textile || !x.textile.sizes) return ""; var l = (x.labels || []).filter(function (q) { return q && /^größen$/i.test(q[0]); })[0];
    var t = l ? String(l[1]) : Object.keys(x.textile.sizes).map(function (k) { return (/^woman-/.test(k) ? "Damen " : "") + k.replace(/^unisex_|^woman-/, "").toUpperCase() + " × " + x.textile.sizes[k]; }).join(", ");
    return t ? '<span class="ps-ci-sz" style="display:block;font-weight:600;margin-top:2px">Größen: ' + esc(t.replace(/Unisex /g, "").replace(/, /g, " · ")) + "</span>" : ""; }
  function itemLine(x, noQty) { return [x.size, noQty ? "" : (+x.n || +x.copies || 0).toLocaleString(NLOC) + "\u00a0" + (x.unit || "Stk.") + ""].concat((x.labels || []).filter(function (l) { return l && l[1] && !/format|größe|auflage/i.test(l[0]) && !NONE_RX.test(String(l[1]).trim()); }).slice(0, 5).map(function (l) { return l[1]; })).filter(Boolean).join(" · "); }
  function itemThumb(x) { return x.fileId ? '<button type="button" class="ps-ci-pvb" data-act="cpages:' + esc(x.id) + '" title="Alle Seiten ansehen" aria-label="Alle Seiten ansehen">' + itemThumb0(x) + '<i class="ps-ci-pvz" aria-hidden="true">⤢</i></button>' : itemThumb0(x); }
  function itemThumb0(x) { var pp = prodByKey(x.product) || {}, im = imgOk(x.img) ? x.img : imgOk(pp.img) ? pp.img : "";
    var mp = (x.motifs || []).filter(function (m) { return m.preview; }).slice(0, 4);   // mehrere Motive: aufgefächerter Stapel aller Motive
    if (mp.length > 1) return '<span class="ps-ci-img ps-ci-stack" title="' + x.motifs.length + ' Motive">' + mp.map(function (m, i) { return '<img src="' + esc(m.preview) + '" alt="" loading="lazy" style="--i:' + i + ";--n:" + mp.length + '">'; }).join("") + '<b>' + x.motifs.length + "</b></span>";
    // Textil ohne Kleidungsfoto (Caps, Mützen, Schürzen …): die Vorschau zeigt nur die Druckfläche – im Warenkorb das Produktfoto zeigen (Simon 10.12.2026)
    im = colImg(im, (x.sel || {}).color);   // eigene Produktfotos (/print/eigen/…?f=Farbe) in der gewählten Farbe statt der Standardfarbe
    if (x.cap && (x.capPv || im)) return '<span class="ps-ci-img"><img src="' + esc(x.capPv || im) + '" alt="" loading="lazy"' + (x.capPv && im ? ' data-fb="' + esc(im) + '"' : "") + "></span>";
    if (x.textile && im && texGarm(x.title || pp.title) === "other") return '<span class="ps-ci-img"><img src="' + esc(im) + '" alt="" loading="lazy"></span>';
    return '<span class="ps-ci-img">' + (x.preview || im ? '<img src="' + esc(x.preview || im) + '" alt="" loading="lazy"' + (x.preview && im ? ' data-fb="' + esc(im) + '"' : "") + ">" : '<span aria-hidden="true">' + esc(x.icon || pp.icon || "🖨️") + "</span>") + "</span>"; }
  // Aktionsbanner: Code kopieren / Banner schließen (merkt sich das Gerät)
  document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-promo-copy],[data-promo-x]"); if (!b) return;
    if (b.hasAttribute("data-promo-x")) { try { localStorage.setItem("fsc-print-promo-x", b.getAttribute("data-promo-x")); } catch (er) {} document.documentElement.classList.add("promo-x"); return; }
    var code = b.getAttribute("data-promo-copy"), lab = b.querySelector("i"); copyText(code).then(function () { if (lab) { lab.textContent = "Kopiert ✓"; b.classList.add("ok"); setTimeout(function () { lab.textContent = "Kopieren"; b.classList.remove("ok"); }, 2200); } toast("Code " + code + " kopiert – an der Kasse einfügen 🎉"); }, function () { window.prompt("Code kopieren:", code); }); });
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-proj]"); if (!a) return; e.preventDefault();
    galPop(+a.getAttribute("data-proj"), { title: "Druckprojekte aus der Region", ims: PROJ.map(function (x) { return "/print/projekte/" + x[0] + ".jpg"; }), alts: PROJ.map(function (x) { return x[2]; }) }); });
  document.addEventListener("click", function (e) { var c = e.target.closest && e.target.closest("[data-copy]"); if (!c) return; copyText(c.getAttribute("data-copy")).then(function () { toast("Sendungsnummer kopiert"); }, function () {}); });
  // Vorschaubild kaputt (z. B. abgelaufen) → Produktbild
  document.addEventListener("error", function (e) { var t = e.target; if (t && t.tagName === "IMG" && t.closest && t.closest(".ps-ci-img")) { var fb = t.getAttribute("data-fb"); if (fb && t.src !== fb) { t.removeAttribute("data-fb"); t.src = fb; } else t.style.visibility = "hidden"; } }, true);
  function vCart() {
    var co = S.ctype === "company", t = cartTotals();
    if (!S.cart.length) { setTimeout(function () { if (typeof fromObserve === "function") fromObserve(); }, 0); var pop = ["flyer", "visitenkarten", "plakate", "pvc-banner", "aufkleber", "tshirt-basic"].map(prodByKey).filter(Boolean);
      return '<div class="ps-panel ps-empty"><span class="ps-empty-ic" aria-hidden="true">' + (V2 ? v2Ic(V2I.cart) : "🛷") + '</span><h2>Dein Warenkorb ist leer</h2><p class="sub">Such dir ein Produkt aus, gestalte es online oder lade deine Druckdaten hoch – dein Warenkorb bleibt 30 Tage gespeichert.</p><div class="ps-nav"><span></span><button type="button" class="ps-btn primary" data-act="shop">Produkte ansehen</button></div></div>' +
        (pop.length ? '<section class="ps-hsec ps-empty-pop"><div class="ps-hsec-h"><h2>Beliebt bei unseren Kunden</h2></div><div class="ps-pcs">' + pop.map(cardSm).join("") + "</div></section>" : "") + savedHomeHtml() + recentHtml(); }
    var h = '<div class="ps-layout"><div class="ps-panel"><h2>Warenkorb</h2><p class="sub">' + S.cart.length + (S.cart.length === 1 ? " Position" : " Positionen") + " · wird 30 Tage gespeichert" + (S.me ? " – auch in deinem Kundenkonto" : ' · <button type="button" class="ps-link" data-act="konto">Anmelden</button>, um ihn auf allen Geräten zu haben') + "</p><ul class=\"ps-cart\">";
    setTimeout(cartThumbFix, 0);
    S.cart.forEach(function (x) {
      /* Stückzahl direkt im Warenkorb (Simon 16.12.2026): freies Mengenfeld mit Vorschlägen (Staffel) – auch für Positionen aus Warenkorb-Links ohne Staffel;
         geht die Menge so nicht, meldet die Preisabfrage das und bietet die nächste mögliche Menge an */
      var tl = (x.tiers && x.tiers.length ? x.tiers : (prodByKey(x.product) || {}).tiers) || [], canQ = !isSmp(x.sel) && !x.motifs && !(x.textile && x.textile.sizes && Object.keys(x.textile.sizes).length),
        qs = canQ ? '<label class="ps-ciq"><span>Stück</span><input type="number" inputmode="numeric" min="1" step="1" data-cartq="' + esc(x.id) + '" value="' + (+x.copies || 1) + '" list="psq_' + esc(x.id) + '" aria-label="Stückzahl ' + esc(x.title) + '"><datalist id="psq_' + esc(x.id) + '">' + tl.map(function (n) { return '<option value="' + n + '">'; }).join("") + "</datalist></label>" : "";
      h += "<li>" + itemThumb(x) + '<div class="ps-ci-bd"><b>' + esc(x.title) + "</b>" + (isSmp(x.sel) ? '<span class="ps-ci-smp">Probedruck</span>' : "") + "<span>" + esc(itemLine(x, canQ)) + "</span>" + sizeLine(x) + qs + feeLine(x) + (x.needFile ? '<span class="ps-ci-need">Druckdatei fehlt noch – bitte hochladen oder online gestalten</span>' : "") + '<span class="ps-ci-f">' + esc(x.needFile ? "" : x.fileName || "") + (x.fileId && is3dItem(x) ? ' <button type="button" class="ps-btn small ps-ci3d" data-act="c3d:' + esc(x.id) + '">3D-Ansicht</button>' : x.fileId ? ' · <button type="button" class="ps-link" data-act="cpages:' + esc(x.id) + '">' + (x.textile ? "Vorschau ansehen" : isCalItem(x) ? "Ansicht mit Bindung" : "Alle Seiten ansehen") + "</button>" : "") + (x.warn ? ' · <button type="button" class="ps-link ps-warnl" data-act="cwarn:' + esc(x.id) + '">⚠ Hinweise zur Datei ansehen</button>' : "") +
        (x.fileId && !is3dItem(x) ? ' · <a class="ps-link" target="_blank" rel="noopener" href="/print/api/file/' + esc(x.fileId) + "?t=" + esc(x.fileToken) + '&pdf=1">PDF</a>' : "") + '</span></div><div class="ps-ci-pr">' + (x.price ? '<span class="ps-ci-sum"><b>' + eur(itemTotal(x, co)) + "</b><small>" + (co ? "netto" : "inkl. USt") + (x.designFee && !x.designFee.merge ? " · Druck " + eur(co ? x.price.net : x.price.gross) + " + " + (x.designFee.label || "Grafik") + " " + eur(co ? x.designFee.net : x.designFee.gross) : "") + "</small></span>" : '<small>' + esc((S.cartErr || {})[x.id] || (S.quoting ? "wird berechnet …" : "Preis folgt")) + "</small>" + (x.qtyNext && x.qtyNext.copies ? '<button type="button" class="ps-btn small primary" data-act="cqty:' + esc(x.id) + '">Auf ' + x.qtyNext.copies.toLocaleString(NLOC) + " Stk. ändern · " + eur(co ? x.qtyNext.net : x.qtyNext.gross) + "</button>" : "")) +
        (x.textile && x.fileId && !x.draft ? '<button type="button" class="ps-link" data-act="carttex:' + esc(x.id) + '">Im Shirt-Designer öffnen</button> ' : "") + (x.draft ? '<button type="button" class="ps-link" data-act="cartedit:' + esc(x.id) + '">Gestaltung ändern</button> ' : x.fileId && !x.textile ? '<button type="button" class="ps-link" data-act="cartstudio:' + esc(x.id) + '">Im Studio bearbeiten</button> ' : "") +
        (x.needFile ? '<button type="button" class="ps-btn primary ps-ci-up" data-act="cartup:' + esc(x.id) + '">Druckdatei hochladen</button> ' : "") +
        ((x.fileId || x.noFile || x.needFile) && !x.textile && !x.draft ? '<button type="button" class="ps-link" data-act="cartcfg:' + esc(x.id) + '">Ausführung ändern</button> ' : "") +
        '<button type="button" class="ps-link" data-act="cartdel:' + esc(x.id) + '" aria-label="' + esc(x.title) + ' entfernen">Entfernen</button></div></li>';
    });
    adminProbe();
    h += svcRows(co) + "</ul>" + '<div class="ps-nav"><button type="button" class="ps-btn" data-act="shop">Weiter einkaufen</button><button type="button" class="ps-btn primary" data-go="5">Weiter zur Lieferung</button></div>' +
      (S.isAdmin ? '<div class="ps-adm-cl"><b>Nur für dich: Warenkorb als Link</b><p>Alle Positionen kommen in einen Link für den Kunden. Wo „Druckdatei folgt“ steht, lädt der Kunde die Datei selbst hoch. Ein alter Link kann überschrieben werden, dann zeigt er den neuen Stand.' + splitLinkInfo() + '</p>' +
        '<input type="text" data-cl-repl placeholder="Alter Warenkorb-Link (optional – wird überschrieben)" value="' + esc(S.clRepl || "") + '"><button type="button" class="ps-btn primary" data-act="cartlinkmk"' + (S.clBusy ? " disabled" : "") + '>' + (S.clBusy ? "Wird erstellt …" : "Warenkorb-Link erstellen") + "</button>" +
        (S.clLink ? '<div class="ps-adm-out"><a href="' + esc(S.clLink) + '" target="_blank" rel="noopener">' + esc(S.clLink) + '</a> <button type="button" class="ps-link" data-act="cartlinkcp">Kopieren</button></div>' : "") + "</div>" : "") + "</div>" +
      '<aside class="ps-price"><h3>Summe</h3>' + cartSumList(co) + splitUl(co) + '<div class="sum">' + (t.missing && !(co ? t.net : t.gross) ? "–" : eur(co ? t.net : t.gross)) + "<small>" + (co ? "exkl. USt" : "inkl. USt") + "</small></div>" + (co && t.gross && !FRS ? '<div class="sum2">' + eur(t.gross) + "<small>inkl. USt</small></div>" : "") +
      '<p class="note">inkl. Versand innerhalb Österreichs · ' + (t.nGra ? "inkl. Grafikaufbereitung" + (t.nPro ? " und Profi-Datencheck" : "") : t.nPro ? "inkl. Profi-Datencheck" : "Datencheck kostenlos") + '. Der endgültige Preis wird an der Kasse mit deiner Adresse bestätigt.</p><button type="button" class="ps-btn primary ps-pcta" data-go="5">Weiter zur Lieferung →</button></aside></div>';
    return h;
  }

  // ── Kundenkonto ──
  function applyMe(j) {
    S.me = j.customer || null; S.orders = j.orders || []; S.bonus = j.bonus || null;
    if (S.me && teamTok()) setTimeout(teamAccept, 0);   // offene Team-Einladung nach Anmeldung/Bestätigung annehmen
    if (S.me) {
      var have = {}; S.cart.forEach(function (x) { have[x.id] = 1; }); var add = (j.cart || []).filter(function (x) { return x && x.id && !have[x.id]; });
      if (add.length) S.cart = S.cart.concat(add);
      var c = S.customer; ["company", "firstName", "lastName", "phone", "street", "zip", "city"].forEach(function (k) { if (!c[k] && S.me[k]) c[k] = S.me[k]; }); if (!c.email) c.email = S.me.email;
      if (S.me.type === "company") { S.ctype = "company"; if (!S.uid) S.uid = S.me.uid || ""; }
      var loc = savedLocal(); if (loc.length) api("/print/api/account/saved", { op: "merge", items: loc }).then(function (r) { if (r.ok) { S.me = r.customer; savedLocal([]); try { localStorage.removeItem("fsc-print-saved"); } catch (e) {} if (S.view === "konto" || S.step === 1) render(); } }).catch(function () {});
      cartSave(!add.length && (j.cart || []).length === S.cart.length);
    }
    headUpdate();
  }
  /* Firmen-Team (Simon 11.12.2026): Einladungs-Link ?konto&team=<Token> – Token bis nach Anmeldung/Registrierung (Code) in der Sitzung merken, dann annehmen */
  var TEAM_K = "ps-team-inv";
  function teamTok(v) { try { if (v === null) sessionStorage.removeItem(TEAM_K); else if (v) sessionStorage.setItem(TEAM_K, v); return sessionStorage.getItem(TEAM_K) || ""; } catch (e) { return v || ""; } }
  function teamInvStart(t) {
    teamTok(t); S.view = "konto"; try { history.replaceState(null, "", location.pathname + "?konto"); } catch (e) {}
    api("/print/api/account/bc/invite-info?t=" + encodeURIComponent(t)).then(function (j) {
      if (!j.ok) { teamTok(null); S.acct.err = j.error || "Die Einladung ist ungültig."; render(); return; }
      S.acct.inv = j; if (S.me) return teamAccept();
      S.acct.mode = j.hasAccount ? "login" : "register"; S.acct.email = j.email; render(); }).catch(function () {});
  }
  function teamAccept() {
    var t = teamTok(); if (!t || S.acct.invBusy) return; S.acct.invBusy = true;
    api("/print/api/account/bc/accept", { t: t }).then(function (j) { S.acct.invBusy = false;
      if (j.ok) { teamTok(null); S.me = j.customer; S.acct.inv = null; S.acct.tab = "bc"; S.view = "konto"; S.acct.err = ""; S.acct.msg = ""; toast("Willkommen im Team von " + ((j.customer.org && j.customer.org.company) || "deiner Firma") + " ✓"); render(); return; }
      if (j.status !== 403) teamTok(null);   // falsche E-Mail-Adresse: Link merken, damit nach dem Anmelden mit der richtigen Adresse angenommen wird
      S.acct.err = j.error || "Die Einladung konnte nicht angenommen werden."; S.view = "konto"; render(); }).catch(function () { S.acct.invBusy = false; });
  }
  function refreshMe() { api("/print/api/account/me").then(function (j) { if (j.ok && j.customer) S.me = j.customer; }).catch(function () {}); }
  function loadMe() { api("/print/api/account/me").then(function (j) { if (j.ok) { applyMe(j); if (S.cat) { var sp = root.querySelector(".ps-status[data-oid]"); if (sp && LIVE.o) { if (!liveBusy()) renderStatus(LIVE.o, LIVE.id, LIVE.t); } else if (!sp && !(LIVE.statusMode && !S.view)) render(); } } }).catch(function () {}); }   // Bestellseite nicht durch die Startseite ersetzen
  function headUpdate() {
    document.querySelectorAll("[data-acct-link]").forEach(function (a) { var l = a.querySelector("[data-acct-label]"); if (l && l.hasAttribute("data-fix")) return; if (l) l.textContent = S.me ? "Konto" : "Anmelden"; else a.textContent = S.me ? "Mein Konto" : "Anmelden"; });
    var cur = S.view === "konto" ? "konto" : S.view === "xmas" ? "" : !S.view && root.querySelector(".ps-status[data-oid]") ? (S.me ? "konto" : "") : S.step >= 4 && !S.view ? "cart" : S.step === 1 ? (S.page === "produkte" ? "produkte" : "home") : "produkte";
    document.querySelectorAll("[data-bn]").forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-bn") === cur); });
    document.querySelectorAll("[data-saved-n]").forEach(function (b) { b.textContent = String(savedList().length); });
    document.querySelectorAll("[data-cart-n]").forEach(function (b) { var was = +b.textContent || 0; b.textContent = S.cart.length ? String(S.cart.length) : ""; b.hidden = !S.cart.length;
      if (S.cart.length > was && was >= 0 && b.isConnected) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); } });   // kurzer Hüpfer, wenn etwas in den Warenkorb kommt
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-acct-link],[data-cart-link]"); if (!a || !S.cat) return; e.preventDefault();
    if (a.hasAttribute("data-acct-link")) { S.view = "konto"; S.acct.err = ""; S.acct.msg = ""; render(); } else { S.view = ""; go(4); }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  function acctField(id, label, type, val, ac) { return '<div class="ps-field"><label for="ac_' + id + '">' + label + '</label><input id="ac_' + id + '" name="' + id + '" type="' + (type || "text") + '" value="' + esc(val || "") + '"' + (ac ? ' autocomplete="' + ac + '"' : "") + "></div>"; }
  /* Visitenkarten-Editor (print/bcard.js) erst bei Bedarf laden */
  var bcP = null;
  function bcMount() {
    if (!bcP) bcP = new Promise(function (res, rej) { if (window.PrintBCard) return res(); var s = document.createElement("script"); s.src = "/print/bcard.js?v=" + (window.PRINT_V || "1"); s.onload = res; s.onerror = function () { bcP = null; rej(new Error("Konnte nicht geladen werden")); }; document.head.appendChild(s); });
    bcP.then(function () { var el = document.getElementById("psBcard"); if (el && window.PrintBCard) window.PrintBCard.mount(el, { me: S.me, fonts: (S.cat && S.cat.fonts) || [], countries: (S.cat && S.cat.countries) || [], toast: toast, eur: eur, onOrder: function () { refreshMe(); } }); })
      .catch(function (e) { var el = document.getElementById("psBcard"); if (el) el.innerHTML = '<p class="ps-err">' + esc(e.message) + "</p>"; });
  }
  function vAccount() {
    var A = S.acct, h = '<div class="ps-acct">';
    var back = '<button type="button" class="ps-link" data-act="shop">← Zurück zum Shop</button>';
    var msg = (A.msg ? '<p class="ps-ok" role="status">' + esc(A.msg) + "</p>" : "") + '<p class="ps-err" role="alert">' + esc(A.err) + "</p>";
    if (!S.me) {
      var m = A.mode, f = function (inner, act, btn) { return '<form class="ps-form" data-acct-form="' + act + '" novalidate>' + inner + msg + '<button type="submit" class="ps-btn primary"' + (A.busy ? " disabled" : "") + ">" + (A.busy ? '<span class="ps-spin"></span> ' : "") + btn + "</button></form>"; };
      h += back + (V2 ? '<div class="ps-v2login">' : "") + '<div class="ps-panel">' +
        (A.inv ? '<p class="ps-help ps-info">Einladung von <b>' + esc(A.inv.company) + "</b>: " + (A.inv.hasAccount ? "Melde dich" : "Lege ein Konto an") + " mit <b>" + esc(A.inv.email) + "</b> an – danach kannst du eure Visitenkarten bestellen" + (A.inv.site ? " (Lieferung an „" + esc(A.inv.site) + "“)" : "") + ".</p>" : "") +   /* Firmen-Team */
        '<div class="ps-seg" role="group" aria-label="Konto"><button type="button" data-act="am:login" aria-pressed="' + (m === "login" || m === "forgot" || m === "reset") + '">Anmelden</button><button type="button" data-act="am:register" aria-pressed="' + (m === "register" || m === "code") + '">Registrieren</button></div>';
      if (m === "login") h += "<h2>Anmelden</h2>" + f(acctField("email", "E-Mail", "email", A.email, "email") + acctField("password", "Passwort", "password", "", "current-password"), "login", "Anmelden") + '<p><button type="button" class="ps-link" data-act="am:forgot">Passwort vergessen?</button></p>';
      else if (m === "register") h += '<h2>Kundenkonto anlegen</h2><p class="sub">Bestellungen im Blick, Adresse gespeichert, Warenkorb auf allen Geräten. Wir schicken dir einen Bestätigungscode per E-Mail.</p>' +
        f('<div class="ps-row2">' + acctField("firstName", "Vorname", "text", "", "given-name") + acctField("lastName", "Nachname", "text", "", "family-name") + "</div>" + acctField("email", "E-Mail", "email", A.email, "email") + acctField("password", "Passwort (mind. 8 Zeichen)", "password", "", "new-password") +
          (FRS ? "" : '<label class="ps-cb"><input type="checkbox" name="newsletter"><span>Jeden Montag Druck-Tipps und ein Designer-Tipp, einmal im Monat ein 5-%-Code per E-Mail (jederzeit abbestellbar)</span></label>'), "register", "Konto anlegen");   // FR-Shop: kein Newsletter (Simon 02.12.2026)
      else if (m === "code") h += '<h2>E-Mail bestätigen</h2><p class="sub">Wir haben einen 6-stelligen Code an <b>' + esc(A.email) + "</b> geschickt (15 Minuten gültig). Schau bitte auch im Spam-Ordner nach.</p>" +
        f('<div class="ps-field"><label for="ac_code">Code</label><input id="ac_code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" class="ps-code"></div>', "verify", "Bestätigen") + '<p><button type="button" class="ps-link" data-act="acresend:verify">Code erneut senden</button></p>';
      else if (m === "forgot") h += '<h2>Passwort vergessen</h2><p class="sub">Gib deine E-Mail-Adresse ein – wir schicken dir einen Code zum Zurücksetzen.</p>' + f(acctField("email", "E-Mail", "email", A.email, "email"), "forgot", "Code senden") + '<p><button type="button" class="ps-link" data-act="am:login">Zurück zur Anmeldung</button></p>';
      else if (m === "reset") h += '<h2>Neues Passwort</h2><p class="sub">Code aus der E-Mail an <b>' + esc(A.email) + "</b> und neues Passwort eingeben.</p>" +
        f('<div class="ps-field"><label for="ac_code">Code</label><input id="ac_code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" class="ps-code"></div>' + acctField("password", "Neues Passwort (mind. 8 Zeichen)", "password", "", "new-password"), "reset", "Passwort speichern") + '<p><button type="button" class="ps-link" data-act="acresend:reset">Code erneut senden</button></p>';
      var why = V2 ? '<aside class="ps-v2why"><h2>Dein Kundenkonto</h2><p class="pd-muted">Kostenlos – bestellen geht auch ohne Konto.</p><ul>' +
        [["box", "Bestellungen verfolgen", "Status und Sendungsverfolgung an einem Ort"], ["pen", "Entwürfe speichern", "im Online-Designer gestalten und später – auch auf einem anderen Gerät – weitermachen"], ["heart", "Merkliste", "Ausführungen merken und per Link teilen"], ["check", "Nochmal bestellen", "mit derselben Druckdatei, Menge und Ausführung frei änderbar"], ["home", "Für Firmen", "Nettopreise, Kauf auf Rechnung und Bonusprogramm"]]
          .map(function (x) { return "<li>" + v2Ic(V2I[x[0]]) + "<span><b>" + x[1] + "</b>" + x[2] + "</span></li>"; }).join("") + "</ul></aside></div>" : "";
      return h + "</div>" + why + "</div>";
    }
    var me = S.me, co = me.type === "company", tab = A.tab || "start", fm = function (k) { return A.form === k ? msg : ""; };
    var TABS = [["start", "Übersicht"], ["orders", "Bestellungen" + (S.orders.length ? " (" + S.orders.length + ")" : "")], ["saved", "Merkliste" + ((me.saved || []).length ? " (" + me.saved.length + ")" : "")], ["drafts", "Entwürfe" + ((me.drafts || []).length ? " (" + me.drafts.length + ")" : "")], ["address", "Adresse"], ["settings", "Einstellungen"]];
    var bcOk = !!(me.org || (me.features && me.features.bc && me.type === "company")); if (bcOk)   /* me.org: Firmen-Team (Simon 11.12.2026) – auch Mitarbeiter-Konten */ TABS.splice(1, 0, ["bc", "Visitenkarten"]); else if (tab === "bc") tab = "start";   /* Visitenkarten-Vorlagen: nur freigeschaltete Firmenkonten (Simon 19.11.2026) */
    var ini = ((me.firstName || "")[0] || "") + ((me.lastName || "")[0] || "") || (me.email || "?")[0];
    if (V2) {   // Vorschau Kundenportal (Entwurf Simon 04.11.2026): Menü links, Begrüßung, Kennzahlen, letzte Bestellungen als Tabelle
      var AIC = { start: V2I.home, orders: V2I.box, saved: V2I.heart, drafts: V2I.pen, address: V2I.pin, settings: V2I.user, bc: V2I.pen };
      var NM = { address: "Adressbuch", settings: "Profil & Einstellungen", bc: "Visitenkarten" };
      h += '<div class="ps-v2acct"><aside class="side"><h2>Mein Konto</h2><nav role="tablist" aria-label="Kundenkonto">' + TABS.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (tab === t[0]) + '" data-act="atab:' + t[0] + '">' + v2Ic(AIC[t[0]]) + "<span>" + esc(NM[t[0]] || t[1]) + "</span></button>"; }).join("") +
        '<button type="button" class="out" data-act="aclogout">' + v2Ic(V2I.logout) + "<span>Abmelden</span></button></nav></aside><div class=\"main\"><h1 class=\"hi\">Hallo" + (me.firstName ? ", " + esc(me.firstName + (me.lastName ? " " + me.lastName : "")) : "") + ' <span aria-hidden="true">👋</span></h1><p class="pd-muted sub">Verwalte hier deine Bestellungen, Merkliste und Kontodaten.' + (co && me.company ? " · " + esc(me.company) : "") + "</p>";
    } else
    h += back + '<div class="ps-acct-hd"><span class="av" aria-hidden="true">' + esc(ini.toUpperCase()) + '</span><div class="nm"><h2>Hallo' + (me.firstName ? " " + esc(me.firstName) : "") + '!</h2><div class="ps-acct-meta"><span class="em">' + esc(me.email).replace("@", "@<wbr>") + '</span><span class="ps-acct-type ' + (co ? "co" : "pr") + '">' + (co ? "Firmenkonto" : "Privatkonto") + "</span>" + (co && me.company ? '<span class="cn">' + esc(me.company) + "</span>" : "") + '</div></div><button type="button" class="ps-btn small" data-act="aclogout">Abmelden</button></div>' +
      '<nav class="ps-acct-nav" role="tablist" aria-label="Kundenkonto">' + TABS.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (tab === t[0]) + '" data-act="atab:' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</nav>";
    // Bestellzeile: Produkt + Preis, Metazeile, Fortschritt (Punkte + Status + Datum), Knöpfe
    var price = function (o) { return '<b class="pr">' + eur(co ? o.net : o.gross) + (co ? "<small>netto</small>" : "") + "</b>"; };
    var orderRow = function (o) {
      return '<li class="ps-ord"><div class="hd"><a class="t" href="' + ordUrl(o) + '"><b>' + esc(o.product) + "</b>" + ordMeta(o) + "</a>" + price(o) + "</div>" +
        '<div class="ft">' + miniTrack(o) + ordActs(o) + "</div></li>"; };
    if (tab === "bc") h += '<div class="ps-panel ps-bcard" id="psBcard"><p class="pd-muted"><span class="ps-spin"></span> Wird geladen …</p></div>';
    else if (tab === "start" && V2) {
      var st = [[S.orders.length, "Bestellungen", "atab:orders"], [(me.saved || []).length, "Gemerkt", "atab:saved"], [(me.drafts || []).length, "Gespeicherte Entwürfe", "atab:drafts"], [S.cart.length, "Im Warenkorb", ""]];
      h += '<div class="ps-v2stats">' + st.map(function (x) { return '<button type="button" ' + (x[2] ? 'data-act="' + x[2] + '"' : "data-cart-link") + "><b>" + x[0] + "</b><span>" + x[1] + "</span></button>"; }).join("") + "</div>";
      h += '<section class="ps-v2last"><div class="hd"><h2>Letzte Bestellungen</h2>' + (S.orders.length ? '<button type="button" class="ps-link" data-act="atab:orders">Alle Bestellungen →</button>' : "") + "</div>" +
        (S.orders.length ? '<div class="tbl"><table><thead><tr><th>Bestellnummer</th><th>Produkt</th><th>Datum</th><th>Status</th><th class="r">Betrag</th></tr></thead><tbody>' + S.orders.slice(0, 5).map(function (o) { var c = CHIP[o.status] || [o.statusText || o.status, ""];
          return '<tr><td><a href="' + ordUrl(o) + '">' + esc(o.nr) + "</a></td><td>" + esc(o.product) + "</td><td>" + esc(new Date(o.createdAt).toLocaleDateString(LOC)) + '</td><td><span class="chip ' + esc(c[1]) + '">' + esc(c[0]) + '</span></td><td class="r">' + eur(co ? o.net : o.gross) + "</td></tr>"; }).join("") + "</tbody></table></div>"
          : '<p class="pd-muted">Noch keine Bestellungen – such dir ein Produkt aus und gestalte es online oder lade deine Datei hoch.</p><button type="button" class="ps-btn primary small" data-act="shop">Produkte ansehen</button>') + "</section>" + bonusHtml();
    } else if (tab === "start") {
      var lo = S.orders[0];
      h += '<div class="ps-acct-grid ps-acct-start">';
      h += '<section class="ps-panel ps-lastord"><h3>Letzte Bestellung</h3>' + (lo ? '<div class="ps-ord ps-ord1"><div class="hd"><a class="t" href="' + ordUrl(lo) + '"><b>' + esc(lo.product) + "</b>" + ordMeta(lo) + "</a>" + price(lo) + "</div>" +
        (trackHtml(lo.status, lo.steps) || '<div class="ft">' + miniTrack(lo) + "</div>") + ordActs(lo, true) + "</div>" + (S.orders.length > 1 ? '<button type="button" class="ps-link ps-allord" data-act="atab:orders">Alle ' + S.orders.length + " Bestellungen ansehen</button>" : "")
        : '<p class="pd-muted">Noch keine Bestellungen – such dir ein Produkt aus und gestalte es online oder lade deine Datei hoch.</p><button type="button" class="ps-btn primary small" data-act="shop">Produkte ansehen</button>') + "</section>";
      h += '<div class="col"><section class="ps-panel ps-qstats"><button type="button" data-cart-link><b>' + S.cart.length + "</b><span>im Warenkorb</span></button><button type=\"button\" data-act=\"atab:saved\"><b>" + (me.saved || []).length + "</b><span>Gemerkt</span></button><button type=\"button\" data-act=\"atab:orders\"><b>" + S.orders.length + "</b><span>Bestellungen</span></button></section>";
      if (!co) h += '<section class="ps-panel ps-acct-up"><h3>Bestellst du für eine Firma?</h3><p class="pd-muted">Mit einem Firmenkonto siehst du Nettopreise, bekommst Rechnungen mit Firmenname und UID und sammelst Rabatt im Bonusprogramm ' + (S.bonus && S.bonus.tiers && S.bonus.tiers.length ? "(bis\u00a0zu\u00a0" + S.bonus.tiers[S.bonus.tiers.length - 1].pct + "\u00a0%)" : "") + '.</p><button type="button" class="ps-btn small" data-act="atab:settings">In den Einstellungen umstellen</button></section>';
      if (!me.newsletter && !FRS) h += '<section class="ps-panel ps-acct-up"><h3>Druck-Tipps jeden Montag</h3><p class="pd-muted">Unser Newsletter bringt dir jede Woche Produkttipps und einen Designer-Tipp – und einmal im Monat einen 5-%-Code.</p><button type="button" class="ps-btn small" data-act="atab:settings">Newsletter aktivieren</button></section>';
      h += "</div></div>" + bonusHtml();
    } else if (tab === "orders") {
      h += '<section class="ps-panel ps-acct-orders"><h3>Meine Bestellungen</h3>' + (S.orders.length ? '<ul class="ps-olist ps-olist2">' + S.orders.map(orderRow).join("") + '</ul><p class="pd-muted" style="font-size:13px;margin-top:12px">„Nochmal bestellen“ legt die Bestellung mit derselben Druckdatei in den Warenkorb – der Preis wird dabei aktuell berechnet, Menge und Ausführung kannst du dort noch ändern.</p>' : '<p class="pd-muted">Noch keine Bestellungen.</p>') + "</section>";
    } else if (tab === "saved") {
      var sv = me.saved || [];
      h += '<section class="ps-panel"><h3>Merkliste</h3>' + (sv.length ? '<div class="ps-savs">' + sv.map(savedCard).join("") + '</div><p class="pd-muted" style="font-size:13px;margin-top:12px">Gemerkte Konfigurationen öffnen sich mit allen Optionen – der Preis wird dabei aktuell berechnet. Über „Teilen“ schickst du den Link z. B. an Kollegen zur Freigabe.</p>'
        : '<p class="pd-muted">Noch nichts gemerkt. In jedem Produkt findest du oben „Merken“ und „Teilen“ – damit speicherst du die gewählte Ausführung oder schickst sie als Link weiter.</p>') + "</section>";
    } else if (tab === "drafts") {
      var dr = me.drafts || [];
      h += '<section class="ps-panel"><h3>Gespeicherte Entwürfe</h3>' + (dr.length ? '<div class="ps-drafts">' + dr.map(function (d) {
        return '<div class="ps-draft"><a class="pv" href="/print?entwurf=' + encodeURIComponent(d.id) + "&t=" + encodeURIComponent(d.t) + '">' + (d.preview ? '<img src="' + esc(d.preview) + '" alt="">' : '<span aria-hidden="true">✎</span>') + '</a><b>' + esc(d.title) + '</b><span class="pd-muted">gespeichert am ' + esc(new Date(d.at).toLocaleDateString(LOC)) + " · noch " + Math.max(1, 60 - Math.floor((Date.now() - Date.parse(d.at)) / 864e5)) + ' Tage</span><div class="btn-row"><a class="ps-btn primary small" href="/print?entwurf=' + encodeURIComponent(d.id) + "&t=" + encodeURIComponent(d.t) + '">Weiter gestalten</a><button type="button" class="ps-link" data-act="draftdel:' + esc(d.id) + '">Entfernen</button></div></div>'; }).join("") + "</div>"
        : '<p class="pd-muted">Noch keine Entwürfe. Im Online-Designer findest du „Entwurf speichern“ – solange du angemeldet bist, landet der Entwurf hier und du kannst später (auch auf einem anderen Gerät) weitergestalten. Entwürfe bleiben 60 Tage gespeichert.</p>') + "</section>";
    } else if (tab === "address") {
      h += '<section class="ps-panel ps-acct-narrow"><h3>Rechnungs- &amp; Lieferadresse</h3><p class="pd-muted" style="margin-top:-4px">Wird an der Kasse automatisch eingesetzt.</p><form class="ps-form" data-acct-form="profile" novalidate>' +
        (co ? '<p class="ps-acct-hint">Firma: <b>' + esc(me.company || "–") + "</b>" + (me.uid ? " · UID " + esc(me.uid) : "") + ' – Firmendaten änderst du in den <button type="button" class="ps-link" data-act="atab:settings">Einstellungen</button>.</p>' : "") +
        '<div class="ps-row2">' + acctField("firstName", "Vorname", "text", me.firstName, "given-name") + acctField("lastName", "Nachname", "text", me.lastName, "family-name") + "</div>" +
        acctField("street", "Straße und Hausnummer", "text", me.street, "street-address") + '<div class="ps-row2 ps-zip">' + acctField("zip", "PLZ", "text", me.zip, "postal-code") + acctField("city", "Ort", "text", me.city, "address-level2") + "</div>" +
        acctField("phone", "Telefon (für den Paketdienst)", "tel", me.phone, "tel") + fm("profile") + '<button type="submit" class="ps-btn primary">Adresse speichern</button></form></section>';
    } else {
      var tf = A.typeOpen;
      h += '<div class="ps-acct-set">';
      h += '<section class="ps-panel"><h3>Kontotyp</h3><p class="ps-acct-cur"><span class="ps-acct-type ' + (co ? "co" : "pr") + '">' + (co ? "Firmenkonto" : "Privatkonto") + "</span>" + (me.typeAt ? ' <span class="pd-muted">seit ' + esc(new Date(me.typeAt).toLocaleDateString(LOC)) + "</span>" : "") + "</p>";
      if (!co && !tf) h += '<p class="pd-muted">Preise siehst du inkl. 20 % USt. Bestellst du für ein Unternehmen, stell auf ein Firmenkonto um: Nettopreise in der Anzeige, Rechnung mit Firmenname und UID (immer mit ausgewiesener USt – die holst du dir über den Vorsteuerabzug zurück) und Rabatt im Bonusprogramm.</p><button type="button" class="ps-btn" data-act="actype:open">Auf Firmenkonto umstellen …</button>';
      if (!co && tf) h += '<form class="ps-form ps-typeform" data-acct-form="type" novalidate><input type="hidden" name="type" value="company"><p class="pd-muted">Bitte die Firmendaten angeben – sie stehen dann auf deinen Rechnungen.</p>' +
        acctField("company", "Firmenname *", "text", me.company, "organization") + acctField("uid", "UID-Nummer (empfohlen, z. B. ATU12345678)", "text", me.uid) +
        '<label class="ps-cb"><input type="checkbox" name="confirm"><span>Ich bestelle mit diesem Konto für ein Unternehmen. Preise werden netto angezeigt, die Rechnung weist immer 20 % USt aus.</span></label>' + fm("type") +
        '<div class="btn-row"><button type="submit" class="ps-btn primary">Auf Firmenkonto umstellen</button><button type="button" class="ps-btn" data-act="actype:close">Abbrechen</button></div></form>';
      if (co) h += '<form class="ps-form" data-acct-form="type" novalidate><input type="hidden" name="type" value="company"><input type="hidden" name="confirm" value="1">' +
        '<div class="ps-row2">' + acctField("company", "Firmenname", "text", me.company, "organization") + acctField("uid", "UID-Nummer", "text", me.uid) + "</div>" +
        (me.uid ? '<p class="pd-muted" style="font-size:13px;margin:-4px 0 10px">' + (me.uidValid === true ? "✓ UID laut EU-Prüfung (VIES) gültig" : me.uidValid === false ? "UID konnte zuletzt nicht bestätigt werden (VIES nicht erreichbar) – wir prüfen bei der Bestellung erneut." : "") + "</p>" : "") + fm("type") +
        '<button type="submit" class="ps-btn primary">Firmendaten speichern</button></form>' +
        '<details class="ps-del"><summary>Zurück auf Privatkonto umstellen</summary><form class="ps-form" data-acct-form="typeprivate" novalidate><p class="pd-muted">Preise werden dann inkl. USt angezeigt, das Bonusprogramm gilt nur für Firmenkonten. Deine Firmendaten bleiben gespeichert, falls du wieder umstellst.</p><label class="ps-cb"><input type="checkbox" name="confirm"><span>Ja, auf Privatkonto umstellen</span></label>' + fm("typeprivate") + '<button type="submit" class="ps-btn">Umstellen</button></form></details>';
      h += "</section>";
      h += '<section class="ps-panel"><h3>E-Mail-Adresse</h3>' + (me.pendingEmail ? '<p class="pd-muted">Wir haben einen Code an <b>' + esc(me.pendingEmail) + '</b> geschickt (15 Minuten gültig).</p><form class="ps-form" data-acct-form="emailverify" novalidate><div class="ps-field"><label for="ac_ecode">Code</label><input id="ac_ecode" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" class="ps-code"></div>' + fm("emailverify") + '<div class="btn-row"><button type="submit" class="ps-btn primary">Neue Adresse bestätigen</button><button type="button" class="ps-link" data-act="emailcancel">Abbrechen</button></div></form>'
        : '<p class="pd-muted">Aktuell: <b>' + esc(me.email) + '</b></p><details class="ps-del"><summary>E-Mail-Adresse ändern</summary><form class="ps-form" data-acct-form="email" novalidate>' + acctField("newEmail", "Neue E-Mail-Adresse", "email", "", "email") + acctField("password", "Passwort zur Bestätigung", "password", "", "current-password") + fm("email") + '<button type="submit" class="ps-btn">Code an neue Adresse senden</button></form></details>') + "</section>";
      if (!FRS) h += '<section class="ps-panel"><h3>Newsletter</h3><form class="ps-form" data-acct-form="newsletter" novalidate><label class="ps-cb"><input type="checkbox" name="newsletter"' + (me.newsletter ? " checked" : "") + '><span>Jeden Montag Druck-Tipps und ein Designer-Tipp, einmal im Monat ein 5-%-Code per E-Mail (jederzeit abbestellbar)</span></label>' + fm("newsletter") + '<button type="submit" class="ps-btn small">Speichern</button></form></section>';
      h += '<section class="ps-panel"><h3>Passwort ändern</h3><form class="ps-form" data-acct-form="password" novalidate>' + acctField("current", "Aktuelles Passwort", "password", "", "current-password") + acctField("password", "Neues Passwort (mind. 8 Zeichen)", "password", "", "new-password") + fm("password") + '<button type="submit" class="ps-btn">Passwort ändern</button></form></section>';
      h += '<section class="ps-panel"><h3>Datenschutz</h3><p class="pd-muted">Lade alle Daten herunter, die wir zu deinem Konto speichern (Profil, Warenkorb, Entwürfe, Bestellübersicht).</p><a class="ps-btn small" href="/print/api/account/export" download>Meine Daten herunterladen</a>' +
        '<details class="ps-del"><summary>Konto löschen</summary><form class="ps-form" data-acct-form="delete" novalidate><p class="pd-muted">Dein Konto wird gelöscht. Bestellungen bewahren wir aus steuerlichen Gründen auf.</p>' + acctField("password", "Passwort zur Bestätigung", "password", "", "current-password") + fm("delete") + '<button type="submit" class="ps-btn">Konto endgültig löschen</button></form></details></section>';
      h += "</div>";
    }
    return h + (V2 ? "</div></div>" : "") + "</div>";
  }
  function bonusHtml() {
    var b = S.bonus, me = S.me; if (!b) return "";
    var tiers = '<div class="ps-tiers">' + b.tiers.map(function (t) { return '<div class="ps-tier ' + t.key + (b.tier === t.key ? " cur" : "") + '"><span class="medal" aria-hidden="true"></span><h3>' + esc(t.name) + '</h3><p class="pct">' + t.pct + " %</p><p>ab " + eur(t.from).replace(",00", "") + "</p></div>"; }).join("") + "</div>";
    if (me.type !== "company") return "";   // Privatkunden: Bonusprogramm (nur Firmen) nicht anzeigen
    var top = b.tiers[b.tiers.length - 1], pct = Math.min(100, Math.round(b.revenue / top.from * 100));
    return '<section class="ps-panel ps-bonus-acc"><h3>Bonusprogramm</h3>' +
      '<div class="ps-bstat"><div><span class="pd-muted">Deine Stufe</span><b class="lvl ' + esc(b.tier || "none") + '">' + (b.name ? esc(b.name) + " · " + b.pct + " % Rabatt" : "noch keine Stufe") + '</b></div><div><span class="pd-muted">Umsatz letzte 12 Monate (netto)</span><b>' + eur(b.revenue) + "</b></div></div>" +
      '<div class="ps-bbar" role="progressbar" aria-valuemin="0" aria-valuemax="' + top.from + '" aria-valuenow="' + b.revenue + '"><i style="width:' + pct + '%"></i>' + b.tiers.map(function (t) { return '<span style="left:' + (t.from / top.from * 100) + '%" title="' + esc(t.name) + '"></span>'; }).join("") + "</div>" +
      '<p class="ps-bnext">' + (b.next ? "Noch <b>" + eur(b.next.missing) + "</b> bis <b>" + esc(b.next.name) + "</b> (" + b.next.pct + " % auf alles)." : "Höchste Stufe erreicht – danke für dein Vertrauen!") + "</p>" + tiers +
      (b.name && b.validUntil ? '<p class="ps-bnext">' + (b.nextCheck && b.nextCheck > b.validUntil ? "Deine Stufe ist geprüft bis " + dNice(b.nextCheck) : "Deine Stufe gilt sicher bis " + dNice(b.validUntil)) + ". Danach zählt: mindestens " + eur(b.tiers.filter(function (t) { return t.key === b.tier; })[0].from / 2).replace(",00", "") + " Umsatz in den letzten 6 Monaten (aktuell " + eur(b.r6) + ").</p>" : "") +
      '<p class="pd-muted" style="font-size:13px">Der Rabatt wird automatisch abgezogen, wenn du angemeldet als Firma bestellst. Zählt: Nettoumsatz der letzten 12 Monate. Eine erreichte Stufe gilt 12 Monate; danach prüfen wir alle 2 Monate die letzten 6 Monate – wird dort nicht mindestens die halbe Schwelle erreicht, geht es eine Stufe zurück' + (b.name ? " (bei dir auf " + (b.downTo || "keine Stufe") + ")" : "") + '. Mit neuem Umsatz steigst du jederzeit wieder auf.</p></section>';
  }
  function dNice(iso) { var d = new Date(iso + "T12:00:00"); return d.getDate() + "." + (d.getMonth() + 1) + "." + d.getFullYear(); }
  function acctDo(act, form) {
    var A = S.acct, v = {}; if (form) Array.prototype.forEach.call(form.elements, function (el) { if (el.name) v[el.name] = el.type === "checkbox" ? el.checked : el.value.trim(); });
    if (v.email) A.email = v.email.toLowerCase();
    var EP = { type: "type", typeprivate: "type", emailverify: "email-verify", newsletter: "profile" }, body = { email: A.email }, url = "/print/api/account/" + (EP[act] || act);
    if (act === "login") body.password = v.password;
    else if (act === "register") Object.assign(body, { password: v.password, firstName: v.firstName, lastName: v.lastName, newsletter: !!v.newsletter });
    else if (act === "verify") body.code = v.code;
    else if (act === "reset") Object.assign(body, { code: v.code, password: v.password });
    else if (act === "profile") body = v;
    else if (act === "type") body = { type: "company", company: v.company, uid: v.uid, confirm: v.confirm === true || v.confirm === "1" };
    else if (act === "typeprivate") body = { type: "private", confirm: v.confirm === true };
    else if (act === "email") body = { newEmail: v.newEmail, password: v.password };
    else if (act === "emailverify") body = { code: v.code };
    else if (act === "newsletter") body = { newsletter: !!v.newsletter };
    else if (act === "password") body = { current: v.current, password: v.password };
    else if (act === "delete") body = { password: v.password };
    A.busy = true; A.err = ""; A.msg = ""; A.form = act; render();
    api(url, body).then(function (j) {
      A.busy = false;
      if (!j.ok) { A.err = j.error || "Das hat nicht geklappt."; render(); return; }
      if (j.needCode) { A.mode = "code"; A.msg = j.info || ""; render(); return; }
      if (act === "forgot") { A.mode = "reset"; A.msg = "Falls ein Konto existiert, ist der Code unterwegs."; render(); return; }
      if (act === "delete") { S.me = null; S.orders = []; A.mode = "login"; A.msg = "Dein Konto wurde gelöscht."; headUpdate(); render(); return; }
      if (/^(profile|type|typeprivate)$/.test(act) && S.prod) loadPrice();
      if (/^(type|typeprivate|email|emailverify|newsletter)$/.test(act)) { S.me = j.customer; if (j.bonus) S.bonus = j.bonus; A.typeOpen = false;
        if (act === "type" || act === "typeprivate") { S.ctype = S.me.type; S.uid = S.me.uid || ""; S.customer.company = S.me.company || S.customer.company; }
        if (act === "emailverify") { A.email = S.customer.email = S.me.email; }
        A.msg = { type: S.me.type === "company" && act === "type" ? "Firmenkonto aktiv – Preise werden jetzt netto angezeigt." : "Gespeichert.", typeprivate: "Auf Privatkonto umgestellt.", email: "Code an " + S.me.pendingEmail + " geschickt.", emailverify: "E-Mail-Adresse geändert.", newsletter: S.me.newsletter ? "Newsletter aktiviert – die Bestätigung kommt per E-Mail." : "Newsletter abbestellt." }[act];
        render(); return; }
      if (act === "profile") { S.me = j.customer; S.bonus = j.bonus || S.bonus; A.msg = "Gespeichert."; ["company", "firstName", "lastName", "phone", "street", "zip", "city"].forEach(function (k) { S.customer[k] = S.me[k] || S.customer[k]; }); S.ctype = S.me.type; if (S.me.uid) S.uid = S.me.uid; render(); return; }
      if (act === "password") { A.msg = "Passwort geändert."; render(); return; }
      if (j.customer) { try { localStorage.removeItem("fsc-print-verify"); } catch (e) {} if (act === "verify" && !S.view && /bestellung=/.test(location.search)) { applyMe(j); toast("Willkommen – dein Konto ist bestätigt!"); S.view = "konto"; history.replaceState(null, "", "/print?konto"); render(); return; } applyMe(j); A.msg = ""; A.err = ""; toast(act === "verify" ? "Willkommen – dein Konto ist bestätigt!" : "Angemeldet"); render(); }
    }).catch(function () { A.busy = false; A.err = "Keine Verbindung – bitte erneut versuchen."; render(); });
  }
  root.addEventListener("submit", function (e) { var f = e.target.closest("[data-acct-form]"); if (!f) return; e.preventDefault(); acctDo(f.getAttribute("data-acct-form"), f); });
  // Gastbestellung als Kundenkonto speichern (Bestellseite): danach wie beim Häkchen an der Kasse – Code per Mail, Formular „Kundenkonto bestätigen“
  root.addEventListener("submit", function (e) {
    var f = e.target.closest("[data-mkacct]"); if (!f) return; e.preventDefault();
    var x = f.getAttribute("data-mkacct").split("|"), pw = f.password.value, er = f.querySelector(".ps-err"), bt = f.querySelector("button");
    var fail = function (msg) { er.innerHTML = msg; er.hidden = false; bt.disabled = false; };
    if (pw.length < 8) return fail("Das Passwort braucht mindestens 8 Zeichen.");
    bt.disabled = true; er.hidden = true;
    api("/print/api/order/" + encodeURIComponent(x[0]) + "/account?t=" + encodeURIComponent(x[1]), { password: pw }).then(function (j) {
      if (j.ok) { try { localStorage.setItem("fsc-print-verify", j.email); } catch (err) {} toast("Fast geschafft – wir haben dir einen Code geschickt."); if (LIVE.o) { LIVE.o.canAccount = false; renderStatus(LIVE.o, LIVE.id, LIVE.t); } return; }
      if (j.exists) { S.acct.email = j.email; S.acct.mode = "login"; return fail(esc(j.error) + ' <a href="/print?konto">Zur Anmeldung</a>'); }
      fail(esc(j.error || "Das hat nicht geklappt – bitte nochmal versuchen."));
    }).catch(function () { fail("Keine Verbindung – bitte nochmal versuchen."); });
  });

  // ── Mehrere Motive (Sortenmix): Anzahl + Stückzahl je Motiv in „Ausführung“, je Motiv eine Datei/Gestaltung in „Gestalten“ ──
  S.mot = { n: 1, split: [], files: [], i: 0 };
  // Höchstzahl Motive je Auflage laut Print.com (maxDesigns, z. B. Kartensets 1, Aufkleber 5); unbekannt = 50
  function motMax() { var m = S.prod && +S.prod.maxDesigns; return m > 0 ? Math.min(50, m) : 50; }
  /* Probedruck (Simon 22.12.2026): 1 Stück mit Wasserzeichen, der bezahlte Betrag wird bei der Auflage desselben Produkts abgezogen (S.credit, Code je Position in x.probe) */
  var isSmp = function (sel) { return /^sample_/.test(String((sel || {}).sample || "")); };
  /* Auswahl erst zeigen, wenn der Server den Probedruck wirklich anbietet (höchstens 30 € inkl. USt, Simon 22.12.2026) – je Produkt, Format und Land einmal gefragt */
  var PBK = {};
  function probeOk(p, opt) {
    var cu = S.sel.size === "custom" || kind() === "banner" ? JSON.stringify(S.custom || "") : "", k = [p.key, S.sel.size, cu, S.customer.country || S.country].join("|"); if (PBK[k] != null) return PBK[k] === 1;
    PBK[k] = 0; var cfg = cfgOf(), sel = Object.assign({}, cfg.sel, { sample: opt });
    // erst nach dem eigentlichen Preis fragen (der hat Vorrang)
    new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { return api("/print/api/price", Object.assign({}, cfg, { sel: sel, copies: 1, urgency: "standard", wish: undefined, pm: "auto", motifs: undefined, country: S.customer.country || S.country || "AT", zip: "", customerType: "company", uid: "", voucher: "" })); }).then(function (j) {
      if (j.status === 429 || j.status >= 500 || j.noJson) { delete PBK[k]; return; }
      PBK[k] = j.ok ? 1 : 2; var el = root.querySelector(".ps-probe0"); if (j.ok && el && S.prod === p) el.outerHTML = probeTile(p);
    }).catch(function () { delete PBK[k]; });
    return false;
  }
  function probeTile(p) {
    var pr = (p.props || []).filter(function (x) { return x.slug === "sample"; })[0]; if (!pr || !propVisible(pr) || pr.options.length !== 2) return "";
    if (S.ctype !== "company") return '<div class="ps-probe0" hidden></div>';   // nur für Firmen (Simon 22.12.2026)
    var on = isSmp(S.sel), one = pr.options[1].slug === "sample_single"; if (!on && ((one && +S.copies < 2) || !probeOk(p, pr.options[1].slug))) return '<div class="ps-probe0" hidden></div>';
    return '<div class="ps-tile wide ps-probe' + (on ? " on" : "") + '"><span class="ps-tl">' + esc(pr.title) + '</span><div class="ps-segs n2" role="radiogroup" aria-label="' + esc(pr.title) + '">' + propItems(pr).map(function (x) { var c = String(x.val) === String(S.sel.sample || "none");
      return '<div class="ps-sgo' + (c ? " on" : "") + (x.off ? " off" : "") + '"><button type="button" role="radio" aria-checked="' + c + '" data-ddpick="prop:sample|' + esc(x.val) + '"' + (x.off ? " disabled" : "") + "><b>" + esc(x.name) + "</b><small>" + (x.off ? "mit dieser Auswahl nicht lieferbar" : isSmp({ sample: x.val }) ? "Genau 1 Stück zur Ansicht" : "Direkt die ganze Auflage") + "</small></button></div>"; }).join("") + "</div>" +
      '<span class="ps-td">' + (on ? one ? "Genau 1 Stück in deiner Ausführung. Den bezahlten Betrag ziehen wir bei der Bestellung der Auflage wieder ab." : "Genau 1 Stück in deiner Ausführung, mit Wasserzeichen. Den bezahlten Betrag ziehen wir bei der Bestellung der Auflage wieder ab." : "Erst ansehen, dann drucken: Lass dir vorab ein Stück schicken. Der Betrag wird bei der Auflage gutgeschrieben.") + ' <b class="ps-prmin">Die Gutschrift gilt ab 100 € netto Bestellwert der Auflage.</b></span></div>';
  }
  function creditItem() { var c = S.credit; return c ? S.cart.filter(function (x) { return x.product === c.product && x.price && !isSmp(x.sel) && +x.copies > 1 && +x.price.net >= (+c.min || 0); })[0] || null : null; }
  function creditOff() { var c = S.credit, x = creditItem(); if (!x) return null; var n = Math.round(Math.min(c.net, x.price.net - 1) * 100) / 100; if (!(n > 0)) return null; var r = +x.price.rate || 0; return { net: n, gross: n === c.net && r === +c.rate ? c.gross : Math.round(n * (1 + r / 100) * 100) / 100 }; }
  function probeLoad(id, t) {
    api("/print/api/probe?id=" + encodeURIComponent(id) + "&t=" + encodeURIComponent(t), null, "GET").then(function (j) {
      try { history.replaceState(null, "", "/print?warenkorb"); } catch (e) {}
      if (!j.ok || !j.item) { toast(j.error || "Dieser Probedruck ist nicht mehr verfügbar", true); go(4, true); return; }
      S.cart = S.cart.filter(function (x) { return x.probeOf !== id; }).concat(viaUs([Object.assign(j.item, { probeOf: id })])); cartSave();
      toast(j.note || "Deine Auflage liegt im Warenkorb – Menge noch wählen, der Probedruck wird abgezogen ✓", !!j.note); go(4, true); requoteCart();
    }).catch(function () { go(4, true); });
  }
  var motOk = function () { return !isSmp(S.sel) && !!S.prod && kind() === "flat" && !isLogo() && !(S.prod.custom && kind() === "banner") && motMax() > 1; };
  function motBalance() { var n = S.mot.n, c = +S.copies || 0, b = Math.floor(c / n), r = c - b * n; S.mot.split = []; for (var i = 0; i < n; i++) S.mot.split.push(b + (i < r ? 1 : 0)); }
  function motReset(keepN) { var n = keepN ? S.mot.n : 1; S.mot = { n: n, split: [], files: [], i: 0 }; motBalance(); }
  function motSum() { return S.mot.split.reduce(function (a, b) { return a + (+b || 0); }, 0); }
  function motSave() { if (S.mot.n > 1) { var i = S.mot.i, old = S.mot.files[i], pv = S.previews && S.previews[0]; S.mot.files[i] = { file: S.file, previews: S.previews, design: S.design, mode: S.mode, thumb: old && old.src === pv ? old.thumb : "", src: pv || "" }; if (pv && !S.mot.files[i].thumb) mkThumb(pv, function (t) { var f = S.mot.files[i]; if (f && f.src === pv) f.thumb = t; }); } }
  // kleines Vorschaubild (JPEG ~240 px) für den Warenkorb – große PDF-Vorschauen passen nicht in den Speicher des Warenkorbs
  function mkThumb(src, cb) { try { var im = new Image(); im.onload = function () { try { var w = 240, h = Math.max(1, Math.round(im.height * w / im.width)), c = document.createElement("canvas"); c.width = w; c.height = h; var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h); cb(c.toDataURL("image/jpeg", 0.72)); } catch (e) {} }; im.src = src; } catch (e) {} }
  function motLoad(i) { motSave(); S.mot.i = i; S.fh = null; var f = S.mot.files[i] || {}; S.file = f.file || null;   /* Schritt zurück gilt nur innerhalb eines Motivs */ S.previews = f.previews || null; S.design = f.design || null; S.mode = f.mode || ""; }
  // ein Motiv je Auflage: kurze Zeile in der Auflage-Kachel statt loser Absatz darunter (Simon 16.11.2026)
  function motNote() { return !motOk() && S.prod && kind() === "flat" && !isLogo() && motMax() === 1 ? '<span class="ps-stph">Nur ein Design (Motiv) je Position – für weitere Designs je Design eine eigene Position in den Warenkorb legen.</span>' : ""; }
  function motHtml() {
    if (!motOk()) return "";   // Hinweis „ein Motiv je Auflage“ steht klein in der Auflage-Kachel (motNote)
    var mxm = motMax(); if (S.mot.n > mxm) { S.mot.n = mxm; S.mot.files = S.mot.files.slice(0, mxm); if (S.mot.i >= mxm) S.mot.i = 0; motBalance(); }
    var n = S.mot.n, sum = motSum(), ok = sum === +S.copies;
    var segs = [1, 2, 3, 4, 5].filter(function (k) { return k <= mxm; }).map(function (k) { return '<button type="button" class="ps-mn' + (n === k ? " on" : "") + '" data-motn="' + k + '" aria-pressed="' + (n === k) + '">' + k + "</button>"; }).join("") + (mxm <= 5 ? "" : n > 5 ? '<label class="ps-mn on ps-mnin"><input type="number" inputmode="numeric" min="2" max="' + mxm + '" data-motcount="1" value="' + n + '" aria-label="Verschiedene Designs (Motive)"></label>' : '<button type="button" class="ps-mn" data-motn="6">6+</button>');
    var rows = n > 1 ? '<div class="ps-msplit">' + S.mot.split.map(function (v, i) { return '<label class="ps-ms"><span>Motiv ' + (i + 1) + '</span><input type="number" inputmode="numeric" min="1" data-mots="' + i + '" value="' + v + '"><small>' + U() + '</small></label>'; }).join("") +
      '<p class="ps-msum ' + (ok ? "ok" : "bad") + '">Zusammen: <b>' + sum.toLocaleString(NLOC) + "</b> von " + (+S.copies).toLocaleString(NLOC) + "\u00a0" + U() + "" + (ok ? " ✓" : " – bitte anpassen") + ' <button type="button" class="ps-link" data-motbal="1">gleichmäßig aufteilen</button></p></div>' : "";
    DDI.motinfo = [{ val: "1", name: "Was sind Motive?", desc: "Anzahl = wie viele Stück insgesamt gedruckt werden. Motive = wie viele verschiedene Designs (Druckdateien) darin vorkommen. Beispiel: Anzahl 500 Flyer mit 2 Motiven = 250 Stück mit Design A und 250 Stück mit Design B. Die Aufteilung legst du selbst fest, berechnet wird die Gesamtanzahl – ohne Aufpreis je Motiv. Hast du nur ein Design, lass einfach 1 gewählt." }];
    var cpS = (+S.copies).toLocaleString(NLOC) + "\u00a0" + U();
    var said = n > 1 ? '<p class="ps-mot-say"><b>' + cpS + "</b> insgesamt, aufgeteilt auf <b>" + n + " verschiedene Designs</b>:</p>" : '<p class="ps-mot-say">Gleiches Design für alle <b>' + cpS + "</b> – hast du verschiedene Designs (z. B. 2 Sorten), hier die Anzahl der Designs wählen, ohne Aufpreis.</p>";
    return '<div class="ps-tile wide ps-mot"><span class="ps-tl">Verschiedene Designs (Motive) <button type="button" class="ps-i sm" data-ddinfo="motinfo|1" aria-label="Was sind Motive?" aria-haspopup="dialog">i</button> <span class="pd-muted">· nicht die Stückzahl – nur wenn du unterschiedliche Druckdateien hast</span></span><div class="ps-mns" role="group" aria-label="Verschiedene Designs (Motive)">' + segs + "</div>" + said + rows +
      (n > 1 && sides() === 2 ? '<label class="ps-cb sm ps-msb"><input type="checkbox" data-motsb="1"' + (S.mot.sameBack !== false ? " checked" : "") + '><span>' + sideNames()[1] + " für alle Motive gleich – nur einmal hochladen</span></label>" : "") +
      (n > 1 ? '<p class="ps-help">Im nächsten Schritt lädst bzw. gestaltest du jedes Motiv einzeln' + (sides() === 2 ? (S.mot.sameBack !== false ? " – die gemeinsame " + sideNames()[1] + " kommt automatisch dazu." : " – jeweils mit Vorder- und Rückseite.") : ".") + " Bis zu " + mxm + " Motive, ohne Aufpreis. Mit mehreren Motiven wird digital gedruckt – Offsetdruck gibt es nur mit einem Motiv.</p>" : "") + "</div>";
  }

  // Verständliche Namen + Erklärungen für Fachbegriffe aus dem Print.com-Katalog
  var LBL = {
    creasing: { t: "Rillen (sauberer Falz)", force: true, o: { yes: "Ja, rillen", no: "Nein" }, d: { yes: "Vor dem Falzen wird eine feine Rille eingeprägt – so bricht das Papier nicht und der Falz wird sauber. Empfohlen ab 170 g/m².", no: "Ohne Rille – bei dünnem Papier (bis ca. 150 g/m²) völlig ausreichend." } },
    custom_shape: { t: "Schnitt", o: { clean_cut: "Gerade geschnitten (Rechteck)", custom_shape_die_cut: "Konturgeschnitten – einzeln", custom_shape_kiss_cut: "Konturgeschnitten – auf dem Bogen", custom_shape_complex: "Konturgeschnitten (eine Form)", custom_shape_simple: "Konturgeschnitten (einfache Form)" }, d: { custom_shape_complex: "Wird entlang deiner Form ausgeschnitten – eine zusammenhängende Kontur, z. B. eine Person oder ein Produkt. Die Schnittlinie legst du in der Druckdatei als Sonderfarbe „Thrucut“ an (siehe Druckdaten-Hinweise).", custom_shape_simple: "Wird entlang einer einfachen Form ausgeschnitten. Die Schnittlinie legst du in der Druckdatei als Sonderfarbe „Thrucut“ an (siehe Druckdaten-Hinweise).",  clean_cut: "Die Aufkleber werden rechteckig zugeschnitten.", custom_shape_die_cut: "Jeder Aufkleber wird entlang deiner Form komplett ausgeschnitten und einzeln geliefert.", custom_shape_kiss_cut: "Nur der Aufkleber wird entlang der Form angeschnitten, das Trägerpapier bleibt ganz – ideal zum einfachen Abziehen, mehrere auf einem Bogen." } },
    plano_delivery: { t: "Ungefalzt liefern", o: { no: "Nein, gefalzt", yes: "Ja, flach (plano)" }, d: { yes: "Die Drucksachen kommen flach und ungefalzt – z. B. wenn du selbst falzen möchtest.", no: "Fertig gefalzt geliefert." } },
    slitting: { t: "Rückenschlitz", d: { no_slit: "Trägerpapier ohne Schlitz.", slit_center: "Ein Schlitz in der Mitte des Trägerpapiers – Aufkleber lässt sich leichter abziehen." } },
    loop_stitches: { t: "Ringösen (zum Abheften)" },
    customer_packing_option: { t: "Verpackung" },
    perforation: { t: "Perforation (Abreißlinie)" },
    type_glue: { t: "Klebstoff", d: { permanent: "Hält dauerhaft.", detachable: "Lässt sich rückstandsfrei wieder ablösen." } },
    shape: { t: "Form" }
  };
  // Klebebuchstaben: „Anzahl der Konturlinien“ verständlich erklären (Wunsch Simon 04.11.2026) – jede geschnittene Form bzw. jedes Loch ist eine Kontur
  var CONTOUR_HELP = "So zählst du: Jede einzeln ausgeschnittene Form ist eine Kontur – jeder Buchstabe, jede Ziffer, jedes Logo-Teil. Löcher in Buchstaben (z. B. bei A, B, O, R, a, e) und i-Punkte/Umlautpunkte zählen extra. Beispiele: „OPEN“ = 6, „Bäckerei“ = 16. Dasselbe Motiv nur einmal in die Datei setzen – mehrere Stück wählst du bei der Menge. Unsicher? Lieber etwas mehr wählen oder uns im Chat fragen.";
  var PDESC = { "fut-cards": "Deine eigene Fußball-Spielerkarte im Sammelkarten-Look – mit Foto, Rating und Namen, 20 × 30 cm auf stabiler Forex-Platte.", "vinyl-cut-letters": "Einzeln aus Folie geschnittene Buchstaben, Zahlen und Logos in vielen Farben – mit Übertragungsfolie zum einfachen Aufkleben, bis zu 8 Jahre haltbar.",
    "doming-stickers": "Gel-Aufkleber mit 3D-Effekt – geliefert auf Bögen: mehrere pro Bogen, einzeln zum Abziehen (nicht einzeln geschnitten)." };
  function fixLabels(list) { (list || []).forEach(function (p) { if (PDESC[p.key]) p.desc = PDESC[p.key];
    (p.props || []).forEach(function (pr) { if (pr.slug === "number_of_contour_lines") { pr.title = "Anzahl Konturen (Schnittformen)"; pr.options.forEach(function (o) { o.name = /^\d+$/.test(o.slug) ? o.slug + (o.slug === "1" ? " Kontur" : " Konturen") : /^no|none|geen/i.test(o.slug) ? "Keine Kontur" : String(o.name || o.slug).replace(/_/g, " "); o.desc = CONTOUR_HELP; delete o.more; }); }
    });
    (p.props || []).forEach(function (pr) { plainLbl(pr); var L = LBL[pr.slug]; if (!L) return; if (L.t) pr.title = L.t; pr.options.forEach(function (o) { if (L.o && L.o[o.slug]) o.name = L.o[o.slug]; if (L.d && L.d[o.slug] && (!o.desc || L.force)) o.desc = L.d[o.slug]; }); if (L.force) pr.desc = ""; }); }); }

  // Laienverständliche Bezeichnungen (Simon 12.11.2026) – allgemein per Muster für alle Produkte, Fachbegriff bleibt in Klammern erkennbar
  var SPOT_SIDE = { vorderseite: "vorne", "rückseite": "hinten" };
  function plainLbl(pr) {
    var sl = pr.slug, t = String(pr.title || "").trim();
    if (sl === "printtype" || sl === "printtype_cover") { if (/^Farbigkeit$/i.test(t)) pr.title = "Druck";
      pr.options.forEach(function (o) { var m = String(o.name).match(/^(Einseitig|Beidseitig)(,)?\s+(.+)$/); if (m) o.name = (m[1] === "Einseitig" ? "Nur Vorderseite" : "Vorder- und Rückseite") + (m[2] ? ", " : " ") + m[3]; }); }
    if (/^spot_finish/.test(sl)) { var sm = t.match(/^Spot[- ]?Veredelung\s*(.*)$/i); if (sm) { var sd = sm[1].trim(); pr.title = "Glanz-/Folieneffekt an Stellen" + (sd ? " (" + (SPOT_SIDE[sd.toLowerCase()] || sd.toLowerCase()) + ")" : ""); }
      pr.options.forEach(function (o) { var n = String(o.name), fm = n.match(/^Digitale Relieffolie (.+?)( beidseitig)?$/);
        if (fm) o.name = fm[1] + "-Folie, fühlbar erhaben" + (fm[2] ? " – beidseitig" : "");
        else if (/^Partieller UV-Lack(?: 3D)? \(\d+\s*μm\)$/.test(n)) o.name = n.replace(/^Partieller UV-Lack(?: 3D)? \((\d+)\s*μm\)$/, "Glanzlack, fühlbar erhaben (UV-Lack $1 μm)");
        else if (/^Partieller UV-Lack/.test(n)) o.name = "Glanzlack, glatt (UV-Lack)"; }); }
    if (sl === "variable_creasing_line") { pr.title = "Knicklinien (zum Falten)";
      pr.options.forEach(function (o) { var n = String(o.name); if (/^Keine Rillung$/i.test(n)) o.name = "Keine"; else o.name = n.replace(/Falzlinie(n?)\b/, "Knicklinie$1"); }); }
  }
  function prodByKey(k) { return ((S.cat && S.cat.products) || []).filter(function (p) { return p.key === k; })[0] || null; }
  var kind = function () { return (S.prod && S.prod.kind) || "flat"; };
  var isLogo = function () { return kind() === "textile" || kind() === "promo"; };
  var isCustom = function () { return !!(S.prod && S.prod.custom && (kind() === "banner" || S.sel.size === "custom")); };
  // Ausschlussregeln wie auf dem Server: eine Regel greift nur, wenn ALLE Bedingungen zutreffen; Pflicht-Eigenschaften ohne Auswahl (auto) werden passend ergänzt
  function aliasMap() { var a = {}; (S.prod.props || []).forEach(function (pr) { (pr.sets || []).forEach(function (x) { a[x] = pr.slug; }); }); return a; }
  function hitRules(cur, al) { return (S.prod.excludes || []).some(function (r) { return r.length > 0 && r.every(function (x) { var v = cur[x.property] != null ? cur[x.property] : al[x.property] ? cur[al[x.property]] : null; return v != null && x.options.indexOf(String(v)) > -1; }); }); }
  function solve(vars, base) {
    var cur = Object.assign({}, base), steps = 0, al = aliasMap(); vars = vars.filter(function (v) { return base[v[0]] == null && v[1].length; });
    if (hitRules(cur, al)) return null;
    function goV(i) { if (i >= vars.length) return true; for (var k = 0; k < vars[i][1].length; k++) { if (++steps > 20000) return false; if (vars[i][1][k] === null) delete cur[vars[i][0]]; else cur[vars[i][0]] = vars[i][1][k]; if (!hitRules(cur, al) && goV(i + 1)) return true; } delete cur[vars[i][0]]; return false; }
    return goV(0) ? cur : null;
  }
  var OMITTABLE = /^(pallet_delivery|bundle|cross_bundle|packaging_extras|sheet_size|special_size)$/;   // wie Server: darf als letzter Ausweg fehlen
  // Mengen gibt es je Druckverfahren (z. B. 1 Stk. nur als unbedrucktes Muster): Ausschlüsse immer mit den Verfahren prüfen, die die aktuelle Menge drucken (wie der Server)
  var qtyIn = function (r, n) { return r.ranges.some(function (g) { return n >= g.min && n <= g.max && (n - g.min) % g.step === 0; }); };
  function pmsFor(n) { var Q = (S.prod && S.prod.qty) || []; if (kind() === "textile" || !Q.some(function (x) { return x.pm; }) || Q.some(function (x) { return !x.pm && qtyIn(x, n); })) return null; return Q.filter(function (x) { return x.pm && qtyIn(x, n); }).map(function (x) { return x.pm; }); }
  function autoVars() { var au = S.prod.auto || {}, pm = pmsFor(+S.copies); return Object.keys(au).map(function (k) { var l = k === "printingmethod" && pm ? au[k].filter(function (x) { return pm.indexOf(x) > -1; }) : au[k]; return [k, OMITTABLE.test(k) ? l.concat([null]) : l]; }); }
  function baseOf(sel) { var p = S.prod, b = Object.assign({}, p.implicit || {}), au = p.auto || {}; Object.keys(p.fixed || {}).forEach(function (k) { if (!au[k]) b[k] = p.fixed[k]; }); if (kind() === "banner") b.size = "custom"; return Object.assign(b, sel); }
  function excluded(sel) { return !solve(autoVars(), baseOf(sel)); }
  // Reihenfolge der Ersatz-Optionen: aktuelle zuerst, dann die ähnlichste (Papier: nächste Grammatur, gleiche Oberfläche) – nicht einfach die erste der Liste (Simon 10.12.2026: Glanzfolie schlug 80 g Naturpapier vor)
  function candOrder(pr, c) {
    var g = function (v) { var m = String(v).match(/^(\d+)\s*gr?_?/i); return m ? +m[1] : null; }, sf = function (v) { return String(v).replace(/^\d+\s*gr?_?/i, ""); }, gc = g(c), sc = sf(c);
    var o = pr.options.map(function (x) { return x.slug; }).filter(function (x) { return x !== c; });
    if (gc != null) { var sco = function (v) { var gv = g(v); return (gv == null ? 1e6 : Math.abs(gv - gc) + (gv < gc ? 5 : 0)) + (sf(v) === sc ? 0 : 60); }; o = o.map(function (v, i) { return [v, sco(v), i]; }).sort(function (a, b) { return a[1] - b[1] || a[2] - b[2]; }).map(function (x) { return x[0]; }); }
    return [c].concat(o);
  }
  function fixSel(changed) { // ausgeschlossene Kombination → die übrigen Optionen auf die nächste gültige Kombination setzen (aktuelle Werte zuerst probieren)
    var p = S.prod; if (!excluded(S.sel)) return;
    var keep = {}; if (changed) keep[changed] = S.sel[changed];
    var vars = p.props.filter(function (pr) { return pr.slug !== changed; }).map(function (pr) { return [pr.slug, candOrder(pr, S.sel[pr.slug])]; });
    var r = solve(vars.concat(autoVars()), baseOf(keep)); if (!r) return;
    p.props.forEach(function (pr) { if (r[pr.slug] != null) S.sel[pr.slug] = r[pr.slug]; });
  }
  // Wie fixSel, aber ohne S.sel zu ändern: welche anderen Optionen müssten sich ändern, damit `slug=val` geht? (null = gar nicht möglich)
  function resolveWith(slug, val) {
    var p = S.prod, t = Object.assign({}, S.sel); t[slug] = val; if (!excluded(t)) return {};
    var keep = {}; keep[slug] = val;
    var vars = p.props.filter(function (pr) { return pr.slug !== slug; }).map(function (pr) { return [pr.slug, candOrder(pr, S.sel[pr.slug])]; });
    var r = solve(vars.concat(autoVars()), baseOf(keep)); if (!r) return null;
    var ch = {}; p.props.forEach(function (pr) { if (pr.slug !== slug && r[pr.slug] != null && r[pr.slug] !== S.sel[pr.slug]) ch[pr.slug] = r[pr.slug]; }); return ch;
  }
  function optName(slug, val) { var pr = S.prod.props.filter(function (x) { return x.slug === slug; })[0], o = pr && pr.options.filter(function (x) { return x.slug === val; })[0]; return o ? o.name : val; }
  function propTitle(slug) { var pr = S.prod.props.filter(function (x) { return x.slug === slug; })[0]; return pr ? pr.title : slug; }
  function changesText(ch) { return Object.keys(ch).map(function (k) { return propTitle(k) + " → " + optName(k, ch[k]); }).join(" · "); }
  // Eigene Auswahlliste: Bestseller oben, Gruppen, Suche ab 10 Einträgen, ⓘ je Option, nicht passende Optionen mit „passt mit …“ statt ausgegraut
  // Auswahl je nach Anzahl der Optionen: ≤ 4 direkt als Schaltflächen, ≤ 12 kompakte Liste, mehr = großer Auswahl-Dialog (Kategorien links, Optionen rechts, Suche)
  // ── Aufpreise neben den Optionen („+ 4,20 €“): vom Server (/print/api/deltas), nur für gerade sichtbare Optionen, zwischengespeichert ──
  var DLT = {}, DLQ = {}, DLR = {}, DLW = {}, dlT = 0, dlRun = 0, dlJobs = [];
  function dlBase() { return S.prod && S.price && !S.priceBusy && S.step === 2 ? JSON.stringify([Object.assign(cfgOf(), { wish: undefined }), S.price.pm || "", S.ctype, S.customer.country || S.country, S.customer.zip || "", S.voucher || ""]) : ""; }
  // slug „@u“ = Produktionszeit (Standard/Schnell/Express): zusätzlich der Liefertermin
  function dShort(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(LOC, { weekday: "short", day: "numeric", month: "short" }) : ""; }
  function dlTxt(slug, val) {
    var b = dlBase(); if (!b) return S.priceBusy && S.step === 2 ? '<span class="ps-dl l" aria-label="Aufpreis wird berechnet"><i class="ps-spin"></i></span>' : "";
    var k = b + "|" + slug + "|" + val, d = DLT[k], u = slug === "@u", cur = u && val === S.urgency;
    if (d === undefined && !cur) return '<span class="ps-dl l" aria-label="Aufpreis wird berechnet"><i class="ps-spin"></i></span>';   // lädt (bzw. gleich) – Ladesymbol
    var dt = u ? (cur ? S.price && S.price.deliveryDate : d && d.date) : "", dh = dt ? '<span class="ps-dl d">' + esc(dShort(dt)) + "</span>" : "";
    if (cur || !d) return dh;
    var v = S.ctype === "company" ? d.net : d.gross, ph = Math.abs(v) < 0.05 ? (u ? "" : '<span class="ps-dl z">± 0 €</span>') : '<span class="ps-dl' + (v < 0 ? " m" : "") + '">' + (v > 0 ? "+ " : "− ") + eur(Math.abs(v)) + "</span>";
    /* warum es teurer wird: Versand per Spedition (Palette) bzw. andere Druckart */
    var why = !u && v > 0.05 ? (d.fr ? '<span class="ps-dl i" title="Bei dieser Ausführung wird per Spedition auf Palette geliefert statt mit dem Paketdienst">inkl. Spedition</span>' : d.pmx ? '<span class="ps-dl i" title="Diese Ausführung gibt es nur in einer anderen Druckart – daher der Preisunterschied">andere Druckart</span>' : "") : "";
    return dh + (dh && ph ? " " : "") + ph + (why ? " " + why : "");
  }
  function dlSpan(key, x) { if (x.off) return ""; var sl = key === "urgency" ? "@u" : key.indexOf("prop:") === 0 ? key.slice(5) : ""; if (!sl) return ""; return '<span class="ps-dlw" data-dl="' + esc(sl + "|" + x.val) + '">' + dlTxt(sl, x.val) + "</span>"; }
  function dlPaint() { [].forEach.call(root.querySelectorAll("[data-dl]"), function (el) { var v = el.getAttribute("data-dl"), i = v.indexOf("|"), h = dlTxt(v.slice(0, i), v.slice(i + 1)); if (el.innerHTML !== h) el.innerHTML = h; }); }
  function dlKick() { clearTimeout(dlT); dlT = setTimeout(dlLoad, 250); }
  if (root) root.addEventListener("toggle", function () { if (S.step === 2) dlKick(); }, true);   // aufgeklappte „Weitere Optionen“: deren Aufpreise laden
  function dlLoad() {
    /* Schnellauswahl zuerst (Komplett-Check 18.12.2026): solange deren Abfrage läuft, warten die Aufpreise neben den Optionen (höchstens 8 s) – sonst teilen sich alle die Print.com-Warteschlange */
    if (svBusyK && svBusyAt && Date.now() - svBusyAt < 8000) { clearTimeout(dlT); dlT = setTimeout(dlLoad, 700); return; }
    var b = dlBase(); if (!b) return; var want = {};
    [].forEach.call(root.querySelectorAll("[data-dl]"), function (el) { if (!el.parentNode.getClientRects().length) return;   // nur Sichtbares (nicht in eingeklappten Bereichen; der leere Platzhalter selbst ist unsichtbar)
      var v = el.getAttribute("data-dl"), i = v.indexOf("|"), slug = v.slice(0, i), val = v.slice(i + 1), k = b + "|" + slug + "|" + val;
      if (k in DLT || DLQ[k] || (DLW[k] && Date.now() < DLW[k]) || (slug === "@u" ? val === S.urgency : String(S.sel[slug]) === val)) return; (want[slug] = want[slug] || []).push(val); });
    if (kind() !== "textile" && S.prod.urgency.length > 1) S.prod.urgency.forEach(function (u) { var k = b + "|@u|" + u.slug; if (u.slug === S.urgency || k in DLT || DLQ[k] || (DLW[k] && Date.now() < DLW[k])) return; var l = want["@u"] = want["@u"] || []; if (l.indexOf(u.slug) < 0) l.push(u.slug); });   // Liefertermine immer (auch ausgeblendete Stufen)
    Object.keys(want).forEach(function (slug) { var alts = [];
      want[slug].slice(0, 12).forEach(function (val) { var k = b + "|" + slug + "|" + val;
        if (slug === "@u") { DLQ[k] = 1; alts.push({ k: val, sel: Object.assign({}, S.sel), urgency: val }); return; }
        var ch = resolveWith(slug, val); if (ch === null) { DLT[k] = false; return; }
        var sel = Object.assign({}, S.sel, ch); sel[slug] = val; DLQ[k] = 1; alts.push({ k: val, sel: sel }); });
      if (alts.length) dlJobs.push({ b: b, slug: slug, alts: alts, cfg: Object.assign(cfgOf(), { pm: S.price.pm || S.pm || "auto", country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "", voucher: S.voucher || "" }) }); });
    dlNext(); dlNext(); dlNext();
  }
  function dlNext() {
    if (dlRun >= 3 || !dlJobs.length) return; var j = dlJobs.shift(); if (j.b !== dlBase()) { j.alts.forEach(function (a) { delete DLQ[j.b + "|" + j.slug + "|" + a.k]; }); dlNext(); return; }   // Auswahl hat sich inzwischen geändert
    dlRun++;
    api("/print/api/deltas", Object.assign({}, j.cfg, { alts: j.alts })).then(function (r) {
      var later = false;
      j.alts.forEach(function (a) { var k = j.b + "|" + j.slug + "|" + a.k, x = r && r.ok && r.d ? r.d[a.k] : null; delete DLQ[k];
        if ((r && r.busy && !x) || (x && x.busy)) { DLR[k] = (DLR[k] || 0) + 1; if (DLR[k] < 5) { later = true; DLW[k] = Date.now() + 2500; return; } }   // Andrang beim Server: später nochmal (max. 5×)
        DLT[k] = x && !x.off && !x.busy && isFinite(x.net) ? x : false; });
      dlPaint(); if (j.slug === "@u") urRefresh(); if (later) setTimeout(dlKick, 2500 + Math.random() * 2000);
    }).catch(function () { j.alts.forEach(function (a) { var k = j.b + "|" + j.slug + "|" + a.k; delete DLQ[k]; DLT[k] = false; }); dlPaint(); }).then(function () { dlRun--; dlNext(); if (!dlJobs.length && !dlRun) dlKick(); });   // danach: noch sichtbare, nicht geladene Optionen nachholen
  }
  // Aufgeklappte Zeile: gleich große Kacheln (Name, kurzer Hinweis, Aufpreis, Info in der Ecke), Gruppen + Suche bei langen Listen,
  // beim Format zusätzlich immer die freie Eingabe (Breite × Höhe mit Grenzen)
  function optCard(key, x, cur, grp) {
    // in einer Gruppe („Bilderdruckpapier glänzend“) nur den Unterschied zeigen, z. B. „130 g/m²“ (Simon 12.11.2026: kürzere, lesbare Kacheln)
    var nm = String(x.name), gn = String(grp || "").trim(); if (gn && gn.length > 3) { var lo = nm.toLowerCase(), gi0 = lo.indexOf(gn.toLowerCase()); if (gi0 > -1) { var rest = (nm.slice(0, gi0) + nm.slice(gi0 + gn.length)).replace(/\s{2,}/g, " ").replace(/^[\s·–-]+|[\s·–-]+$/g, ""); if (rest.length >= 2) nm = rest; } }
    var sel = String(x.val) === String(cur), hint = x.off ? "nicht lieferbar mit dieser Auswahl" : x.warn ? "ändert " + x.warn.split(" · ").map(function (c) { return c.split(" → ")[0]; }).join(", ") : x.sub || "";
    return '<div class="ps-oc' + (sel ? " on" : "") + (x.off ? " off" : "") + (x.warn ? " warn" : "") + '" data-q="' + esc(String(x.name + " " + (x.group || "") + " " + (x.sub || "")).toLowerCase()) + '"><button type="button" class="ps-ocb" data-ddpick="' + esc(key) + "|" + esc(x.val) + '"' + (x.off ? " disabled" : "") + (x.warn ? ' title="' + esc("passt mit: " + x.warn) + '"' : "") + ">" +
      (imgOk(x.img) ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : "") + "<b>" + esc(nm) + "</b>" + (hint ? "<small>" + esc(hint) + "</small>" : "") + '<span class="ps-oc-f">' + (x.best ? '<em>Beliebt</em>' : "") + (sel ? '<span class="ps-oc-ok">✓ gewählt</span>' : dlSpan(key, x)) + "</span></button>" +
      (x.desc || x.img ? '<button type="button" class="ps-oc-i" data-ddinfo="' + esc(key) + "|" + esc(x.val) + '" aria-label="Infos zu ' + esc(x.name) + '" aria-haspopup="dialog">i</button>' : "") + "</div>";
  }
  // Schnellfilter für lange Materiallisten (Simon 12.11.2026: statt durch 76 Papiere zu scrollen) – per Stichwort, für alle Produkte
  var MAT_F = [{ k: "gl", n: "Glänzend", rx: /glänz|glanz|gloss/ }, { k: "ma", n: "Matt", rx: /\bmatt/ }, { k: "na", n: "Naturpapier", rx: /offset|ungestrichen|natur|bankpost|cotton|vergé|tintoretto|constellation|kraftpapier|beschreibbar/ },
    { k: "re", n: "Recycling & Öko", rx: /recy|balancepure|paperwise|vivus|rebello|gras|wildblumen|saat|samen/ }, { k: "fx", n: "Edel & besonders", rx: /metallic|sirio|gmund|cotton|vergé|leinen|tintoretto|conqueror|constellation|perlmutt|color nero/ }, { k: "wf", n: "Wasserfest", rx: /reißfest|wasserfest|yupo|teslin|synaps/ }];
  function matQ(x) { return String(x.name + " " + (x.group || "") + " " + (x.fold || "")).toLowerCase(); }
  function matFilters(key, list) {
    if (!/^prop:(cover_)?material$/.test(key) || list.length <= 12) return null;
    var fs = MAT_F.map(function (F) { var c = list.filter(function (x) { return F.rx.test(matQ(x)); }).length; return { k: F.k, n: F.n, rx: F.rx, c: c }; }).filter(function (F) { return F.c && F.c < list.length; });
    return fs.length >= 2 ? fs : null;
  }
  function optPanel(key, title, items, cur) {
    var cust = key === "prop:size" && S.prod && S.prod.custom && S.prod.props.some(function (pr) { return pr.slug === "size" && pr.options.some(function (o) { return o.slug === "custom"; }); });
    var list = cust ? items.filter(function (x) { return x.val !== "custom"; }) : items, groups = [], gi = {};
    var mf = matFilters(key, list), mfa = mf && (S.opf || {})[key], mfo = mfa && mf.filter(function (F) { return F.k === mfa; })[0];
    var mfHtml = mf ? '<div class="ps-opf" role="group" aria-label="' + esc(title) + ' filtern"><button type="button" class="ps-opfc' + (mfo ? "" : " on") + '" data-opf="' + esc(key) + '|" aria-pressed="' + !mfo + '">Alle <small>' + list.length + "</small></button>" + mf.map(function (F) { var on = mfo && mfo.k === F.k; return '<button type="button" class="ps-opfc' + (on ? " on" : "") + '" data-opf="' + esc(key) + "|" + F.k + '" aria-pressed="' + !!on + '">' + esc(F.n) + " <small>" + F.c + "</small></button>"; }).join("") + "</div>" : "";
    if (mfo) list = list.filter(function (x) { return mfo.rx.test(matQ(x)) || String(x.val) === String(cur); });
    list.forEach(function (x) { var g = x.fold || x.group || ""; if (!(g in gi)) { gi[g] = groups.length; groups.push({ n: g, l: [] }); } groups[gi[g]].l.push(x); });
    var named = groups.length > 1 && groups.some(function (g) { return g.n; });
    // innerhalb einer Gruppe aufsteigend nach der führenden Zahl (z. B. 115, 130, 170 g/m²) – leichter zu überblicken (Simon 12.11.2026), „Beliebt“ bleibt als Markierung
    if (key === "prop:material" || key === "prop:cover_material") groups.forEach(function (g) { if (g.l.length > 1 && g.l.every(function (x) { return /^\s*\d/.test(String(x.name)); })) g.l.sort(function (a, b) { return parseFloat(String(a.name).replace(",", ".")) - parseFloat(String(b.name).replace(",", ".")); }); });
    // Viele Zahlenwerte (z. B. Kartenset: 160 „Karten pro Set“, Seitenzahlen): kompakte Zahlenauswahl statt Kacheln (Simon 10.11.2026)
    // nur echte Zahlenlisten (Simon 12.11.2026: Flyer-Material „130 g/m² Bilderdruckpapier glänzend“ wurde zur Grammatur-Zahl → Papiersorte nicht mehr wählbar):
    // kurze Namen (Zahl + kurze Einheit) und jede Zahl nur einmal
    var numSeen = {}, numOk = list.length > 24 && list.every(function (x) { var m = String(x.name).match(/^\s*(\d+)(?:[.,]\d+)?\s*([A-Za-zÄÖÜäöüß.\/²³ ]{0,14})$/); if (!m || numSeen[m[1]]) return false; numSeen[m[1]] = 1; return true; });
    var nums = numOk ? list.map(function (x) { return { v: x.val, n: parseInt(String(x.name), 10), name: x.name, off: x.off }; }).filter(function (x) { return !x.off; }).sort(function (a, b) { return a.n - b.n; }) : null;
    if (nums && nums.length) { var ci = -1; nums.forEach(function (x, i) { if (String(x.v) === String(cur)) ci = i; });
      var prev = nums[Math.max(0, ci - 1)], next = nums[Math.min(nums.length - 1, ci + 1)], QS = [2, 4, 5, 6, 8, 10, 12, 15, 16, 20, 24, 25, 30, 32, 40, 48, 50, 60, 64, 75, 100, 150, 200];
      var quick = nums.filter(function (x) { return QS.indexOf(x.n) > -1; }).slice(0, 16);
      return '<div class="ps-op ps-opnum"><div class="ps-num"><button type="button" class="ps-numb" data-ddpick="' + esc(key) + "|" + esc(prev.v) + '"' + (ci <= 0 ? " disabled" : "") + ' aria-label="weniger">−</button><input type="number" inputmode="numeric" min="' + nums[0].n + '" max="' + nums[nums.length - 1].n + '" value="' + (ci > -1 ? nums[ci].n : "") + '" data-numpick="' + esc(key) + '" aria-label="' + esc(title) + '"><button type="button" class="ps-numb" data-ddpick="' + esc(key) + "|" + esc(next.v) + '"' + (ci >= nums.length - 1 ? " disabled" : "") + ' aria-label="mehr">+</button><span class="ps-numr">' + nums[0].n + "–" + nums[nums.length - 1].n + " möglich</span></div>" +
        (quick.length ? '<div class="ps-numq">' + quick.map(function (x) { return '<button type="button" class="ps-numc' + (String(x.v) === String(cur) ? " on" : "") + '" data-ddpick="' + esc(key) + "|" + esc(x.v) + '">' + x.n + "</button>"; }).join("") + "</div>" : "") + "</div>"; }
    return '<div class="ps-op">' + mfHtml + (list.length > 12 || mf ? '<input type="search" class="ps-ddq ps-opq" placeholder="' + esc(title) + ' suchen …" aria-label="' + esc(title) + ' durchsuchen" autocomplete="off">' : "") +
      groups.map(function (g) { return (named && g.n ? '<div class="ps-opg">' + esc(g.n) + "</div>" : "") + '<div class="ps-opgrid">' + g.l.map(function (x) { return optCard(key, x, cur, named ? g.n : ""); }).join("") + "</div>"; }).join("") +
      (cust ? '<div class="ps-opc"><div class="ps-opg">Eigenes Format' + (isCustom() ? ' <span class="ps-oc-ok">✓ gewählt</span>' : "") + "</div>" + customHtml(true) + "</div>" : "") + "</div>";
  }
  function ddRow(key, x, cur, zi) {
    var sel = String(x.val) === String(cur);
    return '<div class="ps-ddo' + (zi % 2 ? " z" : "") + (sel ? " sel" : "") + (x.warn ? " warn" : "") + (x.off ? " off" : "") + '" role="option" aria-selected="' + sel + '" data-q="' + esc(String(x.name + " " + (x.group || "")).toLowerCase()) + '">' +
      '<button type="button" class="ps-ddp' + (imgOk(x.img) ? " hasim" : "") + '" data-ddpick="' + esc(key) + "|" + esc(x.val) + '"' + (x.off ? " disabled" : "") + '>' + (imgOk(x.img) ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : "") + '<span class="n">' + esc(x.name) + (x.best ? ' <em>Beliebt</em>' : "") + "</span>" +
      (x.warn ? '<span class="h">passt mit: ' + esc(x.warn) + "</span>" : x.off ? '<span class="h">mit dieser Auswahl nicht lieferbar</span>' : x.sub ? '<span class="h">' + esc(x.sub) + "</span>" : "") + "</button>" +
      (sel ? '<span class="ps-ddck" aria-hidden="true">✓</span>' : dlSpan(key, x)) +
      (x.desc || x.img ? '<button type="button" class="ps-i" data-ddinfo="' + esc(key) + "|" + esc(x.val) + '" aria-label="Infos zu ' + esc(x.name) + '" aria-haspopup="dialog">i</button>' : "") + "</div>";
  }
  function ddHtml(key, title, items, cur) {
    DDI[key] = items;
    var c = items.filter(function (x) { return String(x.val) === String(cur); })[0] || {}, open = S.dd === key, col = S.step === 2 && !S.view;   // Ausführung: jede Zeile startet eingeklappt (aktuelle Wahl + „Ändern“)
    var btn = '<button type="button" class="ps-dd" data-dd="' + esc(key) + '" aria-haspopup="listbox" aria-expanded="' + open + '" aria-label="' + esc(title) + ": " + esc(c.name || "") + '"><span class="v">' + esc(c.name || "Bitte wählen") + (c.best ? ' <em class="ps-ddbs">★</em>' : "") + (col && (c.sub || c.plain) ? " <small>" + esc([c.sub, c.plain].filter(Boolean).join(" · ")) + "</small>" : "") + '</span><i aria-hidden="true">▾</i><span class="ps-chg" aria-hidden="true">' + (open ? "Fertig" : "Ändern") + "</span></button>";
    if (col && !open) return btn;
    if (col) return btn + optPanel(key, title, items, cur);
    if (items.length <= 4 && key !== "copies") return (col ? btn : "") + '<div class="ps-segs n' + items.length + '" role="radiogroup" aria-label="' + esc(title) + '">' + items.map(function (x) { var sel = String(x.val) === String(cur);
      return '<div class="ps-sgo' + (sel ? " on" : "") + (x.off ? " off" : "") + (imgOk(x.img) ? " hasim" : "") + '"><button type="button" role="radio" aria-checked="' + sel + '" data-ddpick="' + esc(key) + "|" + esc(x.val) + '"' + (x.off ? " disabled" : "") + '>' + (imgOk(x.img) ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : "") + '<b>' + esc(x.name) + (x.best ? ' <em title="Beliebt bei unseren Kunden">Beliebt</em>' : "") + "</b>" + (x.warn ? '<small title="' + esc("passt mit: " + x.warn) + '">ändert ' + esc(x.warn.split(" · ").map(function (c) { return c.split(" → ")[0]; }).join(", ")) + "</small>" : x.sub ? "<small>" + esc(x.sub) + "</small>" : "") + (sel && key !== "urgency" ? "" : dlSpan(key, x)) + "</button>" +
        (x.desc || x.img ? '<button type="button" class="ps-i sm" data-ddinfo="' + esc(key) + "|" + esc(x.val) + '" aria-label="Infos zu ' + esc(x.name) + '" aria-haspopup="dialog">i</button>' : "") + "</div>"; }).join("") + "</div>";
    if (!open) return btn;
    var best = items.filter(function (x) { return x.best; }), rest = items.filter(function (x) { return !x.best; });
    if (items.length <= 12 && items.some(function (x) { return x.fold; })) {
      var zf = 0, G = S.ddGrp[key] || {}, main = items.filter(function (x) { return !x.fold; }), folds = [];
      items.forEach(function (x) { if (x.fold && folds.indexOf(x.fold) < 0) folds.push(x.fold); });
      return btn + '<div class="ps-ddl" role="listbox" aria-label="' + esc(title) + '"><div class="ps-dds">' + main.map(function (x) { return ddRow(key, x, cur, zf++); }).join("") +
        folds.map(function (fn) { var l = items.filter(function (x) { return x.fold === fn; }), has = l.some(function (x) { return String(x.val) === String(cur); }), on = G._set ? !!G[fn] : has;
          return '<div class="ps-ddg ps-ddgf"><button type="button" class="ps-ddgt" data-ddgrp="' + esc(key) + "|" + esc(fn) + '" aria-expanded="' + on + '"><span>' + esc(fn) + "</span><small>" + l.length + "</small>" + (has && !on ? '<b class="ps-ddgc" aria-label="enthält deine Auswahl">●</b>' : "") + '<i aria-hidden="true">' + (on ? "▾" : "▸") + "</i></button></div>" +
            (on ? l.map(function (x) { return ddRow(key, x, cur, zf++); }).join("") : ""); }).join("") + "</div></div>"; }
    if (items.length <= 12) { var zi = 0; return btn + '<div class="ps-ddl" role="listbox" aria-label="' + esc(title) + '"><div class="ps-dds">' + best.concat(rest).map(function (x) { return ddRow(key, x, cur, zi++); }).join("") + "</div></div>"; }
    // großer Auswahl-Dialog
    var cats = []; if (best.length) cats.push({ n: "Beliebt", l: best });
    rest.forEach(function (x) { var g = x.group || "Weitere"; var G = cats.filter(function (y) { return y.n === g; })[0]; if (!G) { G = { n: g, l: [] }; cats.push(G); } G.l.push(x); });
    if (cats.length > 1) cats.push({ n: "Alle Optionen", l: items, all: true });
    var curCat = S.ddCat[key]; if (!cats.some(function (C) { return C.n === curCat; })) { var hc = cats.filter(function (C) { return !C.all && C.l.some(function (x) { return String(x.val) === String(cur); }); })[0]; curCat = (hc || cats[0]).n; }
    return btn + '<div class="ps-ddl big" role="dialog" aria-label="' + esc(title) + ' wählen"><div class="ps-big-h"><b>' + esc(title) + ' wählen</b><input type="search" class="ps-ddq" placeholder="' + esc(title) + ' suchen …" aria-label="' + esc(title) + ' durchsuchen" autocomplete="off"><button type="button" class="ps-big-x" data-dd="' + esc(key) + '" aria-label="Schließen">×</button></div>' +
      '<div class="ps-big-b"><nav class="ps-big-n" aria-label="Kategorien">' + cats.map(function (C) { var has = !C.all && C.l.some(function (x) { return String(x.val) === String(cur); });
        return '<button type="button" data-ddcat="' + esc(key) + "|" + esc(C.n) + '" aria-current="' + (C.n === curCat) + '"><span>' + esc(C.n) + "</span><small>" + C.l.length + "</small>" + (has ? '<i aria-label="enthält deine Auswahl">●</i>' : "") + "</button>"; }).join("") + "</nav>" +
      '<div class="ps-dds">' + cats.filter(function (C) { return !C.all; }).map(function (C) { var zi2 = 0; return '<div class="ps-ddgb" data-cat="' + esc(C.n) + '"' + (C.n === curCat || curCat === "Alle Optionen" ? "" : " hidden") + '><div class="ps-ddg">' + esc(C.n) + "</div>" + C.l.map(function (x) { return ddRow(key, x, cur, zi2++); }).join("") + "</div>"; }).join("") + "</div></div></div>";
  }

  // Info-Popup zu einer Option (Papier, Veredelung …): Bild, Beschreibung, „Diese Option wählen“
  var DDI = {};
  function infoItem(key, val) {
    var it = (DDI[key] || []).filter(function (x) { return String(x.val) === String(val); })[0];
    if (!it && key.indexOf("prop:") === 0 && S.prod) { var pr0 = S.prod.props.filter(function (x) { return x.slug === key.slice(5); })[0]; if (pr0) it = propItems(pr0).filter(function (x) { return String(x.val) === String(val); })[0]; }
    return it || null;
  }
  // Infos beim Drüberfahren (Maus): kleine Karte neben dem „i“ – Klick öffnet weiterhin das große Fenster (am Handy/Tablet der einzige Weg)
  var TIP = null, tipT = 0, HOVER = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  function tipHide() { clearTimeout(tipT); if (TIP) { TIP.remove(); TIP = null; } }
  function tipShow(btn) {
    var iv = btn.getAttribute("data-ddinfo") || "", ii = iv.indexOf("|"), key = iv.slice(0, ii), val = iv.slice(ii + 1), it = infoItem(key, val); if (!it) return;
    var pr = key.indexOf("prop:") === 0 && S.prod ? S.prod.props.filter(function (x) { return x.slug === key.slice(5); })[0] : null;
    var d = txt(it.desc) || (pr ? glossOf(pr, { name: it.name, slug: val }) : ""), short = d.length > 420 ? d.slice(0, 400).replace(/\s+\S*$/, "") + " …" : d;
    tipHide(); TIP = document.createElement("div"); TIP.className = "ps-tip"; TIP.setAttribute("role", "tooltip");
    TIP.innerHTML = (imgOk(it.img) ? '<img src="' + esc(String(it.img).replace(/w=\d+/, "w=600")) + '" alt="">' : "") + '<div class="ps-tip-b"><span class="ps-pop-k">' + esc(pr ? pr.title : "Info") + "</span><b>" + esc(it.name) + "</b>" +
      (short ? "<p>" + esc(short) + "</p>" : "") + (it.warn ? '<p class="ps-pop-w">Passt mit: ' + esc(it.warn) + "</p>" : it.off ? '<p class="ps-pop-w">Mit der aktuellen Auswahl nicht lieferbar.</p>' : "") + "</div>";
    document.body.appendChild(TIP);
    var r = btn.getBoundingClientRect(), w = TIP.offsetWidth, h = TIP.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var x = r.left - w - 12 >= 8 ? r.left - w - 12 : Math.min(vw - w - 8, r.right + 12), y = Math.max(8, Math.min(vh - h - 8, r.top + r.height / 2 - 40));
    TIP.style.left = Math.round(x) + "px"; TIP.style.top = Math.round(y) + "px";
  }
  if (HOVER) {
    document.addEventListener("mouseover", function (e) { var b = e.target.closest && e.target.closest(".ps-i[data-ddinfo]"); if (!b) return; if (TIP && TIP.__b === b) return; clearTimeout(tipT); tipT = setTimeout(function () { tipShow(b); if (TIP) TIP.__b = b; }, 120); });
    document.addEventListener("mouseout", function (e) { var b = e.target.closest && e.target.closest(".ps-i[data-ddinfo]"); if (!b || (e.relatedTarget && b.contains(e.relatedTarget))) return; clearTimeout(tipT); tipT = setTimeout(tipHide, 80); });
    document.addEventListener("focusin", function (e) { var b = e.target.closest && e.target.closest(".ps-i[data-ddinfo]"); if (b && b.matches(":focus-visible")) { tipShow(b); if (TIP) TIP.__b = b; } });
    document.addEventListener("focusout", function (e) { if (e.target.closest && e.target.closest(".ps-i[data-ddinfo]")) tipHide(); });
    window.addEventListener("scroll", tipHide, true); document.addEventListener("keydown", function (e) { if (e.key === "Escape") tipHide(); });
  }
  // Print.com-Infotext (Markdown-ähnlich) → Absätze, Aufzählungen, fett; Links/HTML sind serverseitig schon entfernt
  function mdLite(t) {
    var inl = function (x) { return esc(x.replace(/^#+\s*/, "")).replace(/\*\*(.+?)\*\*|__(.+?)__/g, function (m0, a, b) { return "<b>" + (a || b) + "</b>"; }).replace(/\*\*|__/g, ""); }, out = "", ul = [];
    var flush = function () { if (ul.length) out += "<ul>" + ul.map(function (x) { return "<li>" + inl(x) + "</li>"; }).join("") + "</ul>"; ul = []; };
    String(t || "").replace(/<[^>]*>/g, "").split(/\n+/).forEach(function (l) { l = l.trim(); if (!l) return; if (/^[-*•]\s+/.test(l)) ul.push(l.replace(/^[-*•]\s+/, "")); else { flush(); out += "<p>" + inl(l) + "</p>"; } });
    flush(); return out;
  }
  function infoPop(key, val) {
    tipHide();
    var it = infoItem(key, val);
    if (!it) return;
    var pr = key.indexOf("prop:") === 0 && S.prod ? S.prod.props.filter(function (x) { return x.slug === key.slice(5); })[0] : null, isCur = pr ? S.sel[pr.slug] === val : false;
    var m = document.createElement("div"); m.className = "ps-pop"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", it.name);
    m.innerHTML = '<div class="ps-pop-c"><div class="ps-pop-g">' + (it.img ? '<img src="' + esc(String(it.img).replace(/w=\d+/, "w=900")) + '" alt="">' : "") + '</div><div class="ps-pop-b"><span class="ps-pop-k">' + esc(pr ? pr.title : "Info") + "</span><h3>" + esc(it.name) + (it.best ? ' <span class="ps-bb">★ Bestseller</span>' : "") + "</h3>" +
      "<div class=\"ps-pop-t\"><p>" + esc(txt(it.desc) || "Zu dieser Option gibt es keine weiteren Infos.") + "</p></div>" + (it.warn ? '<p class="ps-pop-w">Passt mit: ' + esc(it.warn) + "</p>" : it.off ? '<p class="ps-pop-w">Mit der aktuellen Auswahl nicht lieferbar.</p>' : "") +
      '<div class="ps-pop-a">' + (pr && !isCur && !it.off ? '<button type="button" class="ps-btn primary" data-popsel="1">Diese Option wählen</button>' : isCur ? '<span class="ps-pop-ok">✓ Aktuell gewählt</span>' : "") + '<button type="button" class="ps-btn" data-popx="1">Schließen</button></div></div><button type="button" class="ps-pop-x" data-popx="1" aria-label="Schließen">×</button></div>';
    document.body.appendChild(m); var f = m.querySelector("[data-popsel]") || m.querySelector("[data-popx]"); if (f) f.focus();
    // ganzer Text, Fotos und Eigenschaften von Print.com nachladen (Kachel/Tooltip haben nur die Kurzfassung)
    if (pr && S.prod && (it.more || it.img)) api("/print/api/optinfo?product=" + encodeURIComponent(S.prod.key) + "&prop=" + encodeURIComponent(pr.slug) + "&val=" + encodeURIComponent(val)).then(function (j) {
      if (!j || !j.ok || !m.isConnected) return;
      var g = m.querySelector(".ps-pop-g"), t = m.querySelector(".ps-pop-t"), im = (j.imgs || []).filter(imgOk);
      if (g && im.length) { g.innerHTML = '<img src="' + esc(im[0]) + '" alt="' + esc(it.name) + '">' + (im.length > 1 ? '<div class="ps-pop-th">' + im.map(function (u, i) { return '<button type="button" class="' + (i ? "" : "on") + '" data-popimg="' + esc(u) + '" aria-label="Foto ' + (i + 1) + '"><img src="' + esc(u.replace(/w=\d+/, "w=160")) + '" alt=""></button>'; }).join("") + "</div>" : ""); }
      if (t && (j.text || (j.chars || []).length)) t.innerHTML = ((j.chars || []).length ? '<div class="ps-pop-ch">' + j.chars.map(function (c) { return "<span>" + esc(c) + "</span>"; }).join("") + "</div>" : "") + (j.text ? mdLite(j.text) : t.innerHTML);
    }).catch(function () {});
    var close = function () { m.remove(); document.removeEventListener("keydown", esc0); };
    var esc0 = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", esc0);
    m.addEventListener("click", function (e) { if (e.target === m || e.target.closest("[data-popx]")) { close(); return; }
      var pi = e.target.closest("[data-popimg]"); if (pi) { var big = m.querySelector(".ps-pop-g > img"); if (big) big.src = pi.getAttribute("data-popimg"); [].forEach.call(m.querySelectorAll("[data-popimg]"), function (b) { b.classList.toggle("on", b === pi); }); return; }
      if (e.target.closest("[data-popsel]")) { close(); var b = document.createElement("button"); b.setAttribute("data-ddpick", key + "|" + val); b.style.display = "none"; root.appendChild(b); b.click(); b.remove(); } });
  }
  // „Deine Auswahl im Detail“: immer sichtbare Infos zu allen gewählten Optionen
  function selInfoHtml(p) {
    var rows = p.props.map(function (pr) { var o = pr.options.filter(function (x) { return x.slug === S.sel[pr.slug]; })[0]; if (!o || NONE_RX.test(String(o.name).trim())) return ""; var d = txt(o.desc) || glossOf(pr, o), im = imgOk(o.img) ? o.img : "";
      return '<div class="ps-si">' + (im ? '<img src="' + esc(im) + '" alt="" loading="lazy">' : '<span class="ps-si-ic" aria-hidden="true">✓</span>') + '<div><span class="ps-si-k">' + esc(pr.title) + "</span><b>" + esc(/color/.test(pr.slug) ? colName(o.name) : o.name) + "</b>" + (d ? "<p>" + esc(d.length > 220 ? d.slice(0, 217) + " …" : d) + "</p>" : "") +
        (d.length > 220 || im ? '<button type="button" class="ps-link" data-ddinfo="prop:' + esc(pr.slug) + "|" + esc(o.slug) + '">Mehr Infos</button>' : "") + "</div></div>"; }).filter(Boolean);
    var rq = reqHtml(false);   // Druckdaten-Anforderungen auch schon bei der Ausführung, als eigenes Aufklappfeld (Simon 16.11.2026)
    return (rows.length ? '<details class="ps-selinfo"><summary>Deine Auswahl im Detail</summary><div class="ps-si-grid">' + rows.join("") + "</div>" + wfHtml("soft") + "</details>" : "") + rq;   // eigenes Aufklappfeld darunter, nicht darin (Simon 16.11.2026)
  }
  // Eigene Infotexte, wenn Print.com keine Beschreibung liefert (Papiere, Grammaturen, Veredelungen, Großformat-Materialien)
  var GLOSS = [
    [/bilderdruck.*gl(ä|a)nz|gloss/i, "Gestrichenes Bilderdruckpapier mit glänzender Oberfläche: Farben wirken brillant und kontrastreich, Fotos besonders lebendig. Der Klassiker für Flyer, Plakate und Prospekte."],
    [/bilderdruck.*matt|silk/i, "Gestrichenes Bilderdruckpapier, seidenmatt: edle, blendfreie Oberfläche, angenehme Haptik und gut beschreibbar. Ideal für Texte, Speisekarten und hochwertige Drucksachen."],
    [/recycl|öko|oeko|eco|graspapier|gras/i, "Umweltfreundliches Papier aus Recycling- bzw. alternativen Fasern: natürliche Optik und Haptik, Farben wirken etwas matter. Für nachhaltige Marken die richtige Wahl."],
    [/natur.?offset|offsetpapier|hvo|ungestrichen|unbeschichtet/i, "Ungestrichenes Naturpapier (Offsetpapier): saugfähig, griffig und sehr gut beschreibbar – wie gutes Briefpapier. Farben wirken etwas weicher."],
    [/invercote|sulfatkarton|multicard|kingboard|sbs|sbd/i, "Hochwertiger, sehr steifer Sulfatkarton mit glatter, heller Oberfläche – formstabil und edel, beliebt für Karten, Verpackungen und Premium-Visitenkarten."],
    [/kraft/i, "Naturbraunes Kraftpapier: rustikal, robust und ehrlich – perfekt für handgemachte, nachhaltige oder regionale Marken."],
    [/linnen|leinen/i, "Papier mit feiner Leinenstruktur: fühlbar edel, klassisch-elegant – ideal für Visitenkarten und Einladungen."],
    [/metallic|perl|pearl/i, "Papier mit schimmernder Metallic- bzw. Perlmutt-Oberfläche: wirkt luxuriös und fällt sofort auf."],
    [/yupo|synthet|reißfest|reissfest|wasserfest|pvc.?frei/i, "Synthetisches, reiß- und wasserfestes Material: hält Regen, Fett und Knicke aus – für Outdoor, Gastronomie und Speisekarten."],
    [/bio top|biotop/i, "Bio Top 3®: ungestrichenes, naturweißes Premium-Papier aus nachhaltiger Forstwirtschaft, sehr angenehme Haptik."],
    [/munken|felt|tintoretto|gesso|sirio|curious|premium/i, "Premium-Feinstpapier mit besonderer Struktur bzw. Farbe – für Drucksachen, die man gern in der Hand hält."],
    [/blueback/i, "Plakatpapier mit blauer Rückseite: blickdicht, damit beim Kleben auf alte Plakate nichts durchscheint – der Standard für Außenplakate."],
    [/frontlit|pvc/i, "Robuste PVC-Plane (Frontlit) für Banner im Außenbereich: wetterfest, UV-beständig und reißfest."],
    [/mesh/i, "Gitterplane (Mesh): winddurchlässig dank feiner Löcher – ideal für Gerüste, Bauzäune und windige Standorte."],
    [/cellophan|lamination|kaschier/i, "Cellophanierung: hauchdünne Folie auf der Oberfläche – schützt vor Kratzern, Feuchtigkeit und Knicken und wertet die Optik auf (glänzend = brillant, matt = edel)."],
    [/soft.?touch/i, "Soft-Touch-Folie: samtig-weiche, fast pfirsichhautartige Oberfläche – fühlt sich besonders hochwertig an."],
    [/kratz|scratch/i, "Kratzfeste Folie: besonders widerstandsfähige Oberfläche für Drucksachen, die oft in die Hand genommen werden."],
    [/uv.?lack|spot/i, "UV-Lack: glänzender Lack (vollflächig oder partiell) für einen edlen Effekt und zusätzlichen Schutz."],
    [/^(geen|keine?|ohne|none)\b/i, "Ohne Veredelung – die günstigste Variante; der Druck liegt direkt auf dem Papier."]
  ];
  function glossOf(pr, o) {
    var n = String(o.name || "") + " " + o.slug, d = "", g = n.match(/(\d{2,4})\s*g/);
    for (var i = 0; i < GLOSS.length; i++) if (GLOSS[i][0].test(n)) { d = GLOSS[i][1]; break; }
    if (g && pr.slug === "material") { var w = +g[1]; d = (d ? d + " " : "") + (w <= 100 ? "Mit " + w + " g/m² leicht und dünn – gut für große Mengen, Beilagen und Handzettel." : w <= 150 ? "Mit " + w + " g/m² die klassische Flyer-Stärke: stabil genug, angenehm in der Hand." : w <= 200 ? "Mit " + w + " g/m² spürbar fester – wirkt hochwertiger, ideal für Plakate und edlere Flyer." : w <= 300 ? "Mit " + w + " g/m² ein leichter Karton – für Postkarten, Umschläge und Karten." : "Mit " + w + " g/m² ein fester Karton – typisch für Visitenkarten und hochwertige Karten."); }
    return d;
  }
  // „Einfach erklärt“ (Wunsch Simon: für Leute, die sich nicht auskennen): kurze Alltagsvergleiche unter der aktuellen Wahl – Format, Papierstärke/-oberfläche, Veredelung
  var A_FMT = [[841, 1189, "riesiges Plakat"], [594, 841, "großes Plakat"], [420, 594, "Poster-Größe"], [297, 420, "doppelt so groß wie A4"], [210, 297, "so groß wie ein normales Blatt Papier"], [148, 210, "halbe A4-Seite – der Flyer-Klassiker"], [105, 148, "Postkartengröße"], [74, 105, "kleiner als eine Postkarte"], [99, 210, "passt ins normale Briefkuvert"], [55, 85, "Scheckkartengröße"]];
  function plainOf(pr, o) {
    var n = String(o.name || "") + " " + o.slug;
    if (pr.slug === "size" && o.w && o.h) { var a = Math.min(o.w, o.h), b = Math.max(o.w, o.h);
      /* „der Flyer-Klassiker“ nur bei Flyern (Komplett-Check 18.12.2026: Hängeetiketten A5) */
      var fly = !!S.prod && /flyer|folder/i.test(String(S.prod.key || "") + " " + String(S.prod.title || ""));
      for (var i = 0; i < A_FMT.length; i++) if (Math.abs(a - A_FMT[i][0]) <= 2 && Math.abs(b - A_FMT[i][1]) <= 2) return fly ? A_FMT[i][2] : A_FMT[i][2].replace(/ – der Flyer-Klassiker$/, "");
      return Math.abs(a - b) <= 2 ? "quadratisch" : ""; }
    if (pr.slug === "material") { var g = n.match(/(\d{2,4})\s*g/), w = g ? +g[1] : 0; if (!w) return "";
      if (/folie|film|vinyl|polyme|monome|jelly|tako|pvc|\bpp\b|_pp_|static|\bdot\b|teslin|synaps|magnet/i.test(n)) return "";   // Folien: Grammatur ≠ Papierstärke („fest, wie dünner Karton“ bei YUPOJelly war falsch, 14.11.2026)
      var t = w <= 90 ? "dünn wie Prospektpapier" : w <= 120 ? "etwas fester als Druckerpapier" : w <= 170 ? "typische Flyer-Stärke" : w <= 250 ? "fest, wie dünner Karton" : w <= 350 ? "steif wie eine Postkarte" : "sehr steif, wie eine dicke Visitenkarte";
      var f = /gl(ä|a)nz|gloss/i.test(n) ? "glänzend, Farben leuchten" : /matt|silk|satin/i.test(n) ? "matt, edel und beschreibbar" : /ungestrichen|offset|natur|recycl/i.test(n) ? "natürlich, gut beschreibbar" : "";
      return t + (f ? " · " + f : ""); }
    if (pr.slug === "finish") { if (NONE_RX.test(String(o.name).trim()) || /^(geen|keine?|ohne|none)\b/i.test(n)) return "kein Lack, keine Folie – günstigste Variante";
      if (/soft.?touch/i.test(n)) return "samtig-weiche Folie, fühlt sich edel an"; if (/cellophan|lamination|kaschier/i.test(n)) return "dünne Schutzfolie – robuster und edler";
      if (/uv.?lack|spot/i.test(n)) return "glänzender Lack-Effekt"; }
    return "";
  }
  // Grenzen des freien Formats lesbar: große Werte in Metern (Simon 16.11.2026: „10–25000 cm“ statt „0,1–250 m“)
  function lenTxt(mm, cm) { return mm >= 10000 ? String(Math.round(mm / 100) / 10).replace(".", ",") + " m" : cm ? String(Math.round(mm / 10 * 10) / 10).replace(".", ",") + " cm" : mm + " mm"; }
  function rangeTxt(C) { var cm = C.unit === "cm"; return lenTxt(C.minW, cm) + "–" + lenTxt(C.maxW, cm) + " × " + lenTxt(C.minH, cm) + "–" + lenTxt(C.maxH, cm); }
  // Produkt mit kürzerer Höchstlänge → passendes Produkt für Überlängen (Simon 16.11.2026: Mesh-Banner max. 5 m, als „Banner“ mit Mesh bis 250 m)
  var LONGER = { "mesh-banner": { key: "pvc-banner", slug: "pvc-banner", sel: { material: "280gr_mesh_b1", printtype: "40" }, keep: ["konfektion"], t: "Länger als 5 m? Als Banner mit Mesh-Material bis 250 m am Stück" } };
  function longerHtml() { var L = S.prod && LONGER[S.prod.key]; if (!L) return ""; var sel = Object.assign({}, L.sel); (L.keep || []).forEach(function (k) { if (S.sel[k]) sel[k] = S.sel[k]; });
    var c = { s: sel, q: S.copies || 1 }; if (S.custom && +S.custom.w && +S.custom.h) c.c = { w: +S.custom.w, h: +S.custom.h };
    return '<p class="ps-help ps-longer"><a class="ps-link" href="/print/' + L.slug + "?c=" + b64e(JSON.stringify(c)) + '">' + esc(L.t) + " →</a></p>"; }
  // Seitenzahl verständlich machen (Simon 16.11.2026, Abreißkalender): wie viele Blätter das sind, mit/ohne 4-seitigem Umschlag
  function sheetsTxt(pr, v) { var n = parseFloat(v), t = String(pr.title || ""); if (!(n > 0)) return ""; var cov = /4-seitig/i.test(t), inner = cov ? n - 4 : n, b = Math.round(inner / 2); if (b < 1) return "";
    var cal = /abrei|tear-off/i.test(String(S.prod.key) + " " + String(S.prod.title)); return cal ? "2 Seiten entsprechen einem Blatt im Kalender" : b + " Blätter" + (cov ? " Innenteil + Umschlag" : ""); }
  // Optionen ohne Bild, die an eine Option MIT Bild gebunden sind (z. B. Beachflag-Größen „Square-Flag L“ ↔ Flaggenform): Bild + Name der
  // zugehörigen Form auf die Kachel, statt nur „ändert Flagge“ (Simon 18.12.2026: „Woher weiß ein Kunde, was was ist?“) – für alle Produkte
  function linkImgs(pr, items) {
    var p = S.prod; if (!p || items.length < 2 || items.length > 16 || pr.options.some(function (o) { return imgOk(o.img); })) return;
    var Q = p.props.filter(function (q) { return q.slug !== pr.slug && q.options.length >= 2 && q.options.every(function (o) { return imgOk(o.img); }); }); if (!Q.length) return;
    var chs = items.map(function (it) { if (it.off) return null; if (String(it.val) === String(S.sel[pr.slug])) return {}; try { return resolveWith(pr.slug, it.val); } catch (e) { return null; } });
    var q = Q.filter(function (q) { return chs.some(function (c) { return c && c[q.slug] != null; }); })[0]; if (!q) return;
    items.forEach(function (it, i) { var c = chs[i]; if (!c) return; var v = c[q.slug] != null ? c[q.slug] : S.sel[q.slug], o = q.options.filter(function (x) { return x.slug === v; })[0]; if (!o) return;
      if (!it.img) it.img = o.img;
      if (it.warn && Object.keys(c).length === 1) it.warn = ""; it.sub = (it.sub ? it.sub + " · " : "") + o.name; });
  }
  // „Erst Form, dann Größe“ (Simon 18.12.2026, Beachflags): Eigenschaft mit Skizzen je Option (z. B. Flaggenform), von der die Größen abhängen →
  // steht vor dem Format, die Größenliste zeigt nur die Größen der gewählten Form (andere Größen kommen über die Form, nichts geht verloren)
  function shapeProp() {
    var p = S.prod; if (!p || !p.props) return null; if (p._shapeQ !== undefined) return p._shapeQ;
    var sz = p.props.filter(function (x) { return x.slug === "size"; })[0], r = null;
    if (sz && sz.options.length >= 3 && sz.options.length <= 40 && !sz.options.some(function (o) { return imgOk(o.img); })) {
      var Q = p.props.filter(function (q) { return q.slug !== "size" && q.options.length >= 2 && q.options.length <= 12 && q.options.every(function (o) { return imgOk(o.img); }); });
      r = Q.filter(function (q) { return sz.options.some(function (o) { if (o.slug === S.sel.size) return false; try { var c = resolveWith("size", o.slug); return c && c[q.slug] != null; } catch (e) { return false; } }); })[0] || null;
    }
    return (p._shapeQ = r);
  }
  function propItems(pr) {
    var gname = function (o) { var g = (pr.groups || []).filter(function (x) { return x.slug === o.parent; })[0]; return g ? g.name : ""; }, open = S.dd === "prop:" + pr.slug || pr.options.length <= 4;
    var items = optsOf(pr).map(function (o) { var it = { val: o.slug, name: o.name, best: isBest(pr, o.slug), plain: plainOf(pr, o), desc: txt(o.desc) || glossOf(pr, o), img: imgOk(o.img) ? o.img : "", more: !!o.more, group: gname(o) };
      if (pr.slug === "size" && o.w && o.h && !/\d\s*[x×]\s*\d/.test(o.name)) it.sub = fmtSize(o.w, o.h);
      if (pr.slug === "pages") { var sh = sheetsTxt(pr, o.slug); if (sh) it.sub = sh; }
      if (pr.slug === "size" && o.slug === S.sel.size && S.price && S.price.folds && S.price.size) it.sub = (it.sub ? it.sub + " · " : "") + "offen " + fmtSize(S.price.size.w, S.price.size.h);
      if (pr.slug === "size" && o.slug === "custom" && S.prod.custom) { var C0 = S.prod.custom, f0 = C0.unit === "cm" ? 10 : 1; it.sub = "frei wählbar · " + rangeTxt(C0); if (S.sel.size === "custom" && sizeOf()) it.name = o.name + " (" + fmtSize(sizeOf().w, sizeOf().h) + ")"; }
      if (open && o.slug !== S.sel[pr.slug]) { var ch = resolveWith(pr.slug, o.slug); if (ch === null) it.off = true; else if (Object.keys(ch).length) it.warn = changesText(ch); }
      return it; });
    if (shapeProp() === pr) { var szT = propTitle("size") + " → "; items.forEach(function (it) { if (it.warn && it.warn.indexOf(szT) === 0 && it.warn.indexOf(" · ") < 0) it.warn = ""; }); }   // Form wählen stellt die Größe still um
    var shp = pr.slug === "size" && shapeProp();
    if (shp) { var fit = items.filter(function (it) { if (String(it.val) === String(S.sel.size)) return true; var c = resolveWith("size", it.val); return c && c[shp.slug] == null; }); if (fit.length) items = fit; }
    linkImgs(pr, items);
    var bo = bestOf(pr); items.sort(function (a, b) { return a.best && b.best ? bo.indexOf(a.val) - bo.indexOf(b.val) : 0; });
    foldPrint(items);
    if (!(S.step === 2) && mobLite() && items.length > 4) {   // Handy: lange Listen nur mit Bestsellern (+ aktueller Auswahl), sonst die ersten 5 – der Rest „am PC“
      var cur = S.sel[pr.slug], keep = items.filter(function (it) { return it.best || it.val === cur; });
      if (keep.length < 2) { var d0 = (S.prod.defaults || {})[pr.slug]; keep = items.filter(function (it) { return it.val === d0 || it.val === cur; }); items.forEach(function (it) { if (keep.length < 5 && keep.indexOf(it) < 0 && !it.off) keep.push(it); }); }
      if (keep.length < items.length) { keep.more = items.length - keep.length; return keep; }
    }
    return items;
  }
  // Druckart (Wunsch Simon): normale Farbdrucke zuerst (beidseitig, einseitig farbig), Pantone- und Weiß-Varianten als eigene einklappbare Gruppen
  var FOLD_PMS = "Pantone-Sonderfarben", FOLD_WHITE = "Mit Weißdruck";
  function foldPrint(items) {
    items.forEach(function (it) { it.fold = /pantone/i.test(it.name) ? FOLD_PMS : /wei(ß|ss)/i.test(it.name) ? FOLD_WHITE : ""; });
    if (!items.some(function (it) { return it.fold; }) || items.every(function (it) { return it.fold; })) { items.forEach(function (it) { it.fold = ""; }); return; }
    var rank = function (it) { return it.fold === FOLD_PMS ? 30 : it.fold === FOLD_WHITE ? 20 : it.best ? 0 : /^beidseitig farbig\b/i.test(it.name) ? 1 : /^einseitig farbig\b/i.test(it.name) ? 2 : 10; }, pos = items.slice();
    items.sort(function (a, b) { return rank(a) - rank(b) || pos.indexOf(a) - pos.indexOf(b); });
    items.forEach(function (it) { if (it.fold) it.group = it.fold; else if (!it.group) it.group = "Farbdruck (CMYK)"; });   // großer Auswahl-Dialog: als Kategorien
  }
  function mobLite() { return window.innerWidth <= 760 && !S.mobAll; }   // Handy übersichtlich (Wunsch Simon): Bestseller statt aller Optionen, „hier alle zeigen“ schaltet um
  function morePc(n) { return n ? '<span class="ps-td ps-morepc">+ ' + n + " weitere Option" + (n === 1 ? "" : "en") + ' am PC · <button type="button" class="ps-link" data-act="moball">hier zeigen</button></span>' : ""; }
  function disabledOf(pr) { // nie alle Optionen sperren (dann entscheidet Print.com beim Preis)
    var d = {}, n = 0; pr.options.forEach(function (o) { var t = Object.assign({}, S.sel); t[pr.slug] = o.slug; if (excluded(t) || BAD[badKey(t)]) { d[o.slug] = 1; n++; } });
    return n >= pr.options.length ? {} : d;
  }
  // Abhängigkeiten (parentOptions / parent): Eigenschaft bzw. Option nur zeigen, wenn ein passender Wert gewählt ist
  function selValues() { var v = {}; Object.keys(S.prod.fixed || {}).forEach(function (k) { v[S.prod.fixed[k]] = 1; }); Object.keys(S.sel).forEach(function (k) { v[S.sel[k]] = 1; }); return v; }
  function propVisible(pr) {   // BIC-Familie (17.12.2026): Druckpositionen, die es in der gewählten Ausführung nicht gibt (nur „Ohne Druck“ möglich), ausblenden
    if (pr && S.prod && S.prod.bicFam && /^p-/.test(pr.slug)) { var no = famNo(pr.slug); return pr.options.some(function (o) { return o.slug !== "ohne" && !no[o.slug]; }); }
    return true; }
  // BIC-Familie: was es in der gewählten Ausführung nicht gibt (Regeln „Ausführung X → diese Optionen nicht“) – Farben/Techniken dort gar nicht anbieten
  function famNo(slug) { var a = S.sel.ausfuehrung, no = {};
    (S.prod.excludes || []).forEach(function (r) { if (r.length === 2 && r[0].property === "ausfuehrung" && r[0].options.indexOf(a) > -1 && r[1].property === slug) r[1].options.forEach(function (x) { no[x] = 1; }); });
    return no; }
  function optsOf(pr) { if (S.prod && S.prod.bicFam && pr.slug !== "ausfuehrung") { var no = famNo(pr.slug), l = pr.options.filter(function (o) { return !no[o.slug]; }); if (l.length) return l; } return pr.options; }
  // ── Bestseller: Produkte laut Print.com-Beliebtheit (Katalog „best“), Optionen = die meistgewählten Standards ──
  var BEST = { size: ["a5", "a4", "a6", "us_large", "bc", "bc_plus"], material: ["135gr_gesatineerd_mc", "170gr_gesatineerd_mc", "135gr_silk_mc", "350gr_silk_mc", "350gr_gesatineerd_mc", "300gr_silk_mc"], printtype: ["44"] };
  // Großformat (Banner, Roll-ups, Displays …): typisch 1 Stück
  var START_MM = { "vinyl-cut-letters": [200, 100] };   // Startformat je Produkt in mm (Klebebuchstaben 20 × 10 cm, Wunsch Simon 04.11.2026)
  function bigFmt(p) { return p.kind === "banner" || /^(outdoor-advertising|indoor-interior|displays-pos-material|outdoor-furniture)$/.test((p.cat || {}).main || p.group || ""); }
  function isPoster() { return !!S.prod && /plakat|poster|wahlplakat/i.test(S.prod.key + " " + S.prod.title); }
  function bestOf(pr) {
    var l = BEST[pr.slug]; if (!l) return [];
    if (isPoster()) l = { size: ["a2", "a1", "a3", "a0"], material: ["135gr_gesatineerd_mc", "170gr_gesatineerd_mc", "115gr_blueback"], printtype: ["40"] }[pr.slug] || l;
    return l.filter(function (x) { return pr.options.some(function (o) { return o.slug === x; }); }).slice(0, 4);
  }
  function isBest(pr, slug) { return bestOf(pr).indexOf(slug) > -1; }
  function bestTiers(p) { var want = isPoster() ? [5, 10, 25] : [250, 500, 1000]; return (p.tiers || []).filter(function (n) { return want.indexOf(n) > -1; }); }
  // Auswahl als Liste mit Gruppenüberschriften (Print.com parentOptions, z. B. „A-Formate“)
  function selectHtml(pr, opts, dis) {
    var opt = function (o) { return '<option value="' + esc(o.slug) + '"' + (S.sel[pr.slug] === o.slug ? " selected" : "") + (dis[o.slug] ? " disabled" : "") + ">" + esc(o.name) + "</option>"; };
    var top = bestOf(pr).map(function (x) { return opts.filter(function (o) { return o.slug === x; })[0]; }).filter(Boolean); opts = opts.filter(function (o) { return !isBest(pr, o.slug); });
    var head = top.length ? '<optgroup label="★ Bestseller">' + top.map(opt).join("") + "</optgroup>" : "";
    var inner = pr.groups && pr.groups.length ? pr.groups.map(function (g) { var l = opts.filter(function (o) { return o.parent === g.slug; }); return l.length ? '<optgroup label="' + esc(g.name) + '">' + l.map(opt).join("") + "</optgroup>" : ""; }).join("") + opts.filter(function (o) { return !o.parent || !pr.groups.some(function (g) { return g.slug === o.parent; }); }).map(opt).join("") : opts.map(opt).join("");
    if (head && !(pr.groups && pr.groups.length)) inner = '<optgroup label="Alle ' + esc(pr.title) + '">' + inner + "</optgroup>";
    return '<select class="ps-sel" data-prop="' + esc(pr.slug) + '" aria-label="' + esc(pr.title) + '">' + head + inner + "</select>";
  }
  function pickProduct(key, cb) {
    var p = prodByKey(key); if (!p) return;
    if (p.lazy || p.lite) { // allgemeine Produkte bzw. schlanker Katalog: Details erst jetzt laden
      if (p.lazy) toast("Produkt wird geladen …");
      api("/print/api/product?key=" + encodeURIComponent(key)).then(function (j) { if (!j.ok) { toast(j.error || "Produkt nicht verfügbar", true); return; } var i = S.cat.products.indexOf(p); fixLabels([j.product]); frProtect([j.product]); if (p.slug && !j.product.slug) j.product.slug = p.slug; S.cat.products[i] = p.lite ? Object.assign({}, p, j.product, { lite: false }) : j.product; pickProduct(key, cb); }).catch(function () { toast("Keine Verbindung", true); });
      return;
    }
    if (!S.prod || S.prod.key !== key) {
      S.upWho = "";
      recentAdd(key); S.prod = p; S.sel = {}; S.gal = 0; S.autoFix = key; S.pmkImg = 0;
      // Startausführung vom Server (print-shop.js startOf: Auflage + Auswahl passend zu Druckverfahren und Ausschlussregeln – gleicher Preis wie Karten/Weihnachtsseite)
      var st = p.start && p.start.sel && p.kind !== "textile" && (p.tiers || []).indexOf(+p.start.copies) > -1 ? p.start : null;
      p.props.forEach(function (pr) { var d = st && st.sel[pr.slug] != null ? st.sel[pr.slug] : (p.defaults || {})[pr.slug]; S.sel[pr.slug] = d != null && pr.options.some(function (o) { return o.slug === d; }) ? d : pr.options[0].slug; });
      S.mot = { n: 1, split: [], files: [], i: 0 }; var bt = bestTiers(p); var nice = [100, 50, 250, 25, 500, 10].filter(function (n) { return p.tiers.indexOf(n) > -1; })[0];   // ohne Bestseller-Auflage: runde, übliche Menge statt z. B. 42
      S.copies = st ? +st.copies : bt.length ? (bt.indexOf(500) > -1 ? 500 : bt[0]) : p.tiers[0] === 1 && bigFmt(p) ? 1 : nice || (p.tiers.length ? p.tiers[Math.min(1, p.tiers.length - 1)] : 0); S.dday = ""; S.urTouched = false; S.urAuto = "";
      if (!st) ["size", "material", "printtype"].forEach(function (k) { var pr = p.props.filter(function (x) { return x.slug === k; })[0]; if (!pr) return;   // ohne Startausführung (alter Katalog): Bestseller wie bisher
        bestOf(pr).some(function (b) { var t = Object.assign({}, S.sel); t[k] = b; if (excluded(t)) return false; S.sel = t; return true; }); }); S.urgency = p.urgency.some(function (u) { return u.slug === "standard"; }) ? "standard" : (p.urgency[0] || {}).slug || "standard"; S.file = null; S.previews = null; S.design = null; S.price = null; S.mode = ""; S.logos = {}; S.pm = "auto"; S.dd = "";
      var C = p.custom; if (C) { var cm = C.unit === "cm", f = cm ? 10 : 1, cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); }; var s0 = START_MM[p.key] || (cm ? [2000, 1000] : [148, 210]); S.custom = { w: cl(s0[0], C.minW, C.maxW) / f, h: cl(s0[1], C.minH, C.maxH) / f }; }
      if (p.kind === "textile") { var m = p.methods[0], sz = {}, ms = p.sizes.filter(function (x) { return /^(unisex_)?m$/i.test(x.slug); })[0] || p.sizes[0]; sz[ms.slug] = Math.max(10, m.min); S.textile = { method: m.key, positions: [m.positions[0]], sizes: sz }; } else S.textile = null;
      fixSel(); S.presetBase = Object.assign({}, S.sel);
    }
    loadPrice(); if (cb) cb();
  }
  // Format aus einem Link (?format=…, Google-Shopping-Einträge je Format): nur angebotene Formate, übrige Auswahl wie die Startausführung
  function setFormat(v) { var pr = S.prod && (S.prod.props || []).filter(function (x) { return x.slug === "size"; })[0]; if (!v || !pr || S.sel.size === v || !pr.options.some(function (o) { return o.slug === v; })) return; S.sel.size = String(v); fixSel("size"); loadPrice(); }
  // Gehäusefarbe aus einem Link (?farbe=…, Google-Shopping-Eintrag je Farbe der Werbefeuerzeuge): nur angebotene Farben
  function setColor(v) { var pr = S.prod && (S.prod.props || []).filter(function (x) { return x.slug === "color"; })[0]; if (!v || !pr || S.sel.color === v || !pr.options.some(function (o) { return o.slug === v; })) return; S.sel.color = String(v); fixSel("color"); loadPrice(); }
  // BIC-Familie (17.12.2026): Ausführung aus einem Link (?ausfuehrung=…, alte Einzeladressen und Google-Shopping-Einträge)
  function setAusf(v) { var pr = S.prod && (S.prod.props || []).filter(function (x) { return x.slug === "ausfuehrung"; })[0]; if (!v || !pr || S.sel.ausfuehrung === v || !pr.options.some(function (o) { return o.slug === v; })) return; S.sel.ausfuehrung = String(v); fixSel("ausfuehrung"); loadPrice(); }
  // Auflage aus einem Link (?menge=…, Weihnachtsseite data-copies): nur angebotene Mengen
  function setCopies(v) { if (/^sample_/.test(String((S.sel || {}).sample || ""))) { toast("Ein Probedruck ist immer 1 Stück – für eine größere Anzahl „Kein Probedruck“ wählen."); render(); return; } var n = parseInt(v, 10); if (!S.prod || !(n > 0) || kind() === "textile" || (S.prod.tiers || []).indexOf(n) < 0 || n === S.copies) return; S.copies = n; motBalance(); loadPrice(); }
  var FOLD_RX = /^(single|singlehorizontal|wikkel|zigzag|luik|cross|halffold|zigzagcross)_\d+$/;   /* wie FOLD_RX am Server (print-shop.js) – auch Pläne (halffold/zigzagcross) */
  function sizeOf() {
    if (S.sel.fold && FOLD_RX.test(S.sel.fold)) return S.price && S.price.folds && S.price.size ? S.price.size : null;   // Folder: Größe = gefalzt, Datei = offenes Format (vom Server)
    if (S.price && S.price.tpl && S.price.size) return S.price.size;   // Endformat laut offizieller Druckvorlage (Server: offiLoad)
    if (isCustom()) { var f = S.prod.custom.unit === "cm" ? 10 : 1, w = Math.round(parseFloat(S.custom.w) * f), h = Math.round(parseFloat(S.custom.h) * f); return w > 0 && h > 0 ? { w: w, h: h } : null; }
    var sp = S.prod.props.filter(function (x) { return x.slug === "size"; })[0]; var o = sp && sp.options.filter(function (x) { return x.slug === S.sel.size; })[0];
    return o && o.w ? { w: o.w, h: o.h } : S.prod.dims ? { w: S.prod.dims[0], h: S.prod.dims[1] } : (S.price && S.price.size) || null;
  }
  function pagesNeeded() { if (S.price && S.price.pages) return S.price.pages;   // vor dem ersten Preis (Ausführungsseite) aus der gewählten Seitenzahl
    var pr = S.prod && (S.prod.props || []).filter(function (x) { return x.slug === "pages"; })[0], n = pr && /seite/i.test(pr.title || "") && !/karten|blätter pro|pro satz/i.test(pr.title || "") ? parseFloat(S.sel.pages) : 0; return n > 0 ? n : 0; }   // mehrseitige Produkte (Broschüre, Buch, Kalender): Seiten inkl. Umschlag
  function sides() { var m = String((S.sel.printtype || (S.prod.fixed || {}).printtype) || "").match(/^(\d)(\d)(?:_|$)/), sl = S.sel || {};
    var back = ["letterpress", "hotfoil"].some(function (k) { return /^\d[1-9]$/.test(String(sl[k] || "")); }) || ["spot_finish_back", "foil_print_second_color"].some(function (k) { return sl[k] && sl[k] !== "none"; });   // Veredelung nur hinten → 2. Seite nötig (wie sidesOf am Server)
    return (m && m[2] !== "0") || back ? 2 : 1; }   // auch „55_full_color_plus_white“ (5/5), „40_pms“
  // Sonderform des Endformats für Schnittlinien (Simon 16.11.2026: Sechseck-Fotoplatten) – "hex" | "round" | ""
  /* Beachflags (Simon 17.11.2026): echte Fahnenform je Variante (gerade, schräg, Halbmond, rund, Square, Drop) statt Rechteck – Umrisse aus den
     offiziellen Print.com-Vorlagen, Datei /print/flagshapes.js wird nur bei Fahnen nachgeladen */
  var flagLoading = false;
  function flagShape() { var k = S.sel && S.sel.flag_types && S.sel.size ? S.sel.flag_types + "|" + S.sel.size : ""; if (!k) return null;
    if (window.FLAG_SHAPES) return window.FLAG_SHAPES[k] || null;
    if (!flagLoading) { flagLoading = true; var sc = document.createElement("script"); sc.src = "/print/flagshapes.js?v=" + (window.PRINT_V || "2");
      sc.onload = function () { try { for (var k2 in STU) delete STU[k2]; render(); } catch (e) {} }; document.head.appendChild(sc); }
    return null; }
  function flagDraw(x, d, ox, oy, w, h, mir) { var t = String(d).match(/[MLCZ]|-?[\d.]+(?:e-?\d+)?/g) || [], i = 0, op = "", P = function () { var a = +t[i++], b2 = +t[i++]; return [ox + (mir ? 1 - a : a) * w, oy + b2 * h]; };
    while (i < t.length) { if (/^[MLCZ]$/.test(t[i])) op = t[i++]; if (op === "Z") { x.closePath(); op = ""; continue; } if (i >= t.length || /^[MLCZ]$/.test(t[i])) continue;
      if (op === "M") { var m = P(); x.moveTo(m[0], m[1]); op = "L"; } else if (op === "L") { var l = P(); x.lineTo(l[0], l[1]); } else if (op === "C") { var p1 = P(), p2 = P(), p3 = P(); x.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); } else i++; } }
  /* Die gewählte „Form“ entscheidet, erst ohne Form-Option das Format (Komplett-Check 23.11.2026: „Viereck mit abgerundeten Ecken“ galt im Designer als rund,
     „Oval“ nirgends; „Runde Unterseite“ und „Doppelter runder Bierdeckel“ sind keine Kreise) – gleiche Regeln im Designer (shapeOfSel in designer.js) */
  function shapeNow() { if (flagShape()) return "flag"; var sh = String(S.sel.shape || "") + " " + labelOf("shape"), sz = String(S.sel.size || "") + " " + labelOf("size"), t = /\S/.test(sh) ? sh : sz;
    return /hexagon|sechseck/i.test(sh + " " + sz) ? "hex" : /(^|[^a-zäöü])(runde?[rsn]?|round|circle|kreis|ovale?[rsn]?)(?![a-zäöü])/i.test(t) && !/eck|corner|abgerund|gerundet|rounded|doppel|double|unterseite|bottom|herz|heart/i.test(t) ? "round" : ""; }
  function shapePath(x, W, H, b, d, shape) { var x0 = b + d, y0 = b + d, x1 = W - b - d, y1 = H - b - d;
    if (shape === "flag") { var fl = flagShape(); if (fl && H >= W) { flagDraw(x, d > 0 ? fl.s : fl.c, b, b, W - 2 * b, H - 2 * b, S.sel.finish_side === "right"); return; } }
    if (shape === "round") { x.ellipse(W / 2, H / 2, Math.max(1, (x1 - x0) / 2), Math.max(1, (y1 - y0) / 2), 0, 0, Math.PI * 2); return; }
    if (shape === "hex") { var w = W - 2 * b, h = H - 2 * b, k = 1.1547 * d, p; x0 = b; y0 = b; x1 = W - b; y1 = H - b;
      if (w >= h) { x0 += k; x1 -= k; y0 += d; y1 -= d; var q = (x1 - x0) / 4, cy = (y0 + y1) / 2; p = [[x0, cy], [x0 + q, y0], [x1 - q, y0], [x1, cy], [x1 - q, y1], [x0 + q, y1]]; }
      else { x0 += d; x1 -= d; y0 += k; y1 -= k; var q2 = (y1 - y0) / 4, cx = (x0 + x1) / 2; p = [[cx, y0], [x1, y0 + q2], [x1, y1 - q2], [cx, y1], [x0, y1 - q2], [x0, y0 + q2]]; }
      x.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) x.lineTo(p[i][0], p[i][1]); x.closePath(); return; }
    x.rect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)); }
  // alles außerhalb der Form rot getönt, Schnittlinie rot, Sicherheitsabstand grün gestrichelt
  function shapeEdges(x, W, H, bp, sp, shape, lw, dash) { x.save();
    // hohe/große Vorschaubilder (z. B. Beachflag 900 × 4000 px) werden stark verkleinert angezeigt → Linien mitskalieren, Sicherheitslinie kräftiger (Simon 17.11.2026)
    var kk = Math.max(1, Math.max(W, H) / 1200); lw = lw * kk; dash = dash.map(function (v) { return v * kk * 1.4; }); x.fillStyle = "rgba(255,59,48,.28)"; x.beginPath(); x.rect(0, 0, W, H); shapePath(x, W, H, bp, 0, shape); x.fill("evenodd");
    x.lineWidth = lw; x.strokeStyle = "#ff3b30"; x.beginPath(); shapePath(x, W, H, bp, 0, shape); x.stroke();
    x.strokeStyle = "#30d158"; x.lineWidth = lw * 1.5; x.setLineDash(dash); x.beginPath(); shapePath(x, W, H, bp, Math.max(0, sp - bp), shape); x.stroke(); x.restore(); }
  function labelOf(slug) { var pr = S.prod.props.filter(function (x) { return x.slug === slug; })[0]; var o = pr && pr.options.filter(function (x) { return x.slug === S.sel[slug]; })[0]; return o ? o.name : ""; }
  function totalCopies() { if (kind() !== "textile") return S.copies; var t = 0, z = S.textile.sizes; Object.keys(z).forEach(function (k) { t += +z[k] || 0; }); return t; }
  // Logo-Positionen: Textil = gewählte Positionen (feste Reihenfolge), Werbeartikel = Druckfläche
  function logoPositions() {
    var p = S.prod;
    if (kind() === "textile") return p.positions.filter(function (x) { return S.textile.positions.indexOf(x.slug) > -1; });
    if (S.price && S.price.positions) return S.price.positions;
    var a = p.areas || {}, ks = Object.keys(a), k = p.areaProp && (S.sel[p.areaProp] || (p.fixed || {})[p.areaProp]);
    return [{ slug: "area", title: "Druckfläche", area: (k && a[k]) || (ks.length === 1 ? a[ks[0]] : null) || p.printArea || [100, 100] }];
  }
  function logoKey() { return JSON.stringify(logoPositions().map(function (x) { return [x.slug, x.area]; })); }
  function cfgOf() { return { product: S.prod.key, sel: S.sel, copies: S.copies, urgency: S.urgency, wish: S.dday || undefined, pm: S.pm || "auto", custom: isCustom() ? S.custom : undefined, textile: S.textile || undefined, motifs: S.mot && S.mot.n > 1 ? S.mot.n : undefined }; }   // mehrere Motive: kein Offsetdruck (Print.com) → anderer Preis

  // ── Preis ──
  var pT, pSeq = 0;
  function loadPrice() {
    clearTimeout(pT); S.priceBusy = true; renderPrice();
    pT = setTimeout(function () {
      var seq = ++pSeq;
      api("/print/api/price", Object.assign(cfgOf(), { country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "" })).then(function (j) {
        if (seq !== pSeq) return; S.priceBusy = false;
        if (j.ok) { var before = isLogo() ? logoKey() : ""; S.noFile = !!j.noFile && !isLogo(); if (S.noFile) { if (!S.file || !S.file.noFile) { S.file = noFileObj(); S.previews = null; S.design = null; } } else if (S.file && S.file.noFile) S.file = null; S.price = j.price; S.price.size = j.size; S.price.tpl = !!j.tpl; S.price.folds = j.folds || null; S.price.closed = j.closed || null; S.price.bleed = j.bleed; S.price.sides = j.sides; S.price.pages = j.pages || null; S.price.copies = j.copies; S.price.labels = j.labels; S.price.positions = j.positions; S.price.cmp = j.cmp || null; S.priceErr = "";
          if (isLogo() && before !== logoKey()) { S.logos = {}; S.file = null; } }
        else if (S.undo && /nicht lieferbar|keinen Preis/i.test(j.error || "")) {   // gerade gewählte Option geht nicht → zurück zur letzten bestellbaren Auswahl
          var u = S.undo, t0 = Object.assign({}, u.sel); t0[u.slug] = u.val; BAD[badKey(t0)] = 1; BAD[badKey(S.sel)] = 1; S.undo = null;
          var pr0 = S.prod.props.filter(function (x) { return x.slug === u.slug; })[0], o0 = pr0 && pr0.options.filter(function (x) { return x.slug === u.val; })[0];
          S.sel = u.sel; render(); loadPrice(); comboWish(u.slug, u.val, true); void o0; return;   // Pop-up statt Hinweis unten (Simon 10.12.2026)
        }
        else if (j.qtyNext !== undefined) {   // ab 500 Stk. nur Offset: Menge nicht druckbar → Pop-up mit nächster Menge
          S.price = null; S.priceErr = j.error || "Diese Anzahl ist nicht druckbar"; var nq = j.qtyNext; altSeq++;
          S.alts = nq ? [{ sel: Object.assign({}, S.sel), copies: nq.copies, label: "Anzahl " + nq.copies.toLocaleString(NLOC) + " " + U(), w: 1, price: { net: nq.net, gross: nq.gross } }] : [];
          var qk = S.prod.key + "|" + JSON.stringify(S.sel) + "|" + S.copies; if (S.qtyPopKey !== qk) { S.qtyPopKey = qk; qtyPop(nq, j.error); }
        }
        else { S.price = null; S.priceErr = j.error || "Preis nicht verfügbar"; if (/nach Österreich lieferbar/i.test(S.priceErr)) { altSeq++; S.alts = []; } else findAlts(); }   // regional gesperrt: keine Alternativen suchen (gilt für alle Ausführungen)
        if (j.ok) { S.undo = null; S.autoFix = null; S.good = { key: S.prod.key, sel: JSON.parse(JSON.stringify(S.sel)) }; }
        if (j.ok) { S.alts = null; altSeq++; dlPaint(); dlKick(); urRefresh(); tierKick(); vinylKick(); }
        var pe = S.step === 2 && root.querySelector("[data-pmtile]"); if (pe) { var nt = pmTile(); if (pe.getAttribute("data-sig") !== nt) { var tmp = document.createElement("div"); tmp.innerHTML = nt; var ne = tmp.firstChild; ne.setAttribute("data-sig", nt); pe.replaceWith(ne); fillRows(); } }   // Verfahren + Preise zur aktuellen Auswahl
        renderPrice(); texPriceTell();
      }).catch(function () { if (seq !== pSeq) return; S.priceBusy = false; S.priceErr = "Keine Verbindung"; renderPrice(); texPriceTell(); });
    }, 220);
  }
  // Nicht lieferbar → naheliegende Alternativen suchen (je eine Option ändern, Nachbar-Auflagen) und mit Preis anbieten
  var altSeq = 0;
  function findAlts() {
    var seq = ++altSeq, p = S.prod; if (!p || kind() === "textile") return; S.alts = "busy"; var auto = S.autoFix === p.key;
    var cands = [], seen = {}, add = function (sel, copies, label, w) { var k = JSON.stringify([sel, copies]); if (seen[k]) return; seen[k] = 1; cands.push({ sel: sel, copies: copies, label: label, w: w }); };
    var tiers = (p.tiers || []).slice().sort(function (a, b) { return Math.abs(a - S.copies) - Math.abs(b - S.copies); }).filter(function (t) { return t !== S.copies; }).slice(0, auto ? 6 : 2);
    tiers.forEach(function (t) { add(Object.assign({}, S.sel), t, "Anzahl " + t.toLocaleString(NLOC) + "\u00a0" + U() + "", 1); });
    p.props.forEach(function (pr) { if (pr.slug === "sample") return; var cur = S.sel[pr.slug], opts = pr.options.map(function (o) { return o.slug; }), i = opts.indexOf(cur);
      bestOf(pr).concat([opts[i - 1], opts[i + 1]]).filter(function (v, k, a) { return v && v !== cur && a.indexOf(v) === k; }).slice(0, 3).forEach(function (v) {
        var r = resolveWith(pr.slug, v); if (r === null) return; var sel = Object.assign({}, S.sel, r); sel[pr.slug] = v;
        add(sel, S.copies, pr.title + ": " + (/color/.test(pr.slug) ? colName(optName(pr.slug, v)) : optName(pr.slug, v)) + (Object.keys(r).length ? " · " + changesText(r) : ""), 1 + Object.keys(r).length); }); });
    cands = cands.sort(function (a, b) { return a.w - b.w; }).slice(0, 10);
    var found = [], left = cands.length; if (!left) { S.alts = []; renderPrice(); return; }
    cands.forEach(function (cd) {
      api("/print/api/price", Object.assign(cfgOf(), { sel: cd.sel, copies: cd.copies, country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "" })).then(function (j) { if (j.ok) found.push(Object.assign(cd, { price: j.price })); }).catch(function () {}).then(function () {
        if (seq !== altSeq) return; if (--left) return;
        S.alts = found.sort(function (a, b) { return a.w - b.w || a.price.gross - b.price.gross; }).slice(0, 4);
        if (auto && S.autoFix === p.key && S.alts.length && S.prod === p) { var A0 = S.alts[0]; S.autoFix = null; S.sel = Object.assign({}, A0.sel); S.copies = A0.copies; S.alts = null; S.priceErr = ""; S.presetBase = Object.assign({}, S.sel); render(); loadPrice(); return; }   // beim Öffnen: gleich eine lieferbare Ausführung mit Preis vorauswählen
        renderPrice(); });
    });
  }
  function altsHtml() {
    if (!S.priceErr || S.priceBusy) return "";
    if (S.alts === "busy") return '<p class="note"><span class="ps-spin"></span> Wir suchen passende Alternativen …</p>';
    if (/nach Österreich lieferbar/i.test(S.priceErr)) return '<p class="note">Eine andere Ausführung hilft hier leider nicht. <a class="ps-link" href="#" data-chat-open>Frag uns im Chat</a> – wir suchen gern ein ähnliches Produkt.</p>';
    if (!S.alts || !S.alts.length) return '<p class="note">Bitte eine andere Option wählen – oder <a class="ps-link" href="#" data-chat-open>frag uns im Chat</a>, wir finden eine Lösung.</p>';
    var co = S.ctype === "company";
    return '<div class="ps-alts"><p class="ps-alts-h">Das geht – ähnliche Ausführungen:</p>' + S.alts.map(function (a, i) { return '<button type="button" class="ps-alt" data-alt="' + i + '"><span>' + esc(a.label) + "</span><b>" + eur(co ? a.price.net : a.price.gross) + "</b><small>Übernehmen →</small></button>"; }).join("") + "</div>";
  }
  // Lange Bahnen (20-m-Vliesbanner): Preis je Laufmeter groß, Gesamtpreis darunter; Werbeartikel: Stückpreis groß; sonst Gesamtpreis groß (kein m²-Preis)
  function isPromo(p) { return !!p && (p.kind === "promo" || ((p.cat || {}).main || p.group) === "gifts-merchandise-promotional"); }   // Werbeartikel
  function unitOf() {
    var p = S.prod; if (p && isPromo(p) && kind() !== "textile") { var nn = (S.price && S.price.copies) || totalCopies() || 1; return nn > 1 ? { div: nn, unit: "Stk.", label: "Stück", piece: true } : null; }   // Werbeartikel: Stückpreis groß
    var sz = sizeOf(); if (!p || !sz || kind() === "textile" || kind() === "promo") return null;
    var t = p.key + " " + p.title; if (!(p.kind === "banner" || /banner|plane|bauzaun|mesh|vlies/i.test(t)) || /roll|aufsteller|display/i.test(t)) return null;
    var n = (S.price && S.price.copies) || totalCopies() || 1, L = Math.max(sz.w, sz.h), K = Math.min(sz.w, sz.h);
    if (L >= 3000 && L / K >= 8) return { div: L / 1000 * n, unit: "lfm", label: "Laufmeter" };
    return null;   // kein Preis je m² mehr (Wunsch Simon 04.11.2026: verwirrt) – groß steht der Gesamtpreis
  }
  /* Mengenhinweis (alle Produkte): nächste 1–2 größeren Auflagen rechnen; ist der Stückpreis dort ≥ 8 % günstiger → „Ab N Stk. nur … pro Stück“ (Versand fällt dann kaum ins Gewicht) */
  var tierSeq = 0;
  function tierKick() {
    S.tierHint = null; S.splitHint = null; var p = S.prod, n = +S.copies || 0, my = ++tierSeq;
    if (!p || !S.price || !n || isSmp(S.sel) || kind() === "textile" || (S.mot && S.mot.n > 1)) return;
    // auch runde Mengen über/zwischen der Staffel (Simon 10.12.2026: 6 000 Flyer fast 5× so teuer wie 7 500 – Print.com druckt nur bestimmte Auflagen im Offset, dazwischen digital)
    var next = (p.tiers || []).concat([1000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 50000, 100000].filter(function (t) { return !p.maxCopies || t <= p.maxCopies; }))
      .filter(function (t, i, a) { return t > n && a.indexOf(t) === i; }).sort(function (a, b) { return a - b; }).slice(0, 2);
    // Aufteilen: kleinere Auflagen, die genau aufgehen (z. B. 1 000 = 2 × 500) – wird die große Menge teurer (z. B. Spedition statt Paketdienst), Tipp anzeigen (Wunsch Simon 03.11.2026)
    var part = (p.tiers || []).filter(function (t) { return t < n && n % t === 0 && n / t <= 4; }).slice(-2);
    if (!next.length && !part.length) return;
    api("/print/api/deltas", Object.assign(cfgOf(), { country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "", alts: next.concat(part).map(function (t) { return { k: "q" + t, sel: S.sel, copies: t }; }) })).then(function (j) {
      if (my !== tierSeq || !j.ok || !S.price) return; var co = S.ctype === "company", tot = co ? S.price.net : S.price.gross, cur = tot / n, best = null, split = null;
      next.forEach(function (t) { var d = j.d && j.d["q" + t]; if (!d || d.off || d.busy || !(d.ag > 0)) return; var u = (co ? d.an : d.ag) / t, sv = 1 - u / cur; if (sv >= 0.08 && (!best || sv > best.sv + 0.04)) best = { n: t, unit: u, sv: sv, total: co ? d.an : d.ag };
        // Staffel-Sprung (Wunsch Simon 06.11.2026): kostet die größere Auflage insgesamt nicht mehr (z. B. 500 Flyer günstiger als 250, andere Druckart) – klar darauf hinweisen
        var tt = co ? d.an : d.ag; if (tt <= tot + 0.005 && (!best || !best.more || tt < best.total)) best = { n: t, unit: u, sv: sv, total: tt, more: true, save: tot - tt }; });
      part.forEach(function (t) { var d = j.d && j.d["q" + t]; if (!d || d.off || d.busy || !(d.ag > 0)) return; var k = n / t, sum = k * (co ? d.an : d.ag), save = tot - sum; if (save >= Math.max(1, tot * 0.01) && (!split || save > split.save)) split = { t: t, k: k, sum: sum, save: save }; });
      if (best || split) { S.tierHint = best; S.splitHint = split; var b = document.getElementById("psPrice"); if (b) renderPrice(); }
    }).catch(function () {});
  }
  /* Kleine Aufkleber (Simon 26.11.2026 „stell die kleinen auf Vinyl um“): Bogen-Aufkleber (PP/Papier) sind bei kleinen Mengen im Einkauf
     bis 3× teurer als Vinyl-Aufkleber. Nichts ausblenden – aber ist Vinyl in gleicher Größe + Menge ≥ 5 % günstiger, gut sichtbar anbieten
     (ehrlich: anderes Material, Folie weiß glänzend, wasserfest) mit Ein-Klick-Wechsel. Preis kommt vom Server (/print/api/price). */
  var vinSeq = 0, VIN_FIN = { geen: "no_laminate", single_sided_gloss_lamination: "monomeer_gloss_lamination_oraguard_200", single_sided_matt_lamination: "monomeer_matt_lamination_oraguard_200" };
  function vinylKick() {
    S.vinylHint = null; var p = S.prod, my = ++vinSeq, s = S.sel || {}, n = +S.copies || 0;
    if (!p || p.key !== "aufkleber" || !S.price || !n || (S.mot && S.mot.n > 1) || !prodByKey("sticker-vinyl")) return;
    if ((s.shape && s.shape !== "rectangle_sticker") || (s.custom_shape && s.custom_shape !== "clean_cut") || /transpar/i.test(s.material || "") || String(s.printtype || "40") !== "40" || (s.personalize && s.personalize !== "none") || s.type_glue === "detachable" || !(s.finish in VIN_FIN)) return;
    var sz = sizeOf(); if (!sz || Math.min(sz.w, sz.h) < 50) return;   // Vinyl ab 50 × 50 mm
    var sel = { material: "monomeer_white_gloss_orajet_3162", finish: VIN_FIN[s.finish], custom_shape: "clean_cut_stickers", size: "custom", printtype: "40", application_side: "outside", number_of_contour_lines: "no_contour_lines" };
    api("/print/api/price", { product: "sticker-vinyl", sel: sel, copies: n, custom: { w: String(sz.w), h: String(sz.h) }, urgency: "standard", country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "" }).then(function (j) {
      if (my !== vinSeq || !j || !j.ok || !S.price || !S.prod || S.prod.key !== "aufkleber") return; var co = S.ctype === "company", cur = co ? S.price.net : S.price.gross, v = co ? j.price.net : j.price.gross;
      if (!(v > 0) || v > cur * 0.95) return;
      S.vinylHint = { total: v, cur: cur, w: sz.w, h: sz.h, n: n, sel: sel, date: j.price.deliveryDate || "" }; var b = document.getElementById("psPrice"); if (b) renderPrice();
    }).catch(function () {});
  }
  function vinylHintHtml() { var h = S.vinylHint, co = S.ctype === "company"; if (!h || !S.price || !S.prod || S.prod.key !== "aufkleber" || h.n !== +S.copies) return "";
    return '<p class="ps-tierhint ps-tiermore ps-vinyl">💧 Günstiger und wasserfest: <b>Vinyl-Aufkleber</b> in gleicher Größe (' + h.w + " × " + h.h + " mm, " + h.n.toLocaleString(NLOC) + " Stk.) kosten nur <b>" + eur(h.total) + "</b> " + (co ? "netto" : "inkl. USt") + " statt " + eur(h.cur) + " – " + eur(h.cur - h.total) + " weniger. " +
      "Material: Klebefolie weiß glänzend, wasser- und UV-beständig, einzeln rechteckig zugeschnitten (statt Bogen-Aufkleber aus PP/Papier). " +
      '<button type="button" class="ps-link" data-act="tovinyl">Zu Vinyl-Aufklebern wechseln</button></p>'; }
  function tierHintHtml() { return vinylHintHtml() + tierHintCore(); }
  function tierHintCore() { var h = S.tierHint, sp = S.splitHint, co = S.ctype === "company"; if (!S.price) return "";
    var spH = sp ? '<p class="ps-tierhint">💡 Tipp: <b>' + sp.k + " × " + sp.t.toLocaleString(NLOC) + "\u00a0" + U() + "</b> getrennt bestellt kosten nur <b>" + eur(sp.sum) + "</b> " + (co ? "netto" : "inkl. USt") + " – " + eur(sp.save) + " weniger. " +
      (S.price.freight ? "Grund: Ab dieser Menge wird per Spedition statt per Paketdienst geliefert, das ist deutlich teurer." : "Grund: Bei dieser Menge ist die Produktion bzw. der Versand pro Stück teurer.") +
      ' <button type="button" class="ps-link" data-act="settier:' + sp.t + '">' + sp.t.toLocaleString(NLOC) + "\u00a0" + U() + " übernehmen</button> und " + sp.k + "× in den Warenkorb legen.</p>" : "";
    if (!h) return spH;
    if (h.more) return spH + '<p class="ps-tierhint ps-tiermore">🔥 Mehr für weniger: <b>' + h.n.toLocaleString(NLOC) + "\u00a0" + U() + "</b> kosten nur <b>" + eur(h.total) + "</b> " + (co ? "netto" : "inkl. USt") + (h.save >= 0.01 ? " – " + eur(h.save) + " weniger als deine Menge" : " – gleich viel wie deine Menge") + ". Grund: Ab dieser Anzahl wird günstiger produziert. " +
      '<button type="button" class="ps-link" data-act="settier:' + h.n + '">' + h.n.toLocaleString(NLOC) + "\u00a0" + U() + " übernehmen</button></p>";
    return spH + '<p class="ps-tierhint">💡 Ab <b>' + h.n.toLocaleString(NLOC) + "\u00a0" + U() + "</b> nur <b>" + (h.unit < 1 ? h.unit.toLocaleString(NLOC, { style: "currency", currency: "EUR", minimumFractionDigits: 3, maximumFractionDigits: 3 }).replace(/\s/g, "\u00a0") : eur(h.unit)) + "</b> pro " + (U() === "m" ? "Meter" : "Stück") + " (" + Math.round(h.sv * 100) + " % günstiger, gesamt " + eur(h.total) + " " + (co ? "netto" : "inkl. USt") + ') <button type="button" class="ps-link" data-act="settier:' + h.n + '">übernehmen</button></p>'; }
  /* ── Verkaufshilfen (Wunsch Simon 03.11.2026) – nur ehrliche, echte Angaben ──
     1 Tab-Titel im Hintergrund · 2 Angebot per Mail · 3 Liefertermin mit Annahmeschluss 14:00
     5 echte Live-/Bestellzahlen · 6 Chat-Hinweis nach 60 s · 7 Vertrauens-Zeile beim Preis */
  var TT = { base: "", icon: null, on: false };
  function favDot(on) { try { var l = document.querySelector('link[rel~="icon"]'); if (!l) return; if (!TT.icon) TT.icon = l.href; if (!on) { l.href = TT.icon; return; }
    var img = new Image(); img.onload = function () { var c = document.createElement("canvas"); c.width = c.height = 64; var x = c.getContext("2d"); x.drawImage(img, 0, 0, 64, 64); x.fillStyle = "#ff3b30"; x.beginPath(); x.arc(50, 14, 13, 0, 7); x.fill(); if (TT.on) l.href = c.toDataURL("image/png"); }; img.src = TT.icon; } catch (e) {} }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { var p = S.price, co = S.ctype === "company", cart = (S.cart || []).length;
      if (!(S.prod && S.step >= 2 && S.step <= 3) && !cart) return;
      TT.base = document.title; TT.on = true;
      var msg = (S.step >= 2 && S.step <= 3 && S.prod ? S.prod.title + " wartet" + (p ? " – " + eur(co ? p.net : p.gross) : "") : "Dein Warenkorb wartet (" + cart + ")") + " · Versand gratis", k = 0;
      // grüner und gelber Punkt wechseln sich ab – Bewegung im Tab (Wunsch Simon 05.11.2026, statt der winkenden Hand)
      var tick = function () { document.title = (k++ % 2 ? "🟡 " : "🟢 ") + msg; }; tick(); clearInterval(TT.t); TT.t = setInterval(tick, 1000);
      favDot(true);
    } else if (TT.on) { TT.on = false; clearInterval(TT.t); if (TT.base) document.title = TT.base; favDot(false); }
  });
  // Wochenende Freitag 16:00 bis Montag 8:00 (Wien): Simon nur sporadisch erreichbar – Hinweis beim Profi-Datencheck (Wunsch Simon 06.11.2026)
  function weekendNow() { var v = vienna(); return (v.wd === "Fri" && v.h >= 16) || v.wd === "Sat" || v.wd === "Sun" || (v.wd === "Mon" && v.h < 8); }
  function vienna() { var f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date()), g = function (t) { return (f.filter(function (x) { return x.type === t; })[0] || {}).value; }; return { wd: g("weekday"), h: +g("hour"), m: +g("minute") }; }
  function dueCut() { var v = vienna(), work = ["Sat", "Sun"].indexOf(v.wd) < 0, left = (14 * 60) - (v.h * 60 + v.m), dl = new Date(), add = work && left > 0 ? 0 : 1;
    if (add) { do { dl.setDate(dl.getDate() + 1); } while (dl.getDay() === 0 || dl.getDay() === 6); }
    var t = new Date(); t.setDate(t.getDate() + 1); return (!add ? TR("heute") : dl.toDateString() === t.toDateString() ? TR("morgen") : dl.toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" })) + ", 14:00 Uhr"; }
  function dueHtml() { var p = S.price; if (!p || !p.deliveryDate) return ""; var d = new Date(p.deliveryDate + "T12:00:00"); if (isNaN(d)) return "";
    var day = d.toLocaleDateString(LOC, { weekday: "short", day: "numeric", month: "long" }), v = vienna(), work = ["Sat", "Sun"].indexOf(v.wd) < 0, left = (14 * 60) - (v.h * 60 + v.m);
    if (S.prod && S.prod.own) return '<p class="ps-due" id="psDue"><span>Lieferung voraussichtlich</span><b>' + esc(day.replace(/\.$/, "")) + "</b><small>bei Bestellung heute – " + (S.prod.cap ? "die Caps werden mit deinem Logo eigens für dich bestickt." : S.prod.bic ? "die Artikel werden mit deinem Logo eigens für dich gefertigt." : "die Feuerzeuge werden mit deinem Logo eigens für dich gefertigt.") + " Die Zustellung kann sich durch den Paketdienst verschieben.</small></p>";
    // ruhig statt Countdown (06.11.2026): Liefertag groß, Bestellschluss nur als kleine Zeile
    // Bestellschluss wie bei Print.com (Wunsch Simon 07.11.2026): Der Liefertag gilt bei Upload und Bestellung bis 14:00 am nächsten Produktionstag –
    // heute vor 14 Uhr (Mo–Fr), sonst am nächsten Werktag (Fr nach 14 Uhr und am Wochenende: Montag)
    /* Bestellschluss aus derselben Quelle wie im Warenkorb (dueCut); fehlt er, Satz ohne Uhrzeit statt „bis . Die Zustellung …“ (Komplett-Check 18.12.2026) */
    var cut = String(dueCut() || "").trim(), cutOk = /\d/.test(cut) && cut.replace(/[\s,:0-9]|Uhr/g, "").length > 0;
    return '<p class="ps-due" id="psDue"><span>Lieferung voraussichtlich</span><b>' + esc(day.replace(/\.$/, "")) + "</b><small>" + (cutOk ? "bei Upload und Bestellung bis <strong>" + esc(cut) + "</strong>. " : "") + "Die Zustellung kann sich durch den Paketdienst um einen Werktag verschieben.</small></p>"; }
  setInterval(function () { var e = document.getElementById("psDue"); if (e && !document.hidden) { var t = document.createElement("div"); t.innerHTML = dueHtml(); if (t.firstChild) e.innerHTML = t.firstChild.innerHTML; } }, 30000);
  function socialHtml() { var n = +S.liveSame || 0, w = +S.liveWeek || 0, t = S.prod ? S.prod.title : ""; if (!t) return "";
    var a = n >= 1 ? "👀 Gerade " + (n === 1 ? "sieht sich noch 1 weitere Person" : "sehen sich noch " + n + " weitere Personen") + " " + esc(t) + " an" : "", b = w >= 3 ? "Diese Woche " + w + "× bestellt" : "";
    return a || b ? '<p class="ps-social">' + [a, b].filter(Boolean).join(" · ") + "</p>" : ""; }
  function trustHtml() { return '<ul class="ps-trust"><li>Versand in ganz Österreich gratis – kein Aufpreis an der Kasse</li><li>Datencheck inklusive</li><li>Persönlich erreichbar – aus dem Montafon</li></ul>' +
    '<div class="ps-remrow"><button type="button" class="ps-remb" data-act="remember" title="Angebot mit Preis und Link per Mail schicken"><span aria-hidden="true">📩</span> Per Mail senden</button><button type="button" class="ps-remb" data-act="cfglink" title="Link zu dieser Konfiguration kopieren"><span aria-hidden="true">🔗</span> Link kopieren</button></div>'; }
  function rememberPop() { var exit = false;
    var p = S.prod, pr = S.price; if (!p) return; var co = S.ctype === "company", priceTxt = pr ? eur(co ? pr.net : pr.gross) + (co ? " netto" : " inkl. USt") : "", link = ""; try { link = cfgLink(p.key, cfgPack()); } catch (e) {}
    var labels = (pr && pr.labels ? pr.labels : []).map(function (l) { return l[0] + ": " + l[1]; }), me = S.me || {}, cu = S.customer || {}, back = document.activeElement;
    var m = document.createElement("div"); m.className = "ps-pop"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Angebot per Mail");
    m.innerHTML = '<div class="ps-pop-c ps-brief"><div class="ps-pop-b"><span class="ps-pop-k">' + (exit ? "Noch am Vergleichen?" : "Angebot merken") + '</span><h3>' + (exit ? "Nimm dein Angebot mit" : "Angebot per Mail schicken") + '</h3><p>Du bekommst deine Konfiguration mit Preis und einem Link, mit dem du sie jederzeit wieder öffnen und bestellen kannst.' + (exit ? " Versand in Österreich und Datencheck sind schon inklusive." : "") + '</p>' +
      '<div class="ps-brief-cfg"><b>' + esc(p.title) + " · " + totalCopies().toLocaleString(NLOC) + "\u00a0" + U() + "</b>" + (priceTxt ? "<span>" + esc(priceTxt) + " · Versand inklusive</span>" : "") + "</div>" +
      '<label class="ps-bf"><span>E-Mail *</span><input id="rmMail" type="email" autocomplete="email" value="' + esc(cu.email || me.email || "") + '"></label>' +
      '<label class="ps-cb"><input type="checkbox" id="rmRem"><span>Erinnere mich morgen einmal daran (optional)</span></label>' +
      '<input type="text" id="rmHp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px">' +
      '<p class="pd-muted" style="font-size:12.5px">Wir verwenden deine Adresse nur für diese Mail' + " (und die eine Erinnerung, falls gewählt) – kein Newsletter. " + '<a href="/datenschutz" target="_blank" rel="noopener">Datenschutz</a></p>' +
      '<p class="ps-err" id="rmErr" hidden></p><div class="ps-pop-a"><button type="button" class="ps-btn primary" id="rmSend">Angebot schicken</button><button type="button" class="ps-btn" id="rmCopy">🔗 Link kopieren</button></div><p class="pd-muted" style="font-size:12.5px">Den Link kannst du auch einfach weiterschicken – jeder öffnet damit genau diese Konfiguration mit aktuellem Preis.</p></div>' +
      '<button type="button" class="ps-pop-x" data-popx="1" aria-label="Schließen">×</button></div>';
    var q = function (id) { return m.querySelector("#" + id); }, err = function (t) { var e = q("rmErr"); e.textContent = t || ""; e.hidden = !t; };
    var close = function () { m.remove(); document.removeEventListener("keydown", k0); if (back && back.focus) back.focus(); }, k0 = function (e) { if (e.key === "Escape") close(); };
    m.addEventListener("click", function (e) { if (e.target === m || e.target.closest("[data-popx]")) close(); });
    q("rmCopy").addEventListener("click", function () { var b = this; copyText(link).then(function () { b.textContent = "✓ Link kopiert"; toast("Link kopiert – du kannst ihn weiterschicken"); }, function () { window.prompt("Link kopieren:", link); }); });
    q("rmSend").addEventListener("click", function () { var b = this, mail = q("rmMail").value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { err("Bitte eine gültige E-Mail-Adresse angeben."); return; }
      err(""); b.disabled = true; b.textContent = "Wird gesendet …";
      api("/print/api/remember", { email: mail, remind: q("rmRem").checked, title: p.title, copies: totalCopies(), price: priceTxt, link: link, labels: labels, country: (S.customer && S.customer.country) || S.country || "AT", website: q("rmHp").value }).then(function (j) {
        if (!j.ok) { b.disabled = false; b.textContent = "Angebot schicken"; err(j.error || "Konnte nicht gesendet werden."); return; }
        m.querySelector(".ps-pop-b").innerHTML = '<span class="ps-pop-k">Angebot merken</span><h3>Ist unterwegs ✉️</h3><p>Schau in dein Postfach (' + esc(mail) + "). Mit dem Link öffnest du deine Konfiguration jederzeit wieder.</p>" + '<div class="ps-pop-a"><button type="button" class="ps-btn primary" data-popx="1">Weiter</button></div>';
      }).catch(function () { b.disabled = false; b.textContent = "Angebot schicken"; err("Keine Verbindung – bitte erneut versuchen."); }); });
    document.body.appendChild(m); document.addEventListener("keydown", k0); setTimeout(function () { q("rmMail").focus(); }, 30);
  }
  /* QR-Code vom Gratis-Generator wartet auf den Designer → einmal kurz erklären, wie er auf die Drucksache kommt */
  setTimeout(function () { try { if (sessionStorage.getItem("psQrPrefill") && !sessionStorage.getItem("psQrHint")) { sessionStorage.setItem("psQrHint", "1"); toast("Dein QR-Code ist bereit: Ausführung wählen und „Online gestalten“ – er wird automatisch eingefügt."); } } catch (e) {} }, 1500);
  /* 6: Chat-Hinweis 60 s nach dem Öffnen – überall im Druckshop, Zeit läuft auch bei Schritt- oder Tabwechsel weiter (Wunsch Simon 03.11.2026);
     einmal je Besuch; ist der Tab gerade im Hintergrund, erscheint er beim Zurückkommen */
  var chatNudgeAt = Date.now() + 60000; try { var cs0 = +sessionStorage.getItem("psChatStart"); if (cs0 > 0) chatNudgeAt = cs0 + 60000; else sessionStorage.setItem("psChatStart", String(Date.now())); } catch (x) {}   // Zeit zählt über Seitenwechsel im Shop hinweg
  var chatNudgeT = setInterval(function () {
    if (Date.now() < chatNudgeAt || document.hidden) return;
    var cb = document.querySelector(".fscc-b"); if (!cb) return;   // Chat-Knopf noch nicht geladen → weiter warten
    if (document.querySelector(".fscc-panel.open, .ps-pop") || /(^|\s)(pd-open|tx-open|ps-studio-open)(\s|$)/.test(document.body.className)) { chatNudgeAt = Date.now() + 15000; return; }   // Chat, Fenster oder Designer offen → später (verdeckte im Designer am Handy die Vorlagen)
    clearInterval(chatNudgeT); try { if (sessionStorage.getItem("psChatNudge")) return; sessionStorage.setItem("psChatNudge", "1"); } catch (x) {}
    var n = document.createElement("button"); n.type = "button"; n.className = "ps-chatnudge";
    n.innerHTML = (S.prod && S.step === 2 ? "Unsicher bei Papier oder Format?" : S.prod ? "Fragen zu deiner Bestellung?" : "Suchst du etwas Bestimmtes?") + " <b>Frag mich einfach</b> 💬<span aria-hidden=\"true\">×</span>";
    n.addEventListener("click", function (e) { n.remove(); if (e.target.tagName !== "SPAN") cb.click(); }); document.body.appendChild(n); setTimeout(function () { if (n.parentNode) n.remove(); }, 20000);
  }, 2000);
  /* Produktpunkte auf den Weihnachts-Aktionsbildern (nur Computer): Bild ist per object-fit:cover beschnitten → Prozent des Originalbilds auf den sichtbaren Ausschnitt umrechnen;
     Punkte außerhalb des Ausschnitts oder unter dem Text-Kasten werden ausgeblendet */
  function xmHotspots() {
    var desk = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 900px)").matches;
    [].forEach.call(document.querySelectorAll(".xm-hsl"), function (L) {
      var box = L.parentNode, cw = box.clientWidth, ch = box.clientHeight, r = parseFloat(L.getAttribute("data-ratio")) || 2, px = (parseFloat(L.getAttribute("data-px")) || 50) / 100;
      if (!desk || !cw || !ch) { L.hidden = true; return; } L.hidden = false;
      var py = (L.hasAttribute("data-py") ? parseFloat(L.getAttribute("data-py")) : 50) / 100;
      var sc = Math.max(cw / r, ch) , dw = sc * r, dh = sc, ox = (cw - dw) * px, oy = (ch - dh) * py;
      var im0 = box.querySelector(".im img"), ib = im0 && im0.getBoundingClientRect(), bb = box.getBoundingClientRect();   // Slider breit: Bild in voller Höhe rechts, nicht beschnitten
      if (ib && ib.width && ib.width < cw - 1) { dh = ib.height; dw = ib.width; ox = ib.left - bb.left; oy = ib.top - bb.top; }
      var tb = box.querySelector(".xm-hero-t, .xm-band-t, .ps-xteaser .tx"), br = box.getBoundingClientRect(), tr = tb ? tb.getBoundingClientRect() : null;
      [].forEach.call(L.querySelectorAll(".xm-hs"), function (a) {
        var x = ox + dw * (+a.getAttribute("data-x")) / 100, y = oy + dh * (+a.getAttribute("data-y")) / 100;
        var under = tr && x + br.left > tr.left - 16 && x + br.left < tr.right + 16 && y + br.top > tr.top - 16 && y + br.top < tr.bottom + 16;
        var off = x < 14 || y < 14 || x > cw - 14 || y > ch - 14 || under; a.hidden = off; if (off) return;
        a.style.left = x + "px"; a.style.top = y + "px"; a.classList.toggle("up", y > ch * 0.55); a.classList.toggle("lft", x > cw * 0.7);
      });
    });
  }
  window.addEventListener("resize", function () { clearTimeout(xmHotspots.t); xmHotspots.t = setTimeout(xmHotspots, 120); });
  function priceHtml(compact) {
    if (!S.prod) return "";
    var p = S.price, co = S.ctype === "company", n = (p && p.copies) || totalCopies();
    var what = '<p class="what">' + esc(S.prod.title) + " · " + (+n || 0).toLocaleString(NLOC) + "\u00a0" + U() + "" + (isCustom() && sizeOf() ? " · " + esc(S.custom.w + " × " + S.custom.h + " " + S.prod.custom.unit) : labelOf("size") ? " · " + esc(labelOf("size")) : "") + "</p>";
    if (S.mot.n > 1 && motOk()) { var ms = S.mot.split, eq = ms.every(function (v) { return +v === +ms[0]; }); what += '<p class="what ps-pmot">' + S.mot.n + " Motive " + (eq ? "à " + (+ms[0]).toLocaleString(NLOC) + "\u00a0" + U() + "" : "(" + ms.map(function (v) { return (+v).toLocaleString(NLOC); }).join(" / ") + " Stk.)") + "</p>"; }
    what += wishHtml();
    if (S.priceErr && !S.priceBusy) return what + '<p class="err">' + esc(S.priceErr) + "</p>" + (/höchstens/.test(S.priceErr) ? longerHtml() : "") + altsHtml();
    if (!p) return what + '<p class="note"><span class="ps-spin"></span> Preis wird berechnet …</p>';
    var main = co ? p.net : p.gross;
    // Rabatt durch die Mindestmarge begrenzt (Wunsch Simon 04.11.2026): ehrlich „bester Preis“ anschreiben statt einen Prozentsatz, der nicht greift
    /* nur wo wir wirklich unter den Mitbewerbern liegen (best) „Bester Preis“ – sonst ehrlich: Rabatt greift wegen Mindestpreis nicht (Simon 12.11.2026) */
    if (p.bonus) what += p.bonus.capped ? '<p class="ps-bonus-tag best">★ ' + (p.bonus.best === false ? esc(p.bonus.tier || "Rabatt") + (p.bonus.saved > 0 ? " gilt hier nur teilweise" : " gilt für diesen Artikel nicht") + " – der Preis ist bereits knapp kalkuliert (Mindestpreis)" : "Bester Preis – derzeit kein " + (p.bonus.saved > 0 ? "höherer " : "") + "Rabatt möglich") + (p.bonus.saved > 0 ? " · du sparst " + eur(co ? p.bonus.saved : p.bonus.saved * (1 + (p.rate || 0) / 100)) : "") + "</p>"
      : '<p class="ps-bonus-tag">★ ' + esc(p.bonus.tier || "Rabatt") + " (" + String(p.bonus.pct).replace(".", ",") + " %) · du sparst " + eur(co ? p.bonus.saved : p.bonus.saved * (1 + (p.rate || 0) / 100)) + "</p>";
    var u = unitOf();
    if (u && u.div > 0) return what + '<div class="sum' + (S.priceBusy ? " loading" : "") + '">' + eur(main / u.div) + '<small>pro ' + u.label + " · " + (co ? "exkl. USt" : "inkl. USt") + "</small></div>" +
      '<div class="sum2 ps-tot">Gesamt ' + eur(main) + "<small>" + (u.piece ? (+n).toLocaleString(NLOC) + "\u00a0" + U() + "" : (+n > 1 ? (+n).toLocaleString(NLOC) + "\u00a0" + U() + " · " : "") + String(Math.round(u.div * 100) / 100).replace(".", ",") + " " + u.unit) + (co && p.rate ? " · " + eur(p.gross) + " inkl. USt" : "") + "</small></div>" +
      '<p class="note">' + (p.taxCase === "eu3" ? taxNote(p, co) : co ? "netto zzgl. " + p.rate + " % USt" : "inkl. " + p.rate + " % USt") + " · " + shipNote() + "</p>" + cmpHtml(p) + (compact ? tierHintHtml() : tierHintHtml() + dueHtml() + "<!--CTA-->" + '<details class="ps-pmore"><summary>Preisdetails, Tipps &amp; Teilen</summary>' + socialHtml() + trustHtml()) +
      (compact ? "" : '<dl><dt>Preis je ' + u.label + "</dt><dd>" + eur(main / u.div) + "</dd>" + (+n > 1 && !u.piece ? "<dt>" + (U() === "m" ? "Meterpreis" : "Stückpreis") + "</dt><dd>" + eur(main / n) + "</dd>" : "") + "<dt>Datencheck</dt><dd>automatisch gratis</dd><dt>Versand (" + curCountry() + ")</dt><dd>inklusive</dd>" + (p.deliveryDate ? "<dt>Lieferung voraussichtlich</dt><dd>" + esc(deDate(p.deliveryDate)) + "</dd>" : "") + "</dl>" + (p.deliveryDate ? '<p class="ps-dnote">Zustellung durch den Paketdienst – in Einzelfällen auch erst am darauffolgenden Werktag.</p>' : "") + "</details>") +
      (p.taxNote && p.taxCase !== "eu3" ? '<p class="note">' + esc(p.taxNote) + "</p>" : "");
    return what + '<div class="sum' + (S.priceBusy ? " loading" : "") + '">' + eur(main) + '<small>' + (co ? "exkl. USt" : "inkl. USt") + "</small></div>" +
      (p.rate ? '<div class="sum2">' + eur(co ? p.gross : p.net) + "<small>" + (co ? "inkl. USt" : "exkl. USt") + "</small></div>" : "") +
      '<p class="note">' + taxNote(p, co) + " · " + shipNote() + "</p>" + cmpHtml(p) + (compact ? tierHintHtml() : tierHintHtml() + dueHtml() + "<!--CTA-->" + '<details class="ps-pmore"><summary>Preisdetails, Tipps &amp; Teilen</summary>' + socialHtml() + trustHtml()) +
      (compact ? "" : '<dl><dt>' + (U() === "m" ? "Meterpreis" : "Stückpreis") + '</dt><dd>' + eur(main / (n || 1)) + "</dd><dt>Datencheck</dt><dd>automatisch gratis</dd><dt>Versand (" + curCountry() + ")</dt><dd>inklusive</dd>" + (p.deliveryDate ? "<dt>Lieferung voraussichtlich</dt><dd>" + esc(deDate(p.deliveryDate)) + "</dd>" : "") + "</dl>" + (p.deliveryDate ? '<p class="ps-dnote">Zustellung durch den Paketdienst – in Einzelfällen auch erst am darauffolgenden Werktag.</p>' : "") + "</details>") +
      (p.taxNote && p.taxCase !== "eu3" ? '<p class="note">' + esc(p.taxNote) + "</p>" : "");
  }
  /* Preisvergleich mit Mitbewerbern (Simon 09.12.2026): nur wenn der Server für genau diese Ausführung + Menge Vergleichspreise kennt und wir überall günstiger sind (p.cmp);
     Vergleich immer brutto inkl. Versand – auch in der Firmenansicht */
  function cmpHtml(p) {
    var c = p && p.cmp; if (!c || !c.p || !c.p.length || S.priceBusy) return "";
    var d = String(c.at || "").split("-"), st = d.length === 3 ? +d[2] + "." + +d[1] + "." + d[0] : "";
    return '<div class="ps-cmp"><b>✓ Günstiger als die Großen</b><span>Gleiche Ausführung &amp; Menge, brutto inkl. Versand nach Österreich:</span><ul>' +
      c.p.map(function (x) { return "<li>" + esc(x.n) + " <s>" + eur(x.g) + "</s></li>"; }).join("") + '<li class="me">FS Creative <b>' + eur(p.gross) + "</b></li></ul>" +
      "<small>Mitbewerberpreise vom " + esc(st) + ', normale Produkte, Standard-Produktion. <a href="/print/flyeralarm-alternative" target="_blank" rel="noopener">Mehr Vergleiche</a></small></div>';
  }
  // Persönlicher Anbieter (Wunsch Simon 06.11.2026): Foto, „Simon aus Gaschurn“, direkter Kontakt – regional statt allgemeiner Qualitätsversprechen
  function meHtml() {
    return '<div class="ps-me"><img src="/logos/simon-avatar.jpg" alt="Simon Felder" width="56" height="56" loading="lazy" decoding="async"><div><b>Simon aus Gaschurn</b>' +
      "<span>Dein Druckshop aus dem Montafon – bei Fragen zu Datei, Papier oder Termin bin ich persönlich für dich da.</span>" +
      '<span class="ps-me-c"><a href="mailto:simon@fs-creative.at">simon@fs-creative.at</a></span></div></div>' +
      '<div class="ps-proj"><b>Echte Druckprojekte aus der Region</b><div>' + PROJ.map(function (x, i) { return '<a href="/print/projekte/' + x[0] + '.jpg" data-proj="' + i + '" title="' + esc(x[2]) + '"><img src="/print/projekte/' + x[0] + '-k.jpg" alt="' + esc(x[1]) + '" width="96" height="96" loading="lazy" decoding="async"></a>'; }).join("") + "</div></div>";
  }
  // Fotos echter Aufträge (print/projekte/<name>.jpg + -k.jpg Vorschau): Datei, Alt-Text, kurzer Titel
  var PROJ = [
    ["torteria", "Wickelfalz-Flyer und Tischaufsteller in Braun für das Café La Torteria in Gaschurn, aufgeklappt auf einem Holztisch", "Flyer & Tischaufsteller – Café La Torteria, Gaschurn"],
    ["aquarena", "Hochglanz-Speisekarten und gefalzte Tischaufsteller für das Aquarena Après-Ski-Restaurant mit Burger-Motiv und QR-Code", "Speisekarten & Aufsteller – Aquarena"],
    ["casamia", "Gutschein, Visitenkarten, Stempelkarte und Stempel für die Pizzeria Casa Mia in Tschagguns", "Gutscheine, Visitenkarten & Stempel – Casa Mia, Tschagguns"],
    ["gapa", "Zwei Ausgaben der Gemeindezeitung GaPa-Zitig Juni 2026 mit Bergsee-Titelbild, geheftete Broschüre", "Gemeindezeitung GaPa-Zitig"],
    ["esszimmer", "Blaue Trinkflasche mit weißem Esszimmer-Logo und EZ-Muster bedruckt", "Trinkflasche mit Logo – Esszimmer"]
  ];
  // Frankreich + Tschechien (Simon 16.12.2026): nur Firmen mit UID des Landes, Preise netto ohne USt (innergemeinschaftliches Dreiecksgeschäft – Steuerschuld beim Empfänger), nur Vorkasse
  // Shop mit mehreren Lieferländern (englisch: IE, MT, CY, Simon 17.12.2026): gewähltes Land, sonst das erste
  function curCountry() { if (FRS) { var c0 = S.customer.country || S.country; return LG.ccs && LG.ccs.indexOf(c0) > -1 ? c0 : LG.cc; } return S.customer.country || S.country || "AT"; }
  function isFR() { return curCountry() === "FR"; }
  function isAbroad() { return curCountry() !== "AT"; }
  var vatPre = function (cc) { return cc === "GR" ? "EL" : cc; };   // Griechenland: UID beginnt mit EL
  function zipRx(cc) { return cc === "CZ" || cc === "SK" || cc === "GR" ? /^\d{3} ?\d{2}$/ : cc === "DE" || cc === "FR" || cc === "EE" || cc === "IT" || cc === "ES" || cc === "FI" || cc === "HR" ? /^\d{5}$/ : cc === "PL" ? /^\d{2}-?\d{3}$/ : cc === "PT" ? /^\d{4}-?\d{3}$/ : cc === "SE" ? /^\d{3} ?\d{2}$/ :
    cc === "RO" ? /^\d{6}$/ : cc === "LV" ? /^(LV-)?\d{4}$/i : cc === "LT" ? /^(LT-)?\d{5}$/i : cc === "LU" ? /^(L-)?\d{4}$/i : cc === "IE" ? /^[A-Z0-9]{3} ?[A-Z0-9]{4}$/i : cc === "MT" ? /^[A-Z]{3} ?\d{4}$/i : /^\d{4}$/; }
  function countryName(cc) { var l = (S.cat && S.cat.countries) || [], x = l.filter(function (y) { return y.code === cc; })[0]; return x ? x.name : { FR: "Frankreich", CZ: "Tschechien", EE: "Estland", IT: "Italien", ES: "Spanien", PL: "Polen", PT: "Portugal", SE: "Schweden", DK: "Dänemark",
    BE: "Belgien", FI: "Finnland", SK: "Slowakei", HU: "Ungarn", SI: "Slowenien", HR: "Kroatien", RO: "Rumänien", BG: "Bulgarien", GR: "Griechenland", LV: "Lettland", LT: "Litauen", IE: "Irland", MT: "Malta", CY: "Zypern", LU: "Luxemburg" }[cc] || "Österreich"; }
  // Estland, Italien (Simon 16.12.2026): wie CZ/FR – auch mit eigenem Sprach-Shop (/print/ee, /print/it)
  var UID_CC = { CZ: /^CZ\d{8,10}$/, FR: /^FR[0-9A-Z]{2}\d{9}$/, EE: /^EE\d{9}$/, IT: /^IT\d{11}$/, ES: /^ES[0-9A-Z]\d{7}[0-9A-Z]$/, PL: /^PL\d{10}$/, PT: /^PT\d{9}$/, SE: /^SE\d{12}$/, DK: /^DK\d{8}$/ };
  // ES/PL/PT/SE/DK im deutschen Shop (Simon 17.12.2026): Texte je Land [Hinweis UID-Feld, Beispiel, Toast Preise, Toast Bezahlung, Fehler UID] – deutsch, im Auslandsshop übersetzt das Wörterbuch
  var CC_DE = {
    ES: ["Pflicht für Lieferung nach Spanien (ES…) – wird automatisch in der EU-Datenbank VIES geprüft. Preise netto ohne USt, Bezahlung vorab online.", "z. B. ESB12345678", "Nach Spanien liefern wir nur an Firmen mit spanischer USt-ID (ES…) – Preise netto ohne USt.", "Nach Spanien liefern wir nur an Firmen mit spanischer USt-ID (ES…) – bezahlt wird vorab online.", "Lieferung nach Spanien nur für Firmen: bitte eine gültige spanische USt-ID (NIF-IVA) angeben, z. B. ESB12345678."],
    PL: ["Pflicht für Lieferung nach Polen (PL…) – wird automatisch in der EU-Datenbank VIES geprüft. Preise netto ohne USt, Bezahlung vorab online.", "z. B. PL1234567890", "Nach Polen liefern wir nur an Firmen mit polnischer USt-ID (PL…) – Preise netto ohne USt.", "Nach Polen liefern wir nur an Firmen mit polnischer USt-ID (PL…) – bezahlt wird vorab online.", "Lieferung nach Polen nur für Firmen: bitte eine gültige polnische USt-ID (NIP) angeben, z. B. PL1234567890."],
    PT: ["Pflicht für Lieferung nach Portugal (PT…) – wird automatisch in der EU-Datenbank VIES geprüft. Preise netto ohne USt, Bezahlung vorab online.", "z. B. PT123456789", "Nach Portugal liefern wir nur an Firmen mit portugiesischer USt-ID (PT…) – Preise netto ohne USt.", "Nach Portugal liefern wir nur an Firmen mit portugiesischer USt-ID (PT…) – bezahlt wird vorab online.", "Lieferung nach Portugal nur für Firmen: bitte eine gültige portugiesische USt-ID (NIF) angeben, z. B. PT123456789."],
    SE: ["Pflicht für Lieferung nach Schweden (SE…) – wird automatisch in der EU-Datenbank VIES geprüft. Preise netto ohne USt, Bezahlung vorab online.", "z. B. SE123456789001", "Nach Schweden liefern wir nur an Firmen mit schwedischer USt-ID (SE…) – Preise netto ohne USt.", "Nach Schweden liefern wir nur an Firmen mit schwedischer USt-ID (SE…) – bezahlt wird vorab online.", "Lieferung nach Schweden nur für Firmen: bitte eine gültige schwedische USt-ID (Momsregistreringsnummer) angeben, z. B. SE123456789001."],
    DK: ["Pflicht für Lieferung nach Dänemark (DK…) – wird automatisch in der EU-Datenbank VIES geprüft. Preise netto ohne USt, Bezahlung vorab online.", "z. B. DK12345678", "Nach Dänemark liefern wir nur an Firmen mit dänischer USt-ID (DK…) – Preise netto ohne USt.", "Nach Dänemark liefern wir nur an Firmen mit dänischer USt-ID (DK…) – bezahlt wird vorab online.", "Lieferung nach Dänemark nur für Firmen: bitte eine gültige dänische USt-ID (CVR/SE-Nummer) angeben, z. B. DK12345678."] };
  var COUNTRY_SHIP = { ES: "inkl. Versand nach Spanien", PL: "inkl. Versand nach Polen", PT: "inkl. Versand nach Portugal", SE: "inkl. Versand nach Schweden", DK: "inkl. Versand nach Dänemark" };
  /* zweite Welle (Simon 17.12.2026) im deutschen Shop: [„nach …“, Adjektiv, Bezeichnung der USt-ID, Beispiel] – gleicher Aufbau wie oben; Luxemburg nur über den deutschen Shop */
  [["BE", "nach Belgien", "belgischer", "BTW-nummer", "BE0123456789"], ["FI", "nach Finnland", "finnischer", "ALV-tunniste", "FI12345678"], ["SK", "in die Slowakei", "slowakischer", "IČ DPH", "SK1234567890"],
    ["HU", "nach Ungarn", "ungarischer", "közösségi adószám", "HU12345678"], ["SI", "nach Slowenien", "slowenischer", "ID za DDV", "SI12345678"], ["HR", "nach Kroatien", "kroatischer", "PDV ID", "HR12345678901"],
    ["RO", "nach Rumänien", "rumänischer", "cod de TVA", "RO12345678"], ["BG", "nach Bulgarien", "bulgarischer", "ДДС номер", "BG123456789"], ["GR", "nach Griechenland", "griechischer", "ΑΦΜ", "EL123456789"],
    ["LV", "nach Lettland", "lettischer", "PVN numurs", "LV12345678901"], ["LT", "nach Litauen", "litauischer", "PVM mokėtojo kodas", "LT123456789"], ["IE", "nach Irland", "irischer", "VAT number", "IE1234567T"],
    ["MT", "nach Malta", "maltesischer", "VAT number", "MT12345678"], ["CY", "nach Zypern", "zyprischer", "VAT number", "CY12345678X"], ["LU", "nach Luxemburg", "luxemburgischer", "numéro de TVA", "LU12345678"]].forEach(function (r) {
    var p = r[4].slice(0, 2), w = r[1].charAt(0).toUpperCase() + r[1].slice(1);
    CC_DE[r[0]] = ["Pflicht für Lieferung " + r[1] + " (" + p + "…) – wird automatisch in der EU-Datenbank VIES geprüft. Preise netto ohne USt, Bezahlung vorab online.", "z. B. " + r[4], w + " liefern wir nur an Firmen mit " + r[2] + " USt-ID (" + p + "…) – Preise netto ohne USt.",
      w + " liefern wir nur an Firmen mit " + r[2] + " USt-ID (" + p + "…) – bezahlt wird vorab online.", "Lieferung " + r[1] + " nur für Firmen: bitte eine gültige " + r[2].replace(/r$/, "") + " USt-ID (" + r[3] + ") angeben, z. B. " + r[4] + "."];
    COUNTRY_SHIP[r[0]] = "inkl. Versand " + r[1]; });
  ["BE", "FI", "SK", "HU", "SI", "HR", "RO", "BG", "LV", "LT", "IE", "MT", "CY", "LU", "GR"].forEach(function (cc) { if (!UID_CC[cc]) UID_CC[cc] = { BE: /^BE[01]\d{9}$/, FI: /^FI\d{8}$/, SK: /^SK\d{10}$/, HU: /^HU\d{8}$/, SI: /^SI\d{8}$/, HR: /^HR\d{11}$/, RO: /^RO\d{2,10}$/, BG: /^BG\d{9,10}$/, LV: /^LV\d{11}$/, LT: /^LT(\d{9}|\d{12})$/,
    IE: /^IE\d[0-9A-Z+*]\d{5}[A-Z]{1,2}$/, MT: /^MT\d{8}$/, CY: /^CY\d{8}[A-Z]$/, LU: /^LU\d{8}$/, GR: /^EL\d{9}$/ }[cc]; });
  function shipNote() { return LANG === "fr" ? "Livraison en France incluse" : LANG === "cs" ? "Doprava do ČR v ceně" : LANG === "et" ? "Tarne Eestisse hinnas" : LANG === "it" ? "Spedizione in Italia inclusa" : LG && LG.shipCc && LG.shipCc[curCountry()] ? LG.shipCc[curCountry()] : LG && LG.ship ? LG.ship : isFR() ? "inkl. Versand nach Frankreich" : curCountry() === "CZ" ? "inkl. Versand nach Tschechien" : curCountry() === "EE" ? "inkl. Versand nach Estland" : curCountry() === "IT" ? "inkl. Versand nach Italien" : COUNTRY_SHIP[curCountry()] || "inkl. Versand innerhalb Österreichs"; }
  function taxNote(p, co) { if (p && p.taxCase === "eu3") return LANG === "fr" ? "HT – opération triangulaire intracommunautaire : TVA autoliquidée par le destinataire" : LANG === "cs" ? "bez DPH – třístranný obchod: daň odvede příjemce plnění" : LANG === "et" ? "ilma KM-ta – ühendusesisene kolmnurktehing: käibemaksu tasub soetaja" : LANG === "it" ? "IVA esclusa – operazione triangolare intracomunitaria: inversione contabile a carico del destinatario" : LG && LG.tax ? LG.tax : "netto, ohne USt (Dreiecksgeschäft – die Steuer schuldet der Empfänger in " + countryName(curCountry()) + ")"; return co ? "netto zzgl. " + p.rate + " % USt" + (p.rate ? " (" + eur(p.gross) + " brutto)" : "") : "inkl. " + p.rate + " % USt"; }
  function whoHtml() {
    // Shop mit mehreren Lieferländern (englisch: IE, MT, CY): nur die Länderwahl (Preise je Land), sonst im Ausland nichts (nur Firmen, Land fest)
    if (FRS) return LG.ccs && S.cat.countries.length > 1 ? '<div class="ps-pwho"><select class="ps-sel" data-country aria-label="' + (LANG === "en" ? "Delivery country" : "Lieferland") + '">' + S.cat.countries.map(function (c) { return '<option value="' + c.code + '"' + (curCountry() === c.code ? " selected" : "") + ">" + (LANG === "en" ? "Delivery to " : "Lieferung nach ") + esc(c.name) + "</option>"; }).join("") + "</select></div>" : "";
    return '<div class="ps-pwho"><div class="ps-seg" role="group" aria-label="Preise anzeigen für"><button type="button" data-ctype="private" aria-pressed="' + (S.ctype === "private") + '">Privat</button><button type="button" data-ctype="company" aria-pressed="' + (S.ctype === "company") + '">Firma</button></div>' +
      (S.cat.countries.length > 1 ? '<select class="ps-sel" data-country aria-label="Lieferland">' + S.cat.countries.map(function (c) { return '<option value="' + c.code + '"' + ((S.customer.country || "AT") === c.code ? " selected" : "") + ">Lieferung nach " + esc(c.name) + "</option>"; }).join("") + "</select>" : "") + "</div>";
  }
  function renderPrice() {
    var b = document.getElementById("psPrice"), cta = S.step === 2 ? '<button type="button" class="ps-btn primary ps-pcta" data-act="next2"' + (S.price && !S.priceBusy ? "" : " disabled") + ">" + (isLogo() ? "Weiter zum Logo" : blankProd() ? "Weiter" : "Weiter zur Gestaltung") + " →</button>" :
       S.step === 3 && S.file && !blk(S.file) ?'<button type="button" class="ps-btn primary ps-pcta" data-act="next3">' + (S.mot.n > 1 && motOk() ? "Weiter" : "In den Warenkorb") + " →</button>" : "";
    // Reihenfolge (06.11.2026): Preis → Liefertag → Weiter → Privat/Firma; alles Weitere aufklappbar
    var ph = priceHtml(false), hasSlot = ph.indexOf("<!--CTA-->") > -1;
    adminProbe(); if (S.step === 2 && S.isAdmin && S.prod && !isLogo() && kind() !== "textile") cta += '<button type="button" class="ps-btn ps-adm-add" data-act="cartnofile"' + (S.price && !S.priceBusy ? "" : " disabled") + '>+ In den Warenkorb</button>';
    if (b && S.step < 4 && !S.view) b.innerHTML = '<h3>Dein Preis</h3>' + (hasSlot ? ph.replace("<!--CTA-->", cta + (S.step === 2 ? whoHtml() : "")) : ph + cta + (S.step === 2 ? whoHtml() : "")) + meHtml();
    var m = document.getElementById("psMbar"); if (m && S.prod && (S.step === 2 || S.step === 3) && m.querySelector("button.mp")) { var p = S.price; var szl = labelOf("size").replace(/\s+-\s+.*$/, ""), sm = totalCopies().toLocaleString(NLOC) + "\u00a0" + U() + "" + (szl ? " · " + szl : "");
      var u0 = p && unitOf(); if (u0 && u0.div > 0) sm = eur((S.ctype === "company" ? p.net : p.gross) / u0.div) + "/" + u0.unit + " · " + sm;
      m.querySelector(".mp").innerHTML = p ? "<b>" + eur(S.ctype === "company" ? p.net : p.gross) + ' <i class="up" aria-hidden="true">⌃</i></b><small>' + esc(sm) + " · " + (S.ctype === "company" ? "netto" : "inkl. USt") + " · inkl. Versand</small>" : '<small>' + (S.priceErr ? esc(S.priceErr) : "Preis wird berechnet …") + "</small>"; }
    var nx = document.getElementById("psNext2"); if (nx) nx.disabled = !S.price || S.priceBusy;
    var tt = document.getElementById("psTexTotal"); if (tt) tt.textContent = totalCopies().toLocaleString(NLOC) + "\u00a0Stk.";
  }

  // Mobil: Preisdetails als Bottom-Sheet (Inhalt = Preisbox)
  function openSheet() {
    var src = document.getElementById("psPrice"); if (!src || !src.innerHTML) return; closeSheet();
    var sh = document.createElement("div"); sh.className = "ps-sheet"; sh.id = "psSheet";
    sh.innerHTML = '<div class="ps-sheet-bg" data-act="psheetx"></div><div class="ps-sheet-c" role="dialog" aria-modal="true" aria-label="Preisdetails"><span class="ps-sheet-grip" aria-hidden="true"></span><button type="button" class="ps-sheet-x" data-act="psheetx" aria-label="Schließen">×</button><div class="ps-price in-sheet">' + src.innerHTML + "</div></div>";
    root.appendChild(sh); document.documentElement.classList.add("ps-noscroll"); var x = sh.querySelector(".ps-sheet-x"); if (x) x.focus();
  }
  function closeSheet() { var s0 = document.getElementById("psSheet"); if (s0) s0.remove(); document.documentElement.classList.remove("ps-noscroll"); }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.getElementById("psSheet")) closeSheet(); });
  // Mobil: mitlaufende Abschnitts-Navigation in Schritt 2 (Format · Material · Optionen · Auflage)
  function secNav() {
    if (S.step !== 2 || S.view || window.innerWidth > 900) return;
    var panel = root.querySelector(".ps-panel"); if (!panel) return;
    var secs = [].slice.call(panel.querySelectorAll(".ps-sec")).filter(function (x) { return !x.classList.contains("ps-pre") && x.querySelector("h3"); }); if (secs.length < 2) return;
    var nav = document.createElement("nav"); nav.className = "ps-secnav"; nav.setAttribute("aria-label", "Abschnitte");
    nav.innerHTML = secs.map(function (x, i) { x.id = "psSec" + i; var t = (x.querySelector("h3").firstChild || {}).textContent || ""; return '<button type="button" data-sec="psSec' + i + '">' + esc(t.replace(/\s*·.*$/, "").trim()) + "</button>"; }).join("") + '<button type="button" data-sec="psPrice" class="pr">Preis</button>';
    secs[0].parentNode.insertBefore(nav, secs[0].previousElementSibling && secs[0].previousElementSibling.classList.contains("ps-pre") ? secs[0].previousElementSibling : secs[0]);
    secSpy();
  }
  function secSpy() {
    var nav = root.querySelector(".ps-secnav"); if (!nav) return; var off = (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--nav-h"), 10) || 64) + nav.offsetHeight + 16, cur = null;
    [].slice.call(nav.querySelectorAll("[data-sec]")).forEach(function (b) { var el = document.getElementById(b.getAttribute("data-sec")); if (el && el.getBoundingClientRect().top - off < 4) cur = b; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = nav.querySelector(".pr");
    nav.querySelectorAll("[data-sec]").forEach(function (b) { b.classList.toggle("on", b === cur); });
    if (cur && cur !== nav.__cur) { nav.__cur = cur; var r = cur.getBoundingClientRect(), nr = nav.getBoundingClientRect(); if (r.left < nr.left || r.right > nr.right) nav.scrollTo({ left: cur.offsetLeft - 16, behavior: "smooth" }); }
  }
  var secRaf = 0, lastY = 0; window.addEventListener("scroll", function () { if (!secRaf) secRaf = requestAnimationFrame(function () { secRaf = 0; secSpy();
    // Mobil: untere Navigation beim Runterscrollen ausblenden, beim Hochscrollen (und am Seitenende) wieder zeigen – mehr Platz für den Inhalt
    var y = window.scrollY, end = window.innerHeight + y >= document.documentElement.scrollHeight - 40;
    if (y > lastY + 6 && y > 140 && !end) document.body.classList.add("bn-hide"); else if (y < lastY - 6 || y < 140 || end) document.body.classList.remove("bn-hide");
    lastY = y; }); }, { passive: true });
  root.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-sec]"); if (!b) return; var el = document.getElementById(b.getAttribute("data-sec")), nav = root.querySelector(".ps-secnav"); if (!el) return;
    var off = (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--nav-h"), 10) || 64) + (nav ? nav.offsetHeight : 0) + 10; window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: "smooth" }); });
  // ── Darstellung ──
  function stepsHtml() {
    return '<ol class="ps-steps" aria-label="Bestellschritte">' + STEPS.map(function (t, i) { var n = i + 1, cur = n === S.step, done = n < S.step; if ((n === 2 || n === 3) && !S.prod) done = false; if (n > 4 && !S.cart.length) done = false;
      return '<li class="' + (done ? "done" : "") + '"' + (cur ? ' aria-current="step"' : "") + '><button type="button" data-go="' + n + '"' + (done ? "" : " disabled") + '><span class="n">' + (done ? "✓" : n) + '</span><span class="t">' + t + "</span></button></li>"; }).join("") + "</ol>";
  }
  // Jede neue Seite (Start, Produkte, Kategorie, Produkt, Bestellschritt, Konto …) beginnt ganz oben – Optionen ändern lässt die Position, wo sie ist
  try { history.scrollRestoration = "manual"; } catch (e) {}   // Zurück-Taste: Browser stellt keine alte (falsche) Scrollposition wieder her
  var lastSig = null;
  function pageSig() { return [S.view || "", S.step, S.step === 1 ? S.page + "|" + (S.group || "") + "|" + (S.sub || "") + "|" + (S.theme || "") : "", S.step >= 2 && S.prod ? S.prod.key : "", S.step === 3 ? S.mode || "" : "", S.view === "konto" && S.acct ? S.acct.tab || "" : ""].join("|"); }
  function render() {
    frForce();
    var sig = pageSig(), jump = sig !== lastSig && !(lastSig === null && S.view === "xmas"); lastSig = sig; render0();   // Weihnachtsseite: serverseitig schon da – Scrollposition/Sprungmarke beim Übernehmen behalten
    if (jump) { try { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, 0); } }
  }
  function render0() {
    document.querySelectorAll("[data-nav]").forEach(function (a) { if (a.closest(".nav-links")) a.classList.toggle("active", !S.view && S.step === 1 && S.page === a.getAttribute("data-nav")); });
    var acl = document.querySelector(".nav-links [data-acct-link]"); if (acl) acl.classList.toggle("active", S.view === "konto");
    var xnl = document.querySelector(".nav-links [data-xnav]"); if (xnl) { xnl.classList.toggle("active", S.view === "xmas"); if (S.view === "xmas") xnl.setAttribute("aria-current", "page"); else xnl.removeAttribute("aria-current"); }
    if (S.view === "xmas" && XM_HTML) { root.innerHTML = XM_HTML; headUpdate(); try { document.title = document.title; } catch (e) {} xmHotspots(); return; }
    if (!S.view && S.step === 1 && S.page !== "produkte") { root.innerHTML = vHome(); headUpdate();   /* Startseite ohne Preise (Wunsch Simon) */ return; }
    var h = S.step > 1 && !(S.step === 4 && !S.cart.length && !S.view) ? stepsHtml() : "";   // leerer Warenkorb: keine Bestellschritte (verwirrt nur)
    if (S.view === "konto") { root.innerHTML = vAccount(); headUpdate(); if (document.getElementById("psBcard")) bcMount(); return; }
    if ((S.step === 2 || S.step === 3) && !S.prod) S.step = 1;
    if (S.step >= 5 && !S.cart.length) S.step = 4;
    fileTrack();
    if (S.step === 1) h += vProducts(); else if (S.step === 2) h += vOptions(); else if (S.step === 3) h += isLogo() ? '<div class="ps-layout">' + vLogos() + '<aside class="ps-price" id="psPrice" aria-live="polite"></aside></div>' : vDesign();   /* Textil/Werbeartikel: Preis rechts wie bei allen Produkten (Review 19.11.2026) */ else if (S.step === 4) h += vCart(); else if (S.step === 5) h += vAddress(); else h += vCheckout();
    root.innerHTML = h; headUpdate(); document.documentElement.classList.remove("ps-noscroll");
    var dc = root.querySelector(".ps-dimc.on"); if (dc) { var dp = dc.parentNode; dp.scrollLeft += dc.getBoundingClientRect().left - dp.getBoundingClientRect().left - 12; } if (S.step === 1 && !S.view) fromObserve(); if (S.step === 3 && S.file && !isLogo()) { setTimeout(pfvRender, 0); setTimeout(studioPaint, 0); } if (S.step === 5) setTimeout(pwMeter, 0); document.documentElement.classList.toggle("ps-stu-open", !!(S.step === 3 && S.file && !isLogo() && root.querySelector(".ps-stu"))); if (S.step === 3) setTimeout(pmkPaint, 0); if (S.step === 2) setTimeout(urScroll, 0);
    if ((S.step === 5 || S.step === 6) && S.cart.length && !S.view) {   // Mobil: Summe + nächster Schritt immer griffbereit
      var t5 = cartTotals(), co5 = S.ctype === "company", m5 = document.createElement("div"); m5.className = "ps-mbar"; m5.id = "psMbar";
      m5.innerHTML = '<div class="mp"><b>' + eur(co5 ? t5.net : t5.gross) + "</b><small>" + (co5 ? "netto" : "inkl. USt") + " · inkl. Versand</small></div>" + (S.step === 5 ? '<button type="button" class="ps-btn primary small" data-act="next4">Weiter zur Kasse</button>' : '<button type="button" class="ps-btn primary small" data-act="toorder">Bestellen ↓</button>'); root.appendChild(m5); }
    if (S.step === 4 && S.cart.length && !S.view) { var t4 = cartTotals(), co4 = S.ctype === "company", m4 = document.createElement("div"); m4.className = "ps-mbar"; m4.id = "psMbar";
      m4.innerHTML = '<div class="mp"><b>' + eur(co4 ? t4.net : t4.gross) + "</b><small>" + S.cart.length + (S.cart.length === 1 ? " Position" : " Positionen") + " · " + (co4 ? "netto" : "inkl. USt") + ' · inkl. Versand</small></div><button type="button" class="ps-btn primary small" data-go="5">Weiter zur Lieferung</button>'; root.appendChild(m4); }
    if (S.step === 2 || S.step === 3) { var mb = document.createElement("div"); mb.className = "ps-mbar"; mb.id = "psMbar"; mb.innerHTML = '<button type="button" class="mp" data-act="psheet" aria-label="Preisdetails anzeigen"></button>' + (S.step === 2 ? '<button type="button" class="ps-btn primary small" data-act="next2">' + (isLogo() ? "Zum Logo" : blankProd() ? "Weiter" : "Zur Gestaltung") + "</button>" : S.step === 3 && S.file && !blk(S.file) ? '<button type="button" class="ps-btn primary small" data-act="next3">' + (S.mot.n > 1 && motOk() ? "Weiter" : "In den Warenkorb") + "</button>" : ""); root.appendChild(mb); renderPrice(); }
    if (S.step === 2) { renderPrice(); secNav(); fillRows(); dlKick(); }
  }
  // Ausführung: Listen-Kacheln stehen paarweise; bleibt eine allein in der Reihe, nimmt sie die ganze Breite
  function fillRows() { [].forEach.call(root.querySelectorAll(".ps-sec .ps-grid2"), function (g) { var run = [];
    var end = function () { if (run.length % 2) run[run.length - 1].classList.add("full"); run = []; };
    [].forEach.call(g.children, function (c) { if (c.classList.contains("seg") || c.classList.contains("wide") || c.classList.contains("full")) end(); else run.push(c); }); end(); }); }
  // Schritte im Browser-Verlauf: Zurück-Taste/Wisch-Geste geht Schritt für Schritt zurück statt aus dem Shop (Upload → Auswahl → Ausführung)
  function stepPush(n, mode) { if (!S.prod || n < 2) return; var st = history.state || {}; if (st.psStep === n && (st.psMode || "") === (mode || "")) return;
    try { if (!history.state && n === 2 && (/[?&]produkt=/.test(location.search) || /^\/print\/[a-z0-9-]+\/?$/.test(psPath()))) history.replaceState({ psStep: 2, psMode: "" }, "", location.href);   // per Link direkt geöffnetes Produkt: dieser Eintrag ist die Ausführung (sonst neuer Eintrag – Zurück führt zur Startseite)
      else { if (!st.psStep && S.step === 2 && n > 2) history.replaceState(Object.assign({}, st, { psStep: 2, psMode: "" }), "", location.href); history.pushState({ psStep: n, psMode: mode || "" }, "", n === 2 && S.prod.slug ? "/print/" + S.prod.slug : location.href); } } catch (e) {} }   // Produkt gewählt → seine sprechende Adresse
  function go(n, nopush) { if (n >= 5 && S.cart.some(function (x) { return x.needFile; })) { toast("Bitte zuerst für jede Position die Druckdatei hochladen (Knopf „Druckdatei hochladen“ im Warenkorb)", true); if (S.step === 4) return; n = 4; }
    if (!nopush && n === 3 && S.step < 3 && !S.file && S.mode === "upload") S.mode = "";   // von der Ausführung kommend ohne Datei: zuerst die Auswahl
    if (!nopush) stepPush(n, n === 3 ? S.mode : ""); var up = n === 3 && S.step < 3; S.step = n; S.err = ""; render(); var f = root.querySelector("h2"); if (f) { f.setAttribute("tabindex", "-1"); f.focus({ preventScroll: true }); }
    }   // Textil: Designer öffnet sich nicht mehr von selbst, sondern über den großen Knopf „Im Shirt-Designer gestalten“ (Wunsch Simon 06.11.2026)

  // ── Startseite: „Was möchtest du heute drucken?“ + Suche, Klassiker (Flyer, Banner), täglich 4 andere Produkte, Kategorien, Designer ──
  function daySeed() { var d = new Date(); return d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); }
  function classics() { var P = S.cat.products, fl = prodByKey("flyer"), bn = P.filter(function (p) { return p.kind === "banner"; })[0]; return [fl, bn].filter(Boolean); }
  function dailyPicks() {
    var hm = S.cat.home && S.cat.home.focus && S.cat.home.focus.map(prodByKey).filter(Boolean); if (hm && hm.length >= 2) return hm.slice(0, 4);   // vom Server täglich geprüft (Preis, Bild, Mitbewerber)
    var skip = {}; classics().forEach(function (p) { skip[p.key] = 1; });
    // Fokus: Produkte, bei denen wir laut Preisvergleich (druck.at/Flyeralarm) günstiger sind
    var FOCUS = ["postcards", "plakate", "folder", "tshirt-basic", "tshirt-bio", "rollups", "mesh-banner", "bauzaun"];
    var pool = S.cat.products.filter(function (p) { return !skip[p.key] && FOCUS.indexOf(p.key) > -1; });
    if (pool.length < 4) pool = pool.concat(S.cat.products.filter(function (p) { return !skip[p.key] && FOCUS.indexOf(p.key) < 0 && imgOk(p.img) && !badDesc(p); }));
    var seed = daySeed(), rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    // beliebte Produkte etwas häufiger, aber jeden Tag eine andere Mischung
    return pool.map(function (p) { return { p: p, k: rnd() * (p.best ? 1.6 : 1) }; }).sort(function (a, b) { return b.k - a.k; }).slice(0, 4).map(function (x) { return x.p; });
  }
  function sugHtml(qq) {
    qq = (qq || "").trim().toLowerCase(); if (!qq) return "";
    var l = relSort(S.cat.products.filter(function (p) { return prodMatch(p, qq); }), qq).slice(0, 7);   // Relevanz statt nur Beliebtheit (18.12.2026)
    var ai = qq.length >= AI_MIN && l.length < 3 ? AIS[qq] : null, have = l.map(function (p) { return p.key; }), aiL = ai ? (ai.keys || []).map(function (k) { return S.cat.products.filter(function (p) { return p.key === k; })[0]; }).filter(function (p, i, a) { var t = p && p.title.toLowerCase(); return p && have.indexOf(p.key) < 0 && !l.some(function (x) { return x.title.toLowerCase() === t; }) && a.findIndex(function (x) { return x && x.title.toLowerCase() === t; }) === i; }).slice(0, 3 - Math.min(l.length, 3) || 3) : [];   // gleiche Namen nur einmal
    var aiH = aiL.length ? '<div class="ps-sug-ai">✨ Passend zu deiner Suche' + (ai.hint ? " <small>" + esc(ai.hint) + "</small>" : "") + "</div>" + aiL.map(function (p) { return '<button type="button" class="ps-sug-it" role="option" data-prod="' + esc(p.key) + '"><span class="im">' + (imgOk(p.img) ? '<img src="' + esc(p.img) + '" alt="">' : esc(p.icon)) + "</span><span><b>" + esc(p.title) + "</b><small>" + esc(lead(p.desc || "") || (p.cat && p.cat.mainName) || "") + "</small></span></button>"; }).join("")
      : qq.length >= AI_MIN && l.length < 3 && heroBusy === qq ? '<div class="ps-sug-ai"><span class="ps-spin"></span> KI sucht passende Produkte …</div>' : "";
    if (!l.length && aiH) return aiH + '<button type="button" class="ps-sug-all" data-act="searchall">Alle Treffer für „' + esc(qq) + "“ anzeigen →</button>";
    if (!l.length) return '<div class="ps-sug-empty">Nichts gefunden – <button type="button" class="ps-link" data-nav="produkte">alle Produkte ansehen</button> oder <a class="ps-link" href="#" data-chat-open>frag uns im Chat</a>.</div>';
    return l.map(function (p, i) { return '<button type="button" class="ps-sug-it" role="option" data-prod="' + esc(p.key) + '"' + (i === 0 ? ' aria-selected="true"' : "") + '><span class="im">' + (imgOk(p.img) ? '<img src="' + esc(p.img) + '" alt="">' : esc(p.icon)) + "</span><span><b>" + esc(p.title) + "</b><small>" + esc((p.cat && p.cat.mainName) || p.desc || "") + "</small></span>" + (p.best ? '<span class="ps-badge sm">★</span>' : "") + "</button>"; }).join("") +
      aiH + '<button type="button" class="ps-sug-all" data-act="searchall">Alle Treffer für „' + esc(qq) + "“ anzeigen →</button>";
  }
  // Startseite: wenig Treffer → nach kurzer Pause KI fragen (gleiche Merkliste wie die Produktsuche), dann die Vorschläge neu zeichnen
  // KI-Suche erst ab 4 Zeichen und nach 1,2 s Tipp-Pause (Simon 16.11.2026: jede Zwischeneingabe kostete sonst eine KI-Anfrage)
  var AI_MIN = 4, AI_WAIT = 1200;
  var heroT = null, heroBusy = "";
  function heroAi(v, inp0, paint0) {   // inp0/paint0: anderes Suchfeld (Kopfzeile) – sonst die Startseiten-Suche
    var q = String(v || "").trim().toLowerCase(); clearTimeout(heroT); if (q.length < AI_MIN || AIS[q]) return;
    var l = S.cat.products.filter(function (p) { return prodMatch(p, q); }); if (l.length >= 3) return;
    var paint = paint0 || heroPaint;
    heroT = setTimeout(function () { var inp = inp0 || document.getElementById("psHomeQ"); if (!inp || inp.value.trim().toLowerCase() !== q) return; heroBusy = q; paint();
      api("/print/api/ai/search", { q: q }).then(function (j) { AIS[q] = j && j.ok ? j : { keys: [] }; }, function () { AIS[q] = { keys: [] }; }).then(function () { heroBusy = ""; paint(); }); }, AI_WAIT);
  }
  function heroPaint() { var inp = document.getElementById("psHomeQ"), sg = document.getElementById("psSug"); if (!inp || !sg || document.activeElement !== inp && !inp.value) return; var hv = sugHtml(inp.value); sg.innerHTML = hv; sg.hidden = !hv; inp.parentNode.setAttribute("aria-expanded", String(!!hv)); }
  var SHORT = { "tshirt-basic": "T-Shirts", "tshirt-bio": "Bio-Shirts", "hoodie-bio": "Hoodies", "pvc-banner": "Banner", "mesh-banner": "Mesh-Banner", rollups: "Roll-ups" };
  var shortName = function (p) { return SHORT[p.key] || String(p.title).replace(/\s*\(.*\)\s*$/, ""); };
  var badDesc = function (p) { var d = txt(p.desc); return !d || d.toLowerCase() === String(p.title).toLowerCase() || /angebotsanfrage|nicht verfügbar|e-mail|@/i.test(d) || /^(hp|canon|durst|efi|mimaki|roland|epson|agfa|swissq|vutek|konica|ricoh|xerox|indigo)\b[\w ®™-]*$/i.test(d); };   // nur ein Druckername (z. B. „Canon Arizona 6170 XTS“) ist keine Beschreibung
  var FROMP = {};
  // „Zuletzt angesehen“ (nur in diesem Browser, ohne Personenbezug)
  function recentGet() { try { var l = JSON.parse(localStorage.getItem("fsc-print-recent") || "[]"); return Array.isArray(l) ? l.filter(function (k) { return typeof k === "string"; }).slice(0, 10) : []; } catch (e) { return []; } }
  function recentAdd(k) { try { var l = recentGet().filter(function (x) { return x !== k; }); l.unshift(k); localStorage.setItem("fsc-print-recent", JSON.stringify(l.slice(0, 10))); } catch (e) {} }
  function recentProds() { return recentGet().map(prodByKey).filter(Boolean).slice(0, 6); }   // höchstens 6 (Wunsch Simon)
  function savedHomeHtml() { var l = savedList().slice(0, 4); if (!l.length) return "";
    return '<section class="ps-hsec ps-recent ps-savhome"><div class="ps-hsec-h"><h2>Deine Merkliste</h2>' + (S.me ? '<button type="button" class="ps-link" data-act="konto">Alle im Konto →</button>' : "") + '</div><div class="ps-savs">' + l.map(savedCard).join("") + "</div></section>"; }
  function recentHtml() { var l = recentProds(); if (!l.length) return "";
    return '<section class="ps-hsec ps-recent"><div class="ps-hsec-h"><h2>Zuletzt angesehen</h2><button type="button" class="ps-link" data-act="recentclr">Liste leeren</button></div><div class="ps-rec">' + l.map(function (p) {
      return '<button type="button" data-prod="' + esc(p.key) + '"><span class="ri">' + (imgOk(p.img) ? '<img src="' + esc(p.img) + '" alt="" loading="lazy">' : '<span aria-hidden="true">' + esc(p.icon) + "</span>") + '</span><span class="rt"><b>' + esc(shortName(p)) + '</b></span></button>'; }).join("") + "</div></section>"; }
  function fromSel(p) { var o = {}; (p.props || []).forEach(function (pr) { var b = (BEST[pr.slug] || []).filter(function (x) { return pr.options.some(function (q) { return q.slug === x; }); })[0]; if (b) o[pr.slug] = b; }); return o; }
  function loadFrom(keys) { var seen = {}; keys = keys.filter(function (k) { if (k in FROMP || seen[k]) return false; seen[k] = 1; return true; }); if (!keys.length) return;
    if (keys.length > 12) { for (var ci = 0; ci < keys.length; ci += 12) loadFrom(keys.slice(ci, ci + 12)); return; }   // Server nimmt max. 12 je Anfrage
    keys.forEach(function (k) { FROMP[k] = null; });
    // Produkte mit Startausführung: ohne Auswahl rechnet der Server genau diese (= Konfigurator beim Öffnen); sonst Bestseller + typische Auflage wie bisher
    var sels = {}; keys.forEach(function (k) { var p = prodByKey(k); if (!p || p.start) return; var o = fromSel(p); var t = p.tiers || [], bq = t.indexOf(500) > -1 ? 500 : t.indexOf(250) > -1 ? 250 : t[0] === 1 && bigFmt(p) ? 1 : t.indexOf(5) > -1 && t[0] === 1 ? 5 : t[Math.min(1, t.length - 1)]; if (bq) o.__copies = bq; if (Object.keys(o).length) sels[k] = o; });
    api("/print/api/from?keys=" + encodeURIComponent(keys.join(",")) + "&sel=" + encodeURIComponent(JSON.stringify(sels))).then(function (j) { if (!j.ok) return; Object.keys(j.from || {}).forEach(function (k) { FROMP[k] = j.from[k]; document.querySelectorAll('[data-from="' + k + '"]').forEach(function (el) { el.innerHTML = fromTxt(k); }); }); }).catch(function () {}); }
  function fromTxt(k) { var f = FROMP[k], pp = f && prodByKey(k), g0 = f && (S.ctype === "company" ? f.gross / 1.2 : f.gross);
    if (f && isPromo(pp) && f.copies > 1) return "<b>" + eur(g0 / f.copies).replace(/(,\d\d)\d*/, "$1") + "</b>/Stk. <small>(" + (+f.copies).toLocaleString(NLOC) + "\u00a0Stk. " + eur(g0) + ")</small>";   // Werbeartikel: Stückpreis groß
    // Banner & lange Bahnen: Preis je m² bzw. Laufmeter groß, Größe dazu (sonst weiß niemand, dass „2 Stk.“ beim Vliesbanner 2 × 20 m sind)
    var bd = f && pp && (pp.dims ? { w: pp.dims[0], h: pp.dims[1] } : pp.kind === "banner" && pp.custom ? { w: Math.max(pp.custom.minW, 1000), h: Math.max(pp.custom.minH, 500) } : null);
    if (bd && (pp.kind === "banner" || /banner|plane|bauzaun|mesh|vlies/i.test(pp.key + " " + pp.title)) && !/roll|aufsteller|display/i.test(pp.key + " " + pp.title)) {
      var L = Math.max(bd.w, bd.h), K = Math.min(bd.w, bd.h), lm = L >= 3000 && L / K >= 8, n = +f.copies || 1, dv = L / 1000 * n;
      if (!lm) return (n > 1 ? n + " × " : "") + fmtSize(bd.w, bd.h) + " <b>" + eur(g0) + "</b>";   // kein Preis je m² (verwirrt) – Größe + Gesamtpreis
      return "<b>" + eur(g0 / dv).replace(/(,\d\d)\d*/, "$1") + "</b>/" + (lm ? "lfm" : "m²") + " <small>(" + (n > 1 ? n + " × " : "") + fmtSize(bd.w, bd.h) + " · " + eur(g0) + ")</small>"; }
    return f ? (+f.copies).toLocaleString(NLOC) + "\u00a0" + U(pp) + " <b>" + eur(S.ctype === "company" ? f.gross / 1.2 : f.gross) + "</b>" + (f.copies > 1 ? ' <small>(' + eur((S.ctype === "company" ? f.gross / 1.2 : f.gross) / f.copies).replace(/(,\d\d)\d*/, "$1") + "/Stk.)</small>" : "") : ""; }
  function facts(p) { var pr = function (sl) { return (p.props || []).filter(function (x) { return x.slug === sl; })[0]; }, sz = pr("size"), mt = pr("material"), l = [], nS = sz ? sz.options.length : p.nSz || 0, nM = mt ? mt.options.length : p.nMat || 0;
    if (nS > 1) l.push(nS + " Formate"); if (nM > 1) l.push(nM + " Materialien"); if (p.tiers && p.tiers.length) l.push("ab " + p.tiers[0].toLocaleString(NLOC) + "\u00a0" + U(p) + "");
    if (p.kind === "banner") l.push("Wunschgröße in cm"); if (p.designer) l.push("Online-Designer");
    var rv = S.cat && S.cat.ratings && S.cat.ratings[p.key]; if (rv) l.unshift("★ " + String(rv.avg).replace(".", ",") + " · " + rv.n + " Bewertungen");   // echte Kundenbewertungen (ab 3)
    return l.slice(0, 4); }
  // Neu im Sortiment: die 8 zuletzt bei Print.com aufgenommenen Produkte (Datum aus dem Print.com-Katalog), ohne Doppelungen mit Klassikern/Fokus
  function newestProds() { var hf = S.cat.home && S.cat.home.fresh && S.cat.home.fresh.map(prodByKey).filter(Boolean); if (hf && hf.length >= 2) return hf.slice(0, 8);
    var ex = {}; classics().concat(dailyPicks()).forEach(function (p) { ex[p.key] = 1; });
    return S.cat.products.filter(function (p) { return p.added && imgOk(p.img) && !ex[p.key]; }).sort(function (a, b) { return a.added < b.added ? 1 : a.added > b.added ? -1 : 0; }).slice(0, 8); }
  function newLabel(d) { var t = new Date(d + "T12:00:00"); return isNaN(t) ? "Neu" : "Neu seit " + t.toLocaleDateString(LOC, { day: "numeric", month: "long" }); }
  function featCard(p, big) {
    var tag = p.cap ? "Online gestalten oder Logo hochladen" : p.designer ? "Online gestalten oder Datei hochladen" : p.kind === "banner" ? "Wunschgröße in cm" : p.kind === "textile" || p.kind === "promo" ? "Logo hochladen" : "Druckdaten hochladen";
    return '<button type="button" class="ps-feat' + (big ? " big" : "") + '" data-prod="' + esc(p.key) + '"><span class="ph">' + (imgOk(p.img) ? '<img src="' + esc(p.img) + '" alt="" loading="lazy">' : '<span class="ic">' + esc(p.icon) + "</span>") + "</span>" +
      '<span class="bd">' + (p.__new ? '<span class="ps-badge new">' + esc(newLabel(p.added)) + "</span>" : p.best ? '<span class="ps-badge">★ Bestseller</span>' : "") + "<b>" + esc(p.title) + "</b>" + (badDesc(p) || !lead(p.desc) ? "" : "<span>" + esc(lead(p.desc)) + "</span>") +
      (big ? '<ul class="ps-facts">' + facts(p).map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" : "") + '<span class="go"><span class="gl">' + esc(tag) + '</span><span class="gs">' + (p.designer ? "Jetzt gestalten" : "Ansehen") + "</span> →</span></span></button>";
  }

  // ── Vorschau neuer Header: Leiste mit Vorteilen, große Suche, Konto/Hilfe/Warenkorb, Kategorien-Leiste mit Symbolen ──
  // Vorschau-Header baut print.html selbst (window.psV2, auch auf Hilfe/Ratgeber ohne dieses Skript) – hier nur Symbole und Shop-Anbindung
  function v2Ic(d) { return window.psV2 ? window.psV2.ic(d) : ""; }
  var V2I = (window.psV2 && window.psV2.I) || {};
  function v2Header() {
    var hd = document.querySelector("header.nav"), q = hd && hd.querySelector(".ps-v2q"), ic = hd && hd.querySelector(".ps-v2ic"); if (!q) return;
    q.addEventListener("submit", function (e) { var v = q.querySelector("input").value.trim(); if (!S || !S.cat) return; e.preventDefault(); S.q = v; S.group = ""; S.sub = ""; S.view = ""; setPage("produkte"); });
    if (ic) ic.addEventListener("click", function (e) { var a = e.target.closest("[data-v2saved]"); if (!a || !S || !S.cat) return; e.preventDefault();
      if (S.me) { S.acct.tab = "saved"; S.view = "konto"; render(); window.scrollTo(0, 0); return; }
      if (!savedList().length) { toast("Noch nichts gemerkt – tippe bei einem Produkt auf „Merken“."); return; }
      S.view = ""; setPage("home"); setTimeout(function () { var x = document.querySelector(".ps-savhome"); if (x) x.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60); });
    try { headUpdate(); } catch (e) {}
    // Platzhalter tippt Beispiele wie eine Schreibmaschine (Wunsch Simon 06.11.2026): Buchstabe für Buchstabe, blinkender Cursor, löschen, nächstes –
    // nur solange das Feld leer, nicht fokussiert und der Tab sichtbar ist; bei „Bewegung reduzieren“ fester Text
    (function () { var inp0 = q.querySelector("input"), ex = ["Flyer", "Visitenkarten", "T-Shirts mit Logo", "Banner", "Aufkleber", "Roll-ups", "Kalender", "Tassen mit Foto", "Werbeartikel", "Plakate"], pre = "Produkt suchen, z. B. ", base = pre + "Flyer, Banner …";
      if (!inp0 || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
      var k = 0, n = 0, phase = "type", wait = 0, blink = 0, T = 0;
      var idle = function () { return document.hidden || document.activeElement === inp0 || inp0.value; };
      var tick = function () {
        if (idle()) { inp0.setAttribute("placeholder", base); phase = "type"; n = 0; T = setTimeout(tick, 600); return; }
        var w = ex[k], cur = "", d = 90;
        if (phase === "type") { n++; if (n >= w.length) { phase = "hold"; wait = 4; } d = 70 + Math.round(Math.random() * 60); }
        else if (phase === "hold") { blink++; if (--wait <= 0) phase = "del"; d = 450; }
        else if (phase === "del") { n--; d = 35; if (n <= 0) { n = 0; phase = "type"; k = (k + 1) % ex.length; d = 380; } }
        cur = phase === "hold" ? (blink % 2 ? "|" : "\u2009") : "|";
        inp0.setAttribute("placeholder", pre + w.slice(0, n) + cur);
        T = setTimeout(tick, d);
      };
      inp0.addEventListener("blur", function () { clearTimeout(T); T = setTimeout(tick, 400); });
      T = setTimeout(tick, 900); })();
    // Suchvorschläge direkt im Kopf (wie auf der Startseite): Produkte mit Bild, Pfeiltasten, Enter öffnet
    var inp = q.querySelector("input"), box = document.createElement("div"); box.className = "ps-sug ps-v2sug"; box.setAttribute("role", "listbox"); box.hidden = true; q.appendChild(box);
    var paint = function () { if (!S || !S.cat) return; var h = sugHtml(inp.value); box.innerHTML = h; box.hidden = !h; };
    var hide = function () { box.hidden = true; };
    inp.addEventListener("input", function () { paint(); heroAi(inp.value, inp, paint); }); inp.addEventListener("focus", function () { if (inp.value.trim()) paint(); });
    inp.addEventListener("keydown", function (e) { var its = [].slice.call(box.querySelectorAll(".ps-sug-it")), cur = its.findIndex(function (b) { return b.getAttribute("aria-selected") === "true"; });
      if (e.key === "Escape") { hide(); return; }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && its.length && !box.hidden) { e.preventDefault(); var n = e.key === "ArrowDown" ? Math.min(its.length - 1, cur + 1) : Math.max(0, cur - 1); its.forEach(function (b, i) { b.setAttribute("aria-selected", String(i === n)); }); its[n].scrollIntoView({ block: "nearest" }); return; }
      if (e.key === "Enter" && !box.hidden && cur > -1 && its[cur] && inp.value.trim().length >= 2) { e.preventDefault(); its[cur].click(); } });
    box.addEventListener("mousedown", function (e) { e.preventDefault(); });   // Fokus im Feld lassen, sonst schließt die Liste vor dem Klick
    box.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-prod")) { e.preventDefault(); e.stopPropagation(); hide(); inp.blur(); S.view = ""; pickProduct(b.getAttribute("data-prod"), function () { go(2); }); return; }
      if (b.getAttribute("data-act") === "searchall") { e.preventDefault(); e.stopPropagation(); hide(); q.requestSubmit ? q.requestSubmit() : q.submit(); } });
    document.addEventListener("click", function (e) { if (!box.hidden && !q.contains(e.target)) hide(); });
    q.addEventListener("submit", hide);
    // „Alle Produkte“: Hauptkategorien mit ihren Unterkategorien (aus dem Katalog), sobald der geladen ist
    var tries = 0, mega = setInterval(function () { if (++tries > 60) clearInterval(mega); if (!S || !S.cat || !S.cat.groups) return; clearInterval(mega);
      /* alle Hauptgruppen mit Produkten – auch ohne Untergruppen, sonst fehlen deren Produkte in der Summe („Alle 974“ vs. 973, Komplett-Check 18.12.2026) */
      var dd = document.querySelector(".ps-v2dd"); if (!dd) return; var gs = S.cat.groups.filter(function (g) { return S.cat.products.some(function (p) { return (p.cat || {}).main === g.slug; }); });
      if (!gs.length) return; dd.classList.add("mega");
      dd.innerHTML = '<div class="mg">' + gs.map(function (g) { var n = S.cat.products.filter(function (p) { return (p.cat || {}).main === g.slug; }).length;
        return '<div class="col"><a class="gh" href="/print?produkte&kategorie=' + esc(g.slug) + '" data-nav="produkte" data-navgroup="' + esc(g.slug) + '">' + (imgOk(g.img) ? '<img src="' + esc(g.img) + '" alt="" loading="lazy">' : "") + "<span>" + esc(g.name) + "<small>" + n + " Produkte</small></span></a>" +
          (g.subs || []).map(function (u) { return '<a href="/print?produkte&kategorie=' + esc(g.slug) + "&unter=" + esc(u.slug) + '" data-nav="produkte" data-navgroup="' + esc(g.slug) + '" data-navsub="' + esc(u.slug) + '">' + esc(u.name) + "</a>"; }).join("") + "</div>"; }).join("") +
        '</div><a class="tot" href="/print?produkte" data-nav="produkte">Alle ' + S.cat.products.length + " Produkte ansehen →</a>"; }, 300);
  }
  // ── Vorschau neue Startseite: Slider auf Bildschirmbreite, Vorteile-Leiste, beliebte Kategorien mit Bildern ──
  function v2Home() {
    var sl = ""; try { sl = xmasTeaser(); } catch (e) {} if (!sl) return "";
    var P = function (k) { return prodByKey(k); }, bn = P("pvc-banner") || S.cat.products.filter(function (p) { return p.kind === "banner"; })[0], tx = P("tshirt-basic"), mug = P("tasse");
    var cats = [[P("flyer"), "Flyer"], [P("folder"), "Folder"],[P("visitenkarten"), "Visitenkarten"], [P("plakate"), "Plakate & Poster"], [bn, "Banner & Planen"], [P("aufkleber"), "Aufkleber", "stickers-tapes"], [tx, "Textilien", "clothing-textile", "clothing"], [mug, "Werbeartikel", "gifts-merchandise-promotional"]].filter(function (c) { return c[0]; });
    var tile = function (c) { var p = c[0], at = c[2] ? 'data-nav="produkte" data-navgroup="' + esc(c[2]) + '"' + (c[3] ? ' data-navsub="' + esc(c[3]) + '"' : "") : 'data-prod="' + esc(p.key) + '"';
      return '<button type="button" class="ps-v2t" ' + at + '><span class="im">' + (imgOk(p.img) ? '<img src="' + esc(p.img) + '" alt="" loading="lazy">' : "") + '</span><b>' + esc(c[1]) + ' <i aria-hidden="true">→</i></b></button>'; };
    var usp = [["truck", "Schnelle Lieferung", "frei Haus in ganz Österreich"], ["check", "Datencheck inklusive", "automatisch – Profi-Check optional"], ["pen", "Einfach gestalten", "online im Designer oder Datei hochladen"], ["pin", "Regional & persönlich", "dein Druckpartner aus dem Montafon"]];
    return '<div class="ps-v2hero">' + sl + "</div>" +
      '<ul class="ps-v2usp">' + usp.map(function (u) { return "<li>" + v2Ic(V2I[u[0]]) + "<span><b>" + u[1] + "</b>" + u[2] + "</span></li>"; }).join("") + "</ul>" +
      '<h1 class="ps-v2h1">Online drucken mit FS Creative <span>Flyer, Visitenkarten, Plakate, Banner, Textilien und Werbeartikel – Preis sofort, Lieferung in ganz Österreich</span></h1>' +
      themesHomeHtml() + brandsHomeHtml();
  }
  function vHome() {
    var chipsK = ["flyer", "visitenkarten", "plakate", "aufkleber", "rollups", "folder"], chipsL = chipsK.map(prodByKey).filter(Boolean);
    var bn = S.cat.products.filter(function (p) { return p.kind === "banner"; })[0]; if (bn) chipsL.splice(3, 0, bn);
    var tx = S.cat.products.filter(function (p) { return p.kind === "textile"; })[0]; if (tx) chipsL.push(tx);
    var groups = (S.cat.groups || []).map(function (g) { var l = S.cat.products.filter(function (p) { return (p.cat || {}).main === g.slug; }); var im = l.filter(function (p) { return imgOk(p.img); }).sort(function (a, b) { return (b.pop || 0) - (a.pop || 0); })[0]; return { g: g, n: l.length, img: im && im.img }; }).filter(function (x) { return x.n >= 5; });
    var dsg = S.cat.products.filter(function (p) { return p.designer; }).slice(0, 4);
    var nw = newestProds(), reg = '<svg class="reg" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="11"/><circle cx="20" cy="20" r="5"/><path d="M20 2v36M2 20h36"/></svg>';
    // Hero (Entwurf 1, Okt. 2026): eine Überschrift, eine Suche, sechs Produktfotos – Sofortpreis darunter als eigener Abschnitt
    var tiles = ["flyer", "visitenkarten", "plakate"].map(prodByKey).concat([bn, tx, S.cat.products.filter(function (p) { return p.kind === "promo"; })[0]]).filter(Boolean).slice(0, 6);
    var v2h = V2 ? v2Home() : "";
    return (v2h || '<section class="ps-hero1"><h1>Drucken, <span class="gx">ganz einfach.</span></h1><p class="lead">Produkt wählen, Datei hochladen oder online gestalten – Preis sofort, Lieferung in ganz Österreich.</p>' +
      '<div class="ps-hsearch" role="combobox" aria-expanded="false" aria-haspopup="listbox"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" id="psHomeQ" placeholder="Was möchtest du drucken?" aria-label="Produkt suchen" autocomplete="off" aria-controls="psSug"><button type="button" class="ps-btn primary" data-act="searchall">Suchen</button><div class="ps-sug" id="psSug" role="listbox" hidden></div></div>' +
      '<div class="ps-h1tiles">' + tiles.map(function (p) { return '<button type="button" data-prod="' + esc(p.key) + '"><span class="im">' + (imgOk(p.img) ? '<img src="' + esc(p.img) + '" alt="" loading="lazy">' : '<i aria-hidden="true">' + esc(p.icon) + "</i>") + "</span><b>" + esc(p.kind === "promo" ? "Werbeartikel" : p.kind === "textile" ? "T-Shirts" : shortName(p)) + "</b></button>"; }).join("") + "</div>" +
      '<button type="button" class="ps-link ps-h1all" data-nav="produkte">Alle Produkte ansehen →</button>' +
      '<ul class="ps-h1trust"><li>Preis sofort inkl. Versand</li><li>Datencheck gratis</li><li>Firmen auf Rechnung</li></ul></section>' +
      xmasTeaser()) + savedHomeHtml() + recentHtml() +
      '<section class="ps-hsec"><div class="ps-hsec-h"><h2>Unsere Klassiker</h2></div><div class="ps-feats two">' + classics().map(function (p) { return featCard(p, true); }).join("") + "</div></section>" +
      '<section class="ps-hsec"><div class="ps-hsec-h"><h2>Heute im Fokus</h2><span class="pd-muted">Jeden Tag vier andere Ideen aus unserem Sortiment</span></div><div class="ps-feats four">' + dailyPicks().map(function (p) { return featCard(p); }).join("") + "</div></section>" +
      (nw.length ? '<section class="ps-hsec ps-new"><div class="ps-hsec-h"><h2>Neu im Sortiment</h2><span class="pd-muted">Die acht neuesten Produkte – frisch aufgenommen</span></div><div class="ps-feats four">' + nw.map(function (p) { return featCard(Object.assign({}, p, { __new: true })); }).join("") + "</div></section>" : "") +
      lookbookTeaser() +
      '<section class="ps-hsec ps-designer-intro"><div class="dt"><span class="eyebrow">Online-Designer</span><h2>Selbst gestalten – ganz ohne Grafikprogramm</h2><p>Wähle eine Vorlage, tausche Texte und Bilder aus, füge dein Logo und einen QR-Code hinzu – fertig. Der Designer kennt Format, Beschnitt und Sicherheitsabstand und erstellt daraus ein druckfertiges PDF.</p>' +
      '<ul><li>Fertige Vorlagen für ' + dsg.map(function (p) { return esc(p.title); }).join(", ") + "</li><li>KI-Assistent: Texte und Gestaltungsideen auf Knopfdruck</li><li>Eigene Bilder, Logo, Farben, Schriften, QR-Code (Link oder Kontakt)</li><li>Vorschau wie gedruckt und automatischer Druckdaten-Check</li><li>Entwurf speichern und später weitermachen</li></ul>" +
      '<div class="btn-row">' + dsg.slice(0, 2).map(function (p, i) { return '<button type="button" class="ps-btn' + (i ? "" : " primary") + '" data-prod="' + esc(p.key) + '">' + esc(p.title) + " gestalten</button>"; }).join("") + (prodByKey("tshirt-basic") ? '<a class="ps-btn" href="/print?produkte&amp;kategorie=clothing-textile&amp;unter=clothing" data-nav="produkte" data-navgroup="clothing-textile" data-navsub="clothing">👕 Bekleidung gestalten</a>' : "") + '<a class="ps-link" href="/print/hilfe#designer">Mehr zum Designer</a></div></div>' +
      '<div class="dv" aria-hidden="true"><div class="dv-win"><div class="dv-bar"><i></i><i></i><i></i><span>Designer · Flyer A5</span></div><div class="dv-body"><div class="dv-side"><span class="on">✦</span><span>T</span><span>▢</span><span>🖼</span><span>QR</span></div>' +
        '<div class="dv-stage"><div class="dv-flyer"><span class="k">Samstag · 12. Juli · ab 17 Uhr</span><b>Sommer&shy;fest</b><span class="s">Musik · Kulinarik · gute Leute</span><span class="pic"></span><span class="f">Dorfplatz Gaschurn<br>www.muster-verein.at</span><span class="badge">Eintritt frei</span></div>' +
        '<div class="dv-card2"><span class="n">Maria Muster</span><span class="r">Gestalterin</span><span class="l"></span><span class="c">+43 664 123 45 67<br>maria@muster.at</span></div></div>' +
        '<div class="dv-ai"><b>✨ KI-Assistent</b><span>„Flyer fürs Sommerfest am 12. Juli, Eintritt frei“</span><em>Vorschlag übernommen ✓</em></div></div></div></div></section>' +
      '<section class="ps-hsec"><div class="ps-hsec-h"><h2>Alle Kategorien</h2><button type="button" class="ps-link" data-nav="produkte">Alle Produkte ansehen →</button></div><div class="ps-cats">' + groups.map(function (x) { return '<button type="button" class="ps-catt" data-nav="produkte" data-navgroup="' + esc(x.g.slug) + '"><span class="ci">' + (x.img ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : "") + '</span><span class="ct"><b>' + esc(x.g.name) + "</b><span>" + x.n + " Produkte →</span></span></button>"; }).join("") + "</div></section>" +
      '<section class="ps-hsec ps-hsteps"><div class="ps-hsec-h"><h2>So einfach geht’s</h2><a class="ps-link" href="/print/hilfe">So geht’s &amp; FAQ →</a></div><ol><li><b>Produkt wählen</b><span>Format, Papier, Anzahl – Preis sofort</span></li><li><b>Gestalten oder hochladen</b><span>Im Designer oder als fertige PDF</span></li><li><b>Bezahlen</b><span>Online oder als Firma auf Rechnung</span></li><li><b>Prüfen &amp; drucken</b><span>Automatischer Datencheck, Versand in ganz Österreich</span></li></ol></section>';
  }
  // Papiermuster auf der Startseite (Wunsch Simon 06.11.2026): Lookbooks als neutral schwarze Ordner – Set + einzelne, nur wenn freigeschaltet
  function lookbookTeaser() {
    var set = prodByKey("set-lookbooks"), one = ["print-lookbook", "mail-lookbook", "sign-lookbook", "rigid-lookbook", "inspire-lookbook"].map(prodByKey).filter(Boolean); if (!set && !one.length) return "";
    var m = set || one[0], lab = { "print-lookbook": "Print", "mail-lookbook": "Mail (Karten & Kuverts)", "sign-lookbook": "Sign (Großformat)", "rigid-lookbook": "Rigids (Platten)", "inspire-lookbook": "Inspire" };
    return '<section class="ps-hsec ps-lbteaser"><div class="lb-im">' + (imgOk(m.img) ? '<img src="' + esc(m.img) + '" alt="Lookbooks als neutral schwarze Ordner mit Papier- und Materialmustern" loading="lazy">' : "") + "</div>" +
      '<div class="lb-tx"><span class="eyebrow">Papiermuster</span><h2>Papier fühlen, bevor du druckst</h2><p>Unsere Lookbooks sind neutral schwarze Ordner mit echten Mustern der Papiere, Kartons, Veredelungen, Kuverts und Materialien – deutsch beschriftet. Ideal für Agenturen, Grafiker:innen und alle, die Haptik und Farben vorher in der Hand haben wollen.</p>' +
      '<div class="btn-row">' + (set ? '<button type="button" class="ps-btn primary" data-prod="set-lookbooks">Alle 5 im Set</button>' : "") + one.map(function (p) { return '<button type="button" class="ps-btn" data-prod="' + esc(p.key) + '">' + esc(lab[p.key] || p.title) + "</button>"; }).join("") + "</div></div></section>";
  }
  // Weihnachts-Teaser (nur in der Saison, Server liefert catalog.xmas): Bild über unseren Bild-Proxy, Link auf die Weihnachtsabteilung
  // Produktpunkte auch auf der Kachel der Startseite (nur Computer); die Kachel ist selbst ein Link → Punkte als <span>, Klick öffnet das Produkt
  function xmTeaserSpots(x) {
    var hs = x.hs || []; if (!hs.length) return ""; setTimeout(xmHotspots, 0);
    return '<span class="xm-hsl" data-ratio="' + (+x.ratio || 2.3) + '" data-px="74"' + (x.py != null ? ' data-py="' + (+x.py) + '"' : "") + ">" + hs.map(function (h) {
      return '<span class="xm-hs" role="link" tabindex="0" data-prod="' + esc(h.k) + '" data-x="' + (+h.x) + '" data-y="' + (+h.y) + '" aria-label="' + esc(h.name) + '"><i aria-hidden="true"></i><span class="xm-hsc"><img src="' + esc(h.photo) + '" width="160" height="120" alt="" loading="lazy"><b>' + esc(h.name) + "</b>" + (h.price ? "<small>" + esc(h.price) + "</small>" : "") + "</span></span>"; }).join("") + "</span>";
  }
  // Startseiten-Slider in der Saison: „Weihnachten“ + Themen mit eigenem Banner (Server: catalog.xmas.slides, z. B. „Planen fürs neue Jahr“) – wechselt alle 4,5 s (Wunsch Simon 04.11.2026), pausiert bei Maus darüber
  function xmasTeaser() {
    var H = S.cat && S.cat.heroes, x = S.cat && S.cat.xmas;
    if ((!H || !H.length) && (!x || !x.img)) return "";
    var im = function (img, w) { return /^\//.test(img) ? img : "/print/bild/ez9mp376cw6o/" + img + "?fm=webp&w=" + w + "&q=" + (w > 1600 ? 70 : 78); };   // eigene Bilder (/print/hero/…) direkt
    var slide = function (z, i, href, eb, title, text, btn) {
      return '<a class="ps-xteaser' + (i ? "" : " on") + '" href="' + esc(href) + '" data-xs="' + i + '"' + (i ? ' aria-hidden="true" tabindex="-1"' : "") + '><span class="im" style="--bg:url(&quot;' + esc(im(z.img, 600)) + '&quot;)"><img' + (z.py != null ? ' style="object-position:74% ' + (+z.py) + '%"' : "") + ' src="' + esc(im(z.img, 1600)) + '"' + (/^\//.test(z.img) ? (z.srcset ? ' srcset="' + esc(z.srcset) + '" sizes="100vw"' : "") : ' srcset="' + [800, 1200, 1600, 2000, 2400, 3200].map(function (w) { return esc(im(z.img, w)) + " " + w + "w"; }).join(", ") + '" sizes="' + (V2 ? "100vw" : "(max-width: 1760px) 96vw, 1680px") + '"') + ' width="1200" height="522" alt=""' + (i || !V2 ? ' loading="lazy" decoding="async"' : ' fetchpriority="high" decoding="async"') + '></span>' + xmTeaserSpots(z) +
        '<span class="tx"><span class="xm-eb">' + esc(eb) + "</span><b>" + esc(title) + "</b><span>" + esc(text) + '</span><span class="ps-btn primary">' + esc(btn) + ' <span aria-hidden="true">→</span></span></span></a>'; };
    /* Server liefert die fertigen Folien (Simon 16.12.2026: montags neuer Hero des Druckpartners automatisch, immer höchstens 5) */
    var list = H && H.length ? H.map(function (z, i) { return slide(z, i, z.href, z.eb, z.title, z.text, z.btn); }) : [slide(x, 0, "/print/weihnachten", "Weihnachten " + x.year, "Weihnachten mit deinem Design", "Karten, Kalender, Verpackung und kleine Geschenke" + (x.n > 9 ? " – " + x.n + " Ideen" : "") + (x.before ? ", bei jedem Produkt mit Liefertermin." : "."), "Zur Weihnachtsabteilung")]
      .concat((x.slides || []).map(function (z, i) { return slide(z, i + 1, "/print/weihnachten#" + z.slug, "Neues Jahr " + (+x.year + 1), z.title, z.text, z.n + " Ideen ansehen"); }))
      .concat(prodByKey("tshirt-basic") ? [slide({ img: "3Dsxrcu2giYvLw0n6ntT4T/8c2168b588cd78201aaf17e1748825ea/Header_app_3400x1480.jpg", ratio: 3400 / 1480, py: 18,
        hs: [["hoodie-bio", 55.8, 53.5], ["energy-drink-250ml", 54.6, 71], ["tshirt-bio", 73.3, 74.5]].map(function (h) { var p = prodByKey(h[0]); return p ? { k: p.key, x: h[1], y: h[2], name: p.title, photo: imgOk(p.img) ? p.img : "", price: "" } : null; }).filter(Boolean) }, (x.slides || []).length + 1, "/print?produkte&kategorie=clothing-textile&unter=clothing", "Bekleidung mit Logo", "T-Shirts, Hoodies & Polos bedrucken", "Stanley/Stella, B&C, Fruit of the Loom und mehr – mit deinem Logo, Text oder Bild. Online gestalten, Druck schon ab 1 Stück.", "Bekleidung ansehen")] : []);   // Direkteinstieg Shirt-Designer (Wunsch Simon 04.11.2026)
    if (list.length < 2) return '<div class="ps-xsl">' + list[0] + "</div>";
    setTimeout(xsStart, 0);
    return '<div class="ps-xsl" id="psXsl" aria-roledescription="Slider">' + list.join("") + '<div class="ps-xsd" role="group" aria-label="Folie wählen">' + list.map(function (_, i) { return '<button type="button" data-xsgo="' + i + '" aria-label="Folie ' + (i + 1) + '"' + (i ? "" : ' aria-current="true"') + "></button>"; }).join("") + "</div></div>";
  }
  var xsT = 0, xsHold = false;
  function xsGo(n) {
    var w = document.getElementById("psXsl"); if (!w) return; var sl = w.querySelectorAll(".ps-xteaser"), k = (n + sl.length) % sl.length;
    [].forEach.call(sl, function (a, i) { var on = i === k; a.classList.toggle("on", on); if (on) { a.removeAttribute("aria-hidden"); a.removeAttribute("tabindex"); } else { a.setAttribute("aria-hidden", "true"); a.setAttribute("tabindex", "-1"); } });
    [].forEach.call(w.querySelectorAll("[data-xsgo]"), function (b, i) { if (i === k) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    xmHotspots();
  }
  function xsStart() {
    clearInterval(xsT); var w = document.getElementById("psXsl"); if (!w) return;
    w.addEventListener("mouseenter", function () { xsHold = true; }); w.addEventListener("mouseleave", function () { xsHold = false; });
    w.addEventListener("focusin", function () { xsHold = true; }); w.addEventListener("focusout", function () { xsHold = false; });
    w.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-xsgo]"); if (b) { e.preventDefault(); xsGo(+b.getAttribute("data-xsgo")); } });
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    xsT = setInterval(function () { var w2 = document.getElementById("psXsl"); if (!w2) { clearInterval(xsT); return; } if (xsHold || document.hidden) return; var cur = w2.querySelector(".ps-xteaser.on"); xsGo((+(cur && cur.getAttribute("data-xs")) || 0) + 1); }, 4500);
  }
  function setPage(pg, push) {
    S.view = ""; S.page = pg; S.step = 1; S.dd = "";
    if (push !== false) try { history.pushState({ pg: pg }, "", pg === "produkte" && S.theme ? (S.theme === "*" ? "/print?themen" : /^marke-/.test(S.theme) ? "/print?produkte&marke=" + encodeURIComponent(S.theme.slice(6)) + (S.bkat ? "&kat=" + encodeURIComponent(S.bkat) : "") : "/print?produkte&thema=" + encodeURIComponent(S.theme)) : pg === "produkte" ? "/print?produkte" + (S.group ? "&kategorie=" + encodeURIComponent(S.group) + (S.sub ? "&unter=" + encodeURIComponent(S.sub) : "") : "") : "/print"); } catch (e) {}
    render(); window.scrollTo({ top: 0 });
  }
  window.addEventListener("popstate", function () { if (!S.cat) return; var st = history.state;
    if (st && st.psStep && S.prod) { closeSheet(); S.view = ""; S.dd = ""; if (st.psStep === 3) S.mode = S.file ? S.mode : st.psMode || ""; go(st.psStep, true); return; }   // Schritt zurück/vor
    if (XMP() && XM_HTML) { if (S.view !== "xmas" || S.step !== 1) { closeSheet(); S.view = "xmas"; S.step = 1; S.dd = ""; render(); } return; }   // zurück zur Weihnachtsabteilung (auch Sprungmarken #…)
    var qq = new URLSearchParams(location.search); if (qq.has("konto")) { S.view = "konto"; render(); return; } if (qq.has("warenkorb")) { S.view = ""; go(4, true); return; } S.theme = qq.has("themen") ? "*" : qq.get("marke") ? "marke-" + qq.get("marke") : qq.get("thema") || ""; S.bkat = qq.get("kat") || ""; S.group = qq.get("kategorie") || ""; S.sub = qq.get("unter") || ""; S.cg = (function (v) { var m = String(v || "").match(/^(type|brand)-(.+)$/); return m ? m[1] + ":" + m[2] : ""; })(qq.get("auswahl")); S.q = qq.get("q") || ""; setPage(qq.has("produkte") || qq.has("themen") || qq.get("thema") || qq.get("marke") ? "produkte" : "home", false); });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-nav]"); if (!a || !S.cat) return; e.preventDefault();
    var pg = a.getAttribute("data-nav"); S.group = a.getAttribute("data-navgroup") || ""; S.sub = a.getAttribute("data-navsub") || ""; S.q = ""; S.cg = ""; S.theme = "";
    setPage(pg);
  });

  // Schritt 1: Produktwahl – Hauptgruppen (Print.com), Untergruppen-Filter, Suche, echte Produktbilder
  function cardHtml(p) {
    var tag = p.lazy ? "Druckdaten hochladen" : p.cap ? "Gestalten oder Logo hochladen" : p.kind === "textile" || p.kind === "promo" ? "Logo hochladen" : p.designer ? "Online gestalten oder hochladen" : "Druckdaten hochladen";
    return '<button type="button" class="ps-prod' + (p.best ? " best" : "") + '" data-prod="' + esc(p.key) + '" aria-pressed="' + (!!S.prod && S.prod.key === p.key) + '"><span class="ph">' + (p.best ? '<span class="ps-badge">★ Bestseller</span>' : "") + (imgOk(p.img) ? '<img src="' + esc(p.img) + '" alt="" loading="lazy" decoding="async">' : '<span class="ic" aria-hidden="true">' + esc(p.icon) + "</span>") + "</span>" +
      '<span class="bd"><b>' + esc(p.title) + "</b>" + (badDesc(p) || !lead(p.desc) ? "" : "<span>" + esc(lead(p.desc)) + "</span>") + '<span class="ps-from" data-from="' + esc(p.key) + '">' + fromTxt(p.key) + '</span><span class="tag">' + tag + "</span></span></button>";
  }
  // Suche mit Synonymen (Wunsch Simon 27.10.2026): „Leinwand“ findet die Canvas-Drucke, dazu gängige Alltagswörter; mehrere Wörter = alle müssen passen
  var CV = ["leinwand", "canvas-print", "auf canvas", "canvas im"];   // Leinwandbilder auch bei „Poster“, „Wandbild“, „Kunstdruck“ (Simon 16.11.2026)
  var SYN = { leinwand: CV, leinwände: CV, leinwandbild: CV, leinwandbilder: CV, leinwanddruck: CV, fotoleinwand: CV, canvas: CV, keilrahmen: ["canvas-print", "leinwand"],
    wandbild: CV.concat(["poster", "plexiglas", "dibond"]), wandbilder: CV.concat(["poster", "plexiglas", "dibond"]), kunstdruck: CV.concat(["poster"]), bild: CV.concat(["poster", "foto"]), bilder: CV.concat(["poster", "foto"]), fotodruck: CV.concat(["foto"]),
    plakat: ["plakat", "poster"], plakate: ["plakat", "poster"], poster: ["poster", "plakat", "canvas-print", "auf canvas"], aufkleber: ["aufkleber", "sticker", "etikett"], sticker: ["sticker", "aufkleber"],
    tasse: ["tasse", "becher"], tassen: ["tasse", "becher"], becher: ["becher", "tasse"], kuli: ["kugelschreiber", "kuli"], kulis: ["kugelschreiber", "kuli"],
    shirt: ["shirt"], tshirt: ["t-shirt", "shirt"], pulli: ["hoodie", "sweat", "pullover"], pullover: ["pullover", "hoodie", "sweat"], beutel: ["beutel", "tasche"], tasche: ["tasche", "beutel"], taschen: ["tasche", "beutel"],
    schild: ["schild", "sign", "dibond", "forex"], schilder: ["schild", "sign", "dibond", "forex"], fahne: ["fahne", "flag", "beachflag"], flagge: ["flagge", "fahne", "flag"], prospekt: ["prospekt", "folder", "broschüre"], handzettel: ["flyer", "handzettel"],
    cap: ["cap", "kappe", "basecap"], caps: ["cap", "kappe", "basecap"], kappe: ["kappe", "cap"], kappen: ["kappe", "cap"], basecap: ["cap", "basecap"], "t-shirt": ["t-shirt", "shirt"], tshirts: ["t-shirt", "shirt"], flyer: ["flyer", "handzettel"] };
  /* Relevanz (Komplett-Check 18.12.2026: „cap“ zeigte zuerst Verschlusskappen, „tshirt“ Hoodie auf Platz 2, „flyer“ den „Plan“): Ganzwort im Titel ≫ Teilwort im Titel
     > Kategorie > Produktschlüssel > Beschreibung; Synonyme (cap → Kappe, tshirt → T-Shirt) zählen wie das Suchwort, Beliebtheit erst bei Gleichstand */
  function relScore(p, q) {
    q = String(q || "").trim().toLowerCase(); if (!q) return 0; var c = p.cat || {}, ti = String(p.title || "").toLowerCase().replace(/[®™]/g, ""), ca = ((c.mainName || "") + " " + (c.subName || "")).toLowerCase(), ky = String(p.key || "").toLowerCase(), de = String(p.desc || "").toLowerCase();
    var rx = function (t) { return new RegExp("(^|[^a-z0-9äöüß])" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(s|n|e|en|er)?($|[^a-z0-9äöüß])"); };
    var sc = ti === q ? 300 : ti.indexOf(q) === 0 ? 60 : 0;
    q.split(/\s+/).forEach(function (w) { var T = [w].concat(SYN[w] || SYN[w.replace(/-/g, "")] || []), best = 0;
      T.forEach(function (t, i) { var v = rx(t).test(ti) ? 100 : ti.indexOf(t) > -1 ? 40 : rx(t).test(ca) ? 30 : ca.indexOf(t) > -1 ? 20 : ky.indexOf(t) > -1 ? 15 : de.indexOf(t) > -1 ? 5 : 0; if (v && i === 0) v += 5; if (v > best) best = v; });
      sc += best; });
    return sc;
  }
  function relSort(l, q) { var s = {}; l.forEach(function (p) { s[p.key] = relScore(p, q); }); return l.slice().sort(function (a, b) { return (s[b.key] - s[a.key]) || ((b.best ? 1 : 0) - (a.best ? 1 : 0)) || ((b.pop || 0) - (a.pop || 0)); }); }
  function prodMatch(p, q) {
    q = String(q || "").trim().toLowerCase(); if (!q) return true; var c = p.cat || {}, hay = (p.title + " " + p.desc + " " + (c.mainName || "") + " " + (c.subName || "") + " " + p.key).toLowerCase();
    if (hay.indexOf(q) > -1) return true;
    return q.split(/\s+/).every(function (w) { return (SYN[w] || SYN[w.replace(/-/g, "")] || [w]).some(function (t) { return hay.indexOf(t) > -1; }); });
  }
  document.addEventListener("toggle", function (e) { var d = e.target; if (d && d.classList && d.classList.contains("ps-more")) S.moreOpen = d.open; }, true);
  function filtered() {
    var qq = S.q.trim().toLowerCase();
    return S.cat.products.filter(function (p) { var c = p.cat || {}; if (S.group && c.main !== S.group) return false; if (S.sub && c.sub !== S.sub && (p.subs || []).indexOf(S.sub) < 0) return false;
      return !qq || prodMatch(p, qq); });
  }
  // Sortiment (Wunsch Simon 19.10.2026): Übersicht mit Kategorien + Unterkategorien statt aller Produkte untereinander;
  // Kategorie-Ansicht mit Seitenleiste (Unterkategorien), Filtern, Sortierung und kompakten Karten; Preise laden, sobald Karten sichtbar werden
  function cardSm(p) {
    return '<a class="ps-pc' + (p.best ? " best" : "") + '" href="' + (p.slug ? "/print/" + p.slug : "/print?produkt=" + encodeURIComponent(p.key)) + '" data-prod="' + esc(p.key) + '"><span class="ph">' + (p.best ? '<span class="ps-badge">★ Bestseller</span>' : isNew(p) ? '<span class="ps-badge nw">Neu</span>' : "") +
      (imgOk(p.img) ? '<img src="' + esc(p.img) + '" alt="" loading="lazy" decoding="async">' : '<span class="ic" aria-hidden="true">' + esc(p.icon) + "</span>") + '</span><span class="bd"><b>' + esc(p.title) + "</b>" +
      (p.blank ? '<span class="ps-pc-d">Ohne Druck</span>' : p.designer ? '<span class="ps-pc-d">Online-Designer</span>' : "") + '<span class="ps-from" data-from="' + esc(p.key) + '">' + fromTxt(p.key) + "</span></span></a>";
  }
  function catA(main, sub, cls, inner, attrs) { return '<a' + (cls ? ' class="' + cls + '"' : "") + ' href="/print?produkte' + (main ? "&amp;kategorie=" + encodeURIComponent(main) : "") + (sub ? "&amp;unter=" + encodeURIComponent(sub) : "") + '" data-cat="' + esc(main || "") + "|" + esc(sub || "") + '"' + (attrs || "") + ">" + inner + "</a>"; }
  function isNew(p) { if (!p.added) return false; var t = Date.parse(p.added + "T12:00:00"); return isFinite(t) && Date.now() - t < 120 * 864e5; }
  function grpOf(slug) { return (S.cat.groups || []).filter(function (g) { return g.slug === slug; })[0] || null; }
  function inGrp(slug, sub) { return S.cat.products.filter(function (p) { var c = p.cat || {}; return c.main === slug && (!sub || (sub === "_" ? !c.sub : c.sub === sub || (p.subs || []).indexOf(sub) > -1)); }); }   // subs: zusätzliche Unterkategorien (Caps auch unter Accessoires)
  function subsOf(g) { var l = g.subs.map(function (x) { return { slug: x.slug, name: x.name, n: inGrp(g.slug, x.slug).length }; }).filter(function (x) { return x.n; }), rest = inGrp(g.slug, "_").length;
    if (rest) l.push({ slug: "_", name: "Weitere", n: rest }); return l; }
  function visGroups() { return (S.cat.groups || []).filter(function (g) { return inGrp(g.slug).length; }); }
  function sorted(l) { var k = S.sort || "pop", c = l.slice();
    if (k === "neu") c.sort(function (a, b) { return (b.added || "") < (a.added || "") ? -1 : (b.added || "") > (a.added || "") ? 1 : 0; });
    else if (k === "az") c.sort(function (a, b) { return String(a.title).localeCompare(String(b.title), "de"); });
    else c.sort(function (a, b) { return (b.best ? 1 : 0) - (a.best ? 1 : 0) || (b.pop || 0) - (a.pop || 0); });
    return c; }
  function fltd(l) { var f = S.flt || {}; return l.filter(function (p) { return (!f.best || p.best) && (!f.neu || isNew(p)) && (!f.des || p.designer); }); }
  // KI-Produktsuche: findet Produkte, die anders heißen als gesucht (Claude am Server, Ergebnis je Anfrage gemerkt)
  var AIS = {}, aiT = null, aiBusy = "";
  function aiKick(q, local) {
    clearTimeout(aiT); var k = q.toLowerCase(); if (AIS[k]) return aiPaint(q, local);
    aiT = setTimeout(function () { if (S.q.trim() !== q) return; aiBusy = q; aiPaint(q, local);
      api("/print/api/ai/search", { q: q }).then(function (j) { AIS[k] = j && j.ok ? j : { keys: [] }; }, function () { AIS[k] = { keys: [] }; }).then(function () { aiBusy = ""; if (S.q.trim() === q) aiPaint(q, local); }); }, AI_WAIT);
  }
  function aiPaint(q, local) {
    var el = document.getElementById("psAi"), none = document.getElementById("psNone"); if (!el) return; var r = AIS[q.toLowerCase()];
    if (!r) { el.innerHTML = aiBusy === q && !none ? '<p class="pd-muted ps-ai-busy"><span class="ps-spin"></span> KI sucht weitere passende Produkte …</p>' : ""; return; }
    var ps = (r.keys || []).map(function (k) { return S.cat.products.filter(function (p) { return p.key === k; })[0]; }).filter(function (p) { return p && (local || []).indexOf(p.key) < 0; });
    if (none) none.innerHTML = ps.length ? "Keine direkten Treffer für „" + esc(q) + "“ – aber das hier passt wahrscheinlich:" : 'Nichts gefunden – probier einen anderen Begriff, ' + catA("", "", "ps-link", "stöbere in den Kategorien") + ' oder <a class="ps-link" href="#" data-chat-open>frag uns</a>.';
    el.innerHTML = ps.length ? '<h3 class="ps-grp-h">✨ Passend zu deiner Suche <span>' + esc(r.hint || "Vorschläge unserer KI") + '</span></h3><div class="ps-pcs">' + ps.map(cardSm).join("") + "</div>" : "";
    if (ps.length && typeof fromObserve === "function") fromObserve();
  }
  // Sortieren als Knopf (natives Auswahlfeld unsichtbar darüber) – Kategorien und Suchtreffer gleich (Simon 15.11.2026)
  function sortBtn() { var SL = { pop: "Beliebt", neu: "Neu", az: "A–Z" }, so = SL[S.sort] ? S.sort : "pop";
    return '<label class="ps-cv-sort"><span class="ps-cv-sl">Sortieren</span><span class="ps-cv-sv" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg><b>' + SL[so] + '</b></span><select data-sort aria-label="Sortieren">' + Object.keys(SL).map(function (k) { return '<option value="' + k + '"' + (k === so ? " selected" : "") + ">" + SL[k] + "</option>"; }).join("") + "</select></label>"; }
  function gridHtml() {
    var qq = S.q.trim();
    if (qq) { var ql = qq.toLowerCase(), l0 = S.cat.products.filter(function (p) { return prodMatch(p, ql); }), l = !S.sort || S.sort === "pop" ? relSort(l0, ql) : sorted(l0);   // Suche: Standard-Sortierung = Relevanz
      if (l.length < 6 && qq.length >= AI_MIN) setTimeout(function () { aiKick(qq, l.map(function (p) { return p.key; })); }, 0);   // wenig Treffer → KI-Suche ergänzt
      return (l.length ? '<div class="ps-cv-bar ps-qbar"><p class="ps-cv-n">' + l.length + " Treffer für „" + esc(qq) + "“</p>" + sortBtn() + '</div><div class="ps-pcs">' + l.map(cardSm).join("") + "</div>"
      : '<p class="pd-muted" id="psNone" style="padding:20px 0">Keine direkten Treffer – ' + (qq.length >= AI_MIN ? "unsere KI sucht passende Produkte …" : 'probier einen anderen Begriff, ' + catA("", "", "ps-link", "stöbere in den Kategorien") + ' oder <a class="ps-link" href="#" data-chat-open>frag uns</a>.') + "</p>") + '<div id="psAi"></div>'; }
    var g = S.group && grpOf(S.group);
    if (!g) {   // Übersicht: Bestseller + Kategorien mit Unterkategorien
      var top = S.cat.products.filter(function (p) { return p.best; }).sort(function (a, b) { return (b.pop || 0) - (a.pop || 0); }).slice(0, 10);
      return (top.length ? '<section class="ps-pov-best"><h3 class="ps-grp-h">★ Bestseller <span>die meistbestellten Produkte</span></h3><div class="ps-pcs row">' + top.map(cardSm).join("") + "</div></section>" : "") +
        '<h3 class="ps-grp-h">Alle Kategorien</h3><div class="ps-povg">' + visGroups().map(function (x) { var n = inGrp(x.slug).length, subs = subsOf(x).sort(function (a, b) { return b.n - a.n; }), more = subs.length > 5;
          return '<div class="ps-pov">' + catA(x.slug, "", "ps-pov-h", '<span class="ci">' + (imgOk(x.img) ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : "") + '</span><span class="ct"><b>' + esc(x.name) + "</b><small>" + n + " Produkte</small></span>") +
            '<ul>' + subs.slice(0, 5).map(function (y) { return "<li>" + catA(x.slug, y.slug === "_" ? "_" : y.slug, "", esc(y.name) + "<span>" + y.n + "</span>") + "</li>"; }).join("") + "</ul>" +
            catA(x.slug, "", "ps-link ps-pov-all", (more ? "Alle " + subs.length + " Bereiche · " : "Alle ") + n + " Produkte →") + "</div>"; }).join("") + "</div>";
    }
    var subs2 = subsOf(g), sub = subs2.filter(function (x) { return x.slug === S.sub; })[0], base = inGrp(g.slug, sub ? sub.slug : ""), f = S.flt || {};
    var clothOn = g.slug === "clothing-textile" && (!S.sub || S.sub === "clothing"), cgIt = clothOn && S.cg ? clothFind(S.cg) : null, cgTop = "";
    if (cgIt) { var ck = clothKeys(cgIt); base = S.cat.products.filter(function (p) { return ck.indexOf(p.key) > -1; }); var cgGrp = CLOTH[S.cg.split(":")[0]];
      cgTop = '<nav class="ps-cg-crumb"><button type="button" class="ps-link" data-cg="">← Alle Bekleidung</button> <span>' + esc(cgGrp.name) + " › <b>" + esc(cgIt.n) + "</b></span></nav>"; }
    else if (clothOn) cgTop = clothSecs() + '<h3 class="ps-grp-h">Alle Produkte</h3>';
    var l2 = sorted(fltd(base));
    var side = '<nav class="ps-cv-side" aria-label="Unterkategorien">' + catA(g.slug, "", "", "Alles in " + esc(g.name) + "<span>" + inGrp(g.slug).length + "</span>", ' aria-current="' + !sub + '"') +
      subs2.map(function (x) { return catA(g.slug, x.slug, "", esc(x.name) + "<span>" + x.n + "</span>", ' aria-current="' + (sub === x) + '"'); }).join("") +
      '<div class="ps-cv-oth"><small>Weitere Kategorien</small>' + visGroups().filter(function (x) { return x !== g; }).map(function (x) { return catA(x.slug, "", "", esc(x.name)); }).join("") + "</div></nav>";
    var chip = function (k, t, n) { return n ? '<button type="button" class="ps-fchip" data-flt="' + k + '" aria-pressed="' + !!f[k] + '">' + t + "</button>" : ""; };
    var bar = '<div class="ps-cv-bar"><span class="ps-cv-n">' + l2.length + " Produkt" + (l2.length === 1 ? "" : "e") + '</span><div class="ps-cv-chips">' + chip("best", "★ Bestseller", base.some(function (p) { return p.best; })) + chip("neu", "Neu", base.some(isNew)) + chip("des", "Online-Designer", base.some(function (p) { return p.designer; })) + "</div>" +
      sortBtn() + "</div>";
    return '<div class="ps-cv">' + side + '<div class="ps-cv-main">' + cgTop + bar + (l2.length ? '<div class="ps-pcs">' + l2.map(cardSm).join("") + "</div>" : '<p class="pd-muted" style="padding:20px 0">Keine Produkte mit diesen Filtern – <button type="button" class="ps-link" data-flt="">Filter zurücksetzen</button>.</p>') + "</div></div>";
  }
  // Bekleidung wie beim Druckpartner (Wunsch Simon 05.11.2026): „Kleidung nach Typ“ und „Kleidung nach Marke“ mit Bildern und Produktlisten aus dessen CMS (Stand 05.11.2026)
  var CLOTH = {"type":{"name":"Kleidung nach Typ","img":"18QTs3nOrHIFd9gYXPlXxD/d1d9da3e1b1720e2574a4274f1aac86f/Kleding-per-type.jpg","items":[{"s":"t-shirts","n":"T-Shirts","img":"7CaHb90Wwud6YT5D09GTfI/d18b28604991e8fd2919246678260406/Category-type_tshirts.jpg","k":["t-shirt-budget-1","t-shirt-budget-9","t-shirt-budget-4","t-shirt-budget-8","t-shirt-budget-7","t-shirt-budget-3","t-shirt-budget-10","t-shirt-budget-5","t-shirt-basic-workwear-1","t-shirt-basic-1","t-shirt-basic-3","t-shirt-basic-9","t-shirt-basic-8","t-shirt-basic-4","t-shirt-basic-7","t-shirt-basic-6","t-shirt-premium-12","t-shirt-premium-10","t-shirt-premium-9","t-shirt-premium-6","t-shirt-premium-8","t-shirt-premium-5","t-shirt-premium-1","t-shirt-premium-13","t-shirt-premium-11","t-shirt-premium-7","t-shirt-premium-4"]},{"s":"polos","n":"Poloshirts","img":"4f6BKzWWGy0AkRKzO7ZxEH/b1731a68155086305e34d0467d52da12/Category-type_polo.jpg","k":["polo-budget-8","polo-budget-7","polo-budget-6","polo-budget-5","polo-budget-4","polo-budget-3","polo-budget-1","polo-budget-10","polo-basic-2","polo-budget-9","polo-budget-2","polo-basic-9","polo-basic-8","polo-basic-4","polo-basic-7","polo-basic-6","polo-basic-5","polo-premium-1","polo-premium-6","polo-premium-5","polo-premium-4","polo-premium-3","polo-premium-2","polo-premium-7"]},{"s":"sweaters","n":"Sweatshirts","img":"3exRDgGFqFrVvfOvFpogLj/3c640abd84a3b6ae95b00acbda5f6d92/Category-type_sweats.jpg","k":["zipped-sweater-budget-1","sweater-budget-2","sweater-budget-8","sweater-basic-2","sweater-budget-7","sweater-budget-6","sweater-budget-5","sweater-budget-4","sweater-budget-3","sweater-premium-2","zipped-sweater-basic-1","sweater-basic-1","sweater-basic-3","sweater-basic-6","zipped-sweater-basic-3","zipped-sweater-basic-2","sweater-basic-5","sweater-basic-4","sweater-premium-5","sweater-premium-1","sweater-premium-8","sweater-premium-4","sweater-premium-3","sweater-premium-7","sweater-premium-6"]},{"s":"hoodies","n":"Hoodies","img":"4fiZIKVT4Z9J3HFgOeq2Fh/ba45d21b54c059e8b54b3f1243805c72/Category-type_hoodie.jpg","k":["hoodie-budget-8","hoodie-basic-2","hoodie-budget-2","zipped-hoodie-budget-3","zipped-hoodie-budget-2","zipped-hoodie-budget-1","hoodie-premium-2","hoodie-budget-4","hoodie-budget-3","hoodie-budget-7","zipped-hoodie-budget-5","hoodie-budget-6","hoodie-budget-5","zipped-hoodie-budget-4","hoodie-basic-3","zipped-hoodie-basic-1","hoodie-basic-1","zipped-hoodie-basic-4","zipped-hoodie-basic-3","zipped-hoodie-basic-2","hoodie-basic-6","hoodie-basic-5","hoodie-basic-4","hoodie-premium-1","hoodie-premium-9","hoodie-premium-8","zipped-hoodie-premium-2","zipped-hoodie-premium-1","hoodie-premium-4","zipped-hoodie-premium-3","hoodie-premium-5","zipped-hoodie-premium-4","hoodie-premium-7","hoodie-premium-6"]},{"s":"vesten","n":"Zip-Hoodies","img":"4RtyPMW3zjqaEoZKXtWzU7/be3085541fddc3dd40d5562a7ff0be1d/Category-zipped-hoodies.jpg","k":["zipped-sweater-budget-1","zipped-hoodie-budget-1","zipped-hoodie-budget-2","zipped-hoodie-budget-3","zipped-hoodie-budget-5","zipped-hoodie-budget-4","zipped-hoodie-premium-3","zipped-hoodie-premium-2","zipped-hoodie-premium-1","zipped-hoodie-premium-4","zipped-sweater-basic-2","zipped-sweater-basic-3","zipped-sweater-basic-1","zipped-hoodie-basic-2","zipped-hoodie-basic-3","zipped-hoodie-basic-4","zipped-hoodie-basic-1"]}]},"brand":{"name":"Kleidung nach Marke","img":"4lBfRpfnpvzkk2OWDdJ02D/59971c00c58879338235aa40c2c97d94/Brands.jpg","items":[{"s":"stanley-stella","n":"Stanley/Stella","img":"OUFtDsdnR87eUziigCpP3/394167d10d7c1e979885bff2517dfd91/Category-brand_StanleyStella.jpg","k":["t-shirt-premium-12","t-shirt-premium-1","polo-premium-2","sweater-premium-1","hoodie-premium-1","sweater-premium-4","sweater-premium-3","sweater-premium-8","hoodie-premium-9","hoodie-premium-8","zipped-hoodie-premium-2","zipped-hoodie-premium-1","hoodie-premium-4","polo-premium-7","t-shirt-premium-13","t-shirt-premium-11","t-shirt-premium-7","t-shirt-premium-4"]},{"s":"jack-and-jones","n":"Jack&Jones","img":"iJ4ONQUjWwf3FfugOj55j/500bcdd04137296a159a73b58ffed736/Category-brand_Jack-and-jones.jpg","k":["zipped-hoodie-premium-3","hoodie-premium-5","polo-premium-3","t-shirt-premium-8","t-shirt-premium-5","sweater-premium-5"]},{"s":"teejays","n":"Tee Jays","img":"7fIWqmbpSVVIa2o7Ea2omw/df3470694b4618967606c83d2671020a/Category-brand_TeeJays.jpg","k":["sweater-premium-7","sweater-premium-6","zipped-hoodie-premium-4","hoodie-premium-7","hoodie-premium-6","polo-premium-6","polo-premium-5","polo-premium-4","t-shirt-premium-10","t-shirt-premium-9","t-shirt-premium-6"]},{"s":"clique","n":"Clique","img":"40zYW7xoHl7VExpvuk4Oml/1e3cc9f3ece96b3d3eec681cac32d293/Category-brand_Clique.jpg","k":["sweater-basic-6","sweater-basic-5","zipped-sweater-basic-2","zipped-sweater-basic-3","sweater-basic-4","zipped-hoodie-basic-4","zipped-hoodie-basic-3","zipped-hoodie-basic-2","hoodie-basic-6","hoodie-basic-5","hoodie-basic-4","polo-basic-9","polo-basic-8","polo-basic-4","t-shirt-basic-9","t-shirt-basic-8","t-shirt-basic-4"]},{"s":"russell","n":"Russell","img":"2LVfBnoDtqv6CwUzwbYd7Y/cf2901e4c95b4de5d3b347faf0789247/Category-brand_Russel.jpg","k":["t-shirt-basic-5","t-shirt-basic-7","t-shirt-basic-6","hoodie-basic-1","sweater-basic-1","polo-premium-1","zipped-sweater-basic-1","sweater-basic-3","hoodie-basic-3","zipped-hoodie-basic-1","polo-basic-7","polo-basic-6","polo-basic-5"]},{"s":"b-and-c","n":"B&C","img":"4AaOh0QmmA0s4XNQRA9alX/bdc930a7a2e102d55fd4b1a1a0013acb/Category-brand_B-and-C.jpg","k":["hoodie-premium-2","sweater-premium-2","polo-budget-1","t-shirt-basic-1","t-shirt-budget-1","zipped-hoodie-budget-3","zipped-hoodie-budget-2","zipped-hoodie-budget-1","hoodie-budget-4","hoodie-budget-3","sweater-budget-5","sweater-budget-4","sweater-budget-3","polo-budget-5","t-shirt-basic-workwear-1","polo-budget-3","hoodie-premium-3","polo-budget-4"]},{"s":"gildan","n":"Gildan","img":"1pBDMtMrvl0kLD46w4vYc6/c3f21fd401eb1c7e409ee9358e73073b/Category-brand_Gildan.jpg","k":["t-shirt-budget-7","sweater-budget-7","sweater-budget-6","zipped-hoodie-budget-5","hoodie-budget-7","hoodie-budget-6","hoodie-budget-5","polo-budget-8","polo-budget-7","polo-budget-6","t-shirt-budget-9","t-shirt-budget-4","t-shirt-budget-8","zipped-hoodie-budget-4"]},{"s":"fruit-of-the-loom","n":"Fruit Of The Loom","img":"3XrIpsVdJ22LWBGRX4eRqc/20b6752f661a6f7dba3fcc55f2298e57/Category-brand_Fruit-of-the-loom.jpg","k":["t-shirt-basic-3","t-shirt-budget-5","hoodie-basic-2","hoodie-budget-2","sweater-basic-2","sweater-budget-2","polo-basic-2","polo-budget-2","t-shirt-budget-3","zipped-sweater-budget-1","sweater-budget-8","hoodie-budget-8","polo-budget-10","polo-budget-9","t-shirt-budget-10"]}]}};
  function clothImg(img, w) { return "/print/bild/ez9mp376cw6o/" + img + "?fm=webp&w=" + w + "&q=78"; }
  function clothKeys(it) { var have = {}; S.cat.products.forEach(function (p) { have[p.key] = 1; }); return it.k.filter(function (k, i, a) { return have[k] && a.indexOf(k) === i; }); }
  function clothFind(id) { var m = String(id || "").split(":"), g = CLOTH[m[0]]; return g ? g.items.filter(function (x) { return x.s === m[1]; })[0] || null : null; }
  function clothSecs() {
    var sec = function (key, id) { var g = CLOTH[key], its = g.items.map(function (x) { return { x: x, n: clothKeys(x).length }; }).filter(function (y) { return y.n; }); if (!its.length) return "";
      return '<section class="ps-cg" id="' + id + '"><h3 class="ps-grp-h">' + esc(g.name) + " <span>(" + its.length + ")</span></h3><div class=\"ps-cg-row" + (key === "brand" ? " br" : "") + '">' + its.map(function (y) {
        return '<button type="button" class="ps-cg-t" data-cg="' + key + ":" + esc(y.x.s) + '"><span class="im"><img src="' + esc(clothImg(y.x.img, 800)) + '" alt="" loading="lazy"></span><b>' + esc(y.x.n) + " <small>(" + y.n + ")</small></b></button>"; }).join("") + "</div></section>"; };
    return sec("type", "psCgType") + sec("brand", "psCgBrand");
  }
  // Themenwelten wie beim Druckpartner (Wunsch Simon 05.11.2026): Bild, Name, Produkte (Stand 05.11.2026, Österreich); m = Saison-Monate für die Startseite
  var THEMES = [{"s":"christmas","n":"Weihnachten","img":"0aOog76nmn6FhBJknU1Ci/6faaecd497cc7476bba5d011dfc0d42b/2026-EOY-General-header.jpg","k":["cotton-bags-drawstring","gift-bag-bow","satin-bag","pillow-packs-kraft","magnetic-gift-boxes-handles","chocolate-christmas-sleeve","table-flag","polystone-block-stand","wine-packaging","slider-boxes","wineboxes-pet-felt"],"m":[10,11,12]},{"s":"new-years-resolutions","n":"Neujahrsvorsätze","img":"GiXms4r1bRjzeyWn0sm9C/9cbf8290b24c869cf339e848d9daa213/NYR_2025-desktop_header_1250x640.jpg","k":["canvas-print-floating-frame","enamel-mug","sticky-notes","framed-posters","mini-backpack","tritan-rvs-bottle","carafes","budget-pen-bar","sports-bags","wooden-block-stand","desk-pads","cube-notes","whiteboards-premium","cotton-notebook","textmarker","presentation-folders"],"m":[12,1]},{"s":"office-theme","n":"Büro","img":"1Pi916vfFzACI3JKQMNSQA/ac153f759cea6575a4e3a1276c17d870/Webapp-dashboard__back_to_work32.jpg","k":["business-stationery","businesscard-boxes","luxurious-businesscards","blocknotes","multiloft-businesscards","printed-letterheads","printed-envelopes","board-backed-envelopes","all-over-printed-envelopes","air-cushion-envelopes","sticky-notes","cube-notes","carbon-copy-pads","carbon-copy-pads-loose","latte-mug-small","stamps_colop_printer","stamps_colop_eos","stamps_trodat_proffesional","stamps_trodat_printy","stamps_colop_expert","stamps","stamps_colop_classic","presentation-folders","ring-binders","acoustic-deskdividers","desk-pads","bureau-calendar","mousepad-inserts","mousepad-hardtop","tabs","whiteboards-premium","whiteboard-kits","blueprints","pencil-case","colored_pencils","pencil_wood","carpenter_pencil","pencil_eraser","textmarker","namebadges","printing-paper","ruler","folding-rulers"],"m":null},{"s":"interior-and-decoration-theme","n":"Inneneinrichtung & Dekoration","img":"2ibMqfoBUmUT1VQVAUKCyt/ca4f07485408dc3461362f74525a267a/Walldeco.jpg","k":["towel-all-over-1","towel","big-towels","sport-towels","beach-towels","guest-towels","splashback","textile-placemats","placemats","tablecloth","blanket-fleece-3","blanket-all-over-1","cushions","enamel-mug","colored-mug","latte-mug-small","cotton-tote-bags-all-over","felt-shopping-bags","canvas-shopping-bags","bunting-flags","fut-cards","lifesizers","wall-graphics","window-sticker","floor-mat-all-over","mats","play-mat","bath-mat","indoor-carpet","acoustic-deskdividers","acoustic-roomdividers","acoustic-hanging-frames","acoustic-wall-frames","pet-felt-letters","plates","drinking-glasses","beer-glasses","wine-glasses","shot-glasses-set","snack-board","snap-frames-colour","snap-frames-led","hand-soap-bottle","hand-lotion-bottle","fragrance-sticks","induction-protectors","coffee-sets","lunch-boxes","nameplates","polystone-block-stand","posterclamp","whiteboards-premium","free-standing-led-frames","window-curtains","duvet-covers","ceramic-tiles"],"m":null},{"s":"new-and-updated","n":"Produktneuheiten und Updates","img":"CQkqPP5OPHVx2wSMj2MdA/397f9085960d15c2fb822daf7d8a4577/New_arrivals_-_desktop_header_1250x640.jpg","k":["pavement-signs-city","rvs-travelbottle","satin-bag","smartfold-luxury-paper-bags","napkin-rings","stanley-quencher-1200ml","salty-mini-pretzels","snack-board","luxury-chocolate-boxes","box-with-lid","non-woven-banner","paper-bags-flap-closure"],"m":null},{"s":"hospitality-industry","n":"Gastgewerbe","img":"3OejiM0ZdW27yWG06vEQy1/58bdcf86abcc9eda70fb86099ae09f67/hospitality-header2.jpg","k":["consumption-vouchers","ice-cream-cups-offset","placemats","coffee-cookies","coffee-sets","tea-sets","drinking-glasses","wine-glasses","carafes","plates","paper-coasters","menus","wooden-block-stand","cutlery-pouches","napkin-wrapper","all-over-laminated-stapled-magazines","snack-trays","snack-boxes","burger-boxes","french-fries-boxes","cone-bags","cube-boxes","lunch-boxes-with-handle","ersatz-paper","food-wrappers","bamboo-skewer","flag-skewer","food-box","beer-glasses","tissue-paper","paper-bag-flat-loop","paper-bag","paper-food-bag","paper-bags-twisted-offset","pizza-slice-holders","reusable-cups","reusable-hotcups","polystone-block-stand","spandex-table-covers","beer-mats","slipcases","card-sleeve-flipcover","pvc-cards","giftcard-holders","tablecloth-indoor","tablecloth","table-flag","display-standing-triangle"],"m":null},{"s":"events","n":"Veranstaltungen im Freien","img":"6QUPYhBfv1r0ffEFuw0aYn/30d7ca0fe92457cadc0673c0a275c544/Events_outdoor_-_Banner_1250x640px__1_.jpg","k":["carrying-trays","maps","z-folds"],"m":null},{"s":"sale","n":"Point of sale","img":"3AV4IPvMzkqCCn2xMY6TOv/1a9b9de63ae1e8c60782a1cd83031d33/desktop_header_1250x640.jpg","k":["fabrics","pavement-board","display-cube","labels-on-roll","shelf-strips","hangtags","window-sticker","ceiling-hanger","wobblers","totem-displays","real-estate-signs","pavement-signs-swing-base","pavement-signs-water-tank","pavement-signs-a-board","stackable-pos-displays","pyramid-corner-shelf","round-tier-shelf","display-cards","sticker-vinyl","floor-decal","wall-graphics"],"m":null},{"s":"verkiezingsdrukwerk-de","n":"Wahldruck","img":"ydqhS3F0BEJqNfc1ZPhtY/e332485004085f1aa874d3bab1df3acf/Elections-DE-webapp-template-hero.jpg","k":["floor-decal","sticker-vinyl","car-stickers","wall-graphics","window-sticker","buttons","all-over-laminated-stapled-magazines","all-over-laminated-wire-o-magazines","bounded-magazines","beachflags","wire-o-desk-calendars","tote-bags-with-all-over-printing","a-displays","pavement-board"],"m":null},{"s":"summer-theme","n":"Sommer","img":"3xGSsDmU5rbFZA36VNzxjl/f9f310d68598983775d0f0cdc9965b0e/2026_summer-setting_header_FULL.jpg","k":["portable-electrical-fans","inflatable-hammocks","jude-rpet-drinkingbottle","colour-mix-sunglasses","bamboo-sunglasses","rpet-sunglasses","wireless-speaker","travel-pillow","beach-tennis-set","beach-towels","sunscreen","beach-balls","deckchair","towel-all-over-1","bamboo-straw","aftersun-mousse","non-woven-cooler-bags","luggage-tags","rvs-straw","frisbee","sunscreen-key-chain","hammock-polycotton","polyester-beach-bags","canvas-beach-bags","sunglasses","tumbler-with-handle-stainless-steel","tumbler-with-handle","fan","fan-rainbow","bucket-hats","jbl-go-essential","sun-visor","cotton-strap-beach-bags","loop-rpet-drinking-bottle","avery-rpet-drinking-bottle","shaker-drinking-bottle","micro-deckchair","playing-cards","flip-flops"],"m":[5,6,7,8]},{"s":"duurzaam-de","n":"Nachhaltig","img":"6laCMCshz4v7I7i29yyFcA/7de8f0a187c706389a66c226f56bf6fc/Earth_Day_-_Banner_1250x640px__2_.jpg","k":["lifesizers","paper-air-cushion-envelopes","growing-paper-cards","dispa","paper-mailbag","paper-food-bag","fairtrade-cotton-tote-bag","paper-mailbag-inkjet","recycled-bag","vinga-drinking-bottle","rpet-bamboo-bottle","tacx-shiva-o2-500","happy-pens-recycled","jute-bag-cotton","cork-notebook","luxury-paper-bag-straw","luxury-paper-bag-recycled","cardboard-roller-banners","cardboard-photo-frame","acoustic-filling","cotton-notebook","bamboo-straw","alicante-bamboo-pen","powerbank-bamboo","glass-bamboo-teabottle","colored_pencils"],"m":null},{"s":"sportevent-at","n":"Sportevents","img":"1v0XXTQMIYcXelB8WMsknb/31c7e6b358688afb85f0b1d153fe96f3/App_header_3400x1480__2_.jpg","k":["beer-mats","stick-flags","grs-pp-sunglasses","rpet-sunglasses","cotton-gymsac","sport-shirt-budget-2","sky-dancers","buttons","polyester-gymsac","sport-shirt-basic-2","sport-shirt-premium-2","sport-shirt-basic-1","waterproof-posters","self-adhesive-posters","neon-posters","reusable-cups","bunting-flags","coffee-paper-cups","menus","fut-cards","duo-knitted-scarf","bamboo-sunglasses","colour-mix-sunglasses","aftersun-mousse","sun-visor","sunscreen","sunscreen-key-chain","non-woven-cooler-bags","cushions","coaster-opener","sports-wristbands","tyvek-wristbands","vinyl-wristbands","plastic-wristbands","woven-wristbands","holographic-wristbands","bottle-opener","key-ring-bottle-opener","bucket-hats","disposable-rain-poncho","beach-balls","polartherm-tassel-scarf","blanket-all-over-1","reusable-hotcups","reusable-cups-all-over","rvs-straw","carrying-trays","flat-cut-letters","facade-letters","paper-coasters","safety-vests","beach-towels","sport-towels","trainingsvest","poke-bowls","cone-bags","floor-mat-all-over","beer-crate","blanket-fleece-3","lifesizers","basic-cap","mesh-cap","snapback-cap","sunglasses","facade-flags","pole-flags","kiosk-flag","vertical-pole-flags","banner-flags","flag-skewer","beer-glasses","boerke-beer-glass-33cl","allegra-wine-glass-35cl","subyard-safety-buckle","subyard-buckle","subyard-safety","basic-m3l","bottleopener-m3l","silver-cap-flat-electronic","color-cap-flat-electronic","mousepad-hardtop","mousepad-inserts","pavement-signs-water-tank","pavement-signs-a-board","pavement-signs-swing-base","pavement-signs-water-tank-premium","pavement-sign-posters"],"m":null},{"s":"valentine","n":"Valentinstag","img":"270PsxKfgAT3m7PmHxZR4t/9fbef5b607defe22636246b1bf0fd36d/Email_header_valentine2026_-facac7.jpg","k":["chocolates","ribbon","chocolate-heart-sleeve","gift-bag-bow","satin-bag","bathrobe","photo-tiles","wall-circles","giftcard-holders","gift-wrapping","gift-bag","heart-can","lip-balm","sublimation-puzzles-heart-shaped","premium-socks","chocolate-boxes","cube-boxes","tea-sets","trolley","wine-glasses","ceramic-tiles","allegra-wine-glass-35cl"],"m":[1,2]},{"s":"pasen-de","n":"Ostern","img":"7prm8ALHqBYKYb4bi9VQKf/4db9dc0b66122964ab0ff313ba8bc98e/Header_app_3400x1480.jpg","k":["celebrations-box","growing-paper-cards","choco-chick-easter","choco-truffle-easter","choco-eggs-jar-easter","choco-eggs-box-easter","choco-bar-easter","choco-eggs-bag-easter","picnic-blanket"],"m":[2,3,4]}];
  function themeKeys(t) { var have = {}; S.cat.products.forEach(function (p) { have[p.key] = 1; }); return t.k.filter(function (k) { return have[k]; }); }
  function themeN(t) { return t.s === "christmas" && S.cat.xmas && S.cat.xmas.n ? S.cat.xmas.n : themeKeys(t).length; }
  function themeHref(t) { return t.s === "christmas" && S.cat.xmas ? "/print/weihnachten" : "/print?produkte&thema=" + encodeURIComponent(t.s); }
  function themeImg(t, w) { return "/print/bild/ez9mp376cw6o/" + t.img + "?fm=webp&w=" + w + "&q=75"; }
  /* Shoppen nach Marken (Simon 17.12.2026): Startseite nach den Themen – Flexfit, BIC, dann 4 Kleidungsmarken; jede Kachel führt zur Auswahl (nie direkt ins Produkt).
     Eigene Marken: eigene Markenseite /print?produkte&marke=<s> mit allen Produkten (Schlüssel-Präfix – neue BIC-Produkte erscheinen automatisch);
     Kleidungsmarken: die bestehende Auswahl „Kleidung nach Marke“ (CLOTH.brand). */
  var BRANDS = [
    { s: "flexfit", n: "Flexfit", rx: /^flexfit-/, d: "Original Flexfit Caps – mit deinem Logo bestickt, schon ab 1 Stück: Flexfit 6277, Trucker und Snapback." },
    { s: "bic", n: "BIC", rx: /^(feuerzeug-bic-|bic-)/, d: "Original BIC Werbeartikel mit deinem Logo: Feuerzeuge, Kugelschreiber, Bleistifte, Marker und mehr." },
    { s: "stanley-stella", cg: 1 }, { s: "fruit-of-the-loom", cg: 1 }, { s: "jack-and-jones", cg: 1 }, { s: "gildan", cg: 1 }];
  var BRAND_V = "20261218";   // Stand der Markenbilder (Cache) – bei neuen marke-*.jpg erhöhen
  function brandCloth(b) { return clothFind("brand:" + b.s); }
  function brandKeys(b) { if (b.cg) { var it = brandCloth(b); return it ? clothKeys(it) : []; } return S.cat.products.filter(function (p) { return b.rx.test(p.key); }).map(function (p) { return p.key; }); }
  function brandOf(s) { return BRANDS.filter(function (b) { return b.s === s; })[0] || null; }
  function brandName(b) { var it = b.cg && brandCloth(b); return it ? it.n : b.n; }
  function brandHref(b) { return b.cg ? "/print?produkte&kategorie=clothing-textile&auswahl=brand-" + encodeURIComponent(b.s) : "/print?produkte&marke=" + encodeURIComponent(b.s); }
  function brandTile(b) { var n = brandKeys(b).length; if (!n) return "";
    var img = b.cg ? clothImg(brandCloth(b).img, 800) : "/print/produkte/marke-" + b.s + "-800.jpg?v=" + BRAND_V;   // eigene Marken: Kachel wie bei den Kleidungsmarken (Produkt groß links, Original-Logo rechts, hellgrau)
    return '<a class="ps-tht" href="' + esc(brandHref(b)) + '" data-marke="' + esc(b.s) + '"><span class="im"><img src="' + esc(img) + '" alt="' + esc(brandName(b)) + '" loading="lazy"></span><b>' + esc(brandName(b)) + " <small>(" + n + ")</small></b></a>"; }
  function brandsHomeHtml() { var t = BRANDS.map(brandTile).filter(Boolean); if (t.length < 2) return "";
    return '<section class="ps-hsec ps-brands"><div class="ps-hsec-h"><h2>Shoppen nach Marken</h2></div><div class="ps-thg br">' + t.join("") + "</div></section>"; }
  /* BIC-Markenseite mit Vormenü (Simon 17.12.2026): erst 5 Kategorien, dann die Produkte der Kategorie, im Produkt die Ausführung.
     Zuordnung nach Schlüssel/Titel (neue BIC-Produkte aus dem Abgleich landen über die Produktart automatisch richtig); alles andere – auch Marker/Textmarker und Tipp-Ex –
     unter „Kugelschreiber“, ans Ende sortiert. Adresse /print?produkte&marke=bic&kat=<slug> */
  var BIC_KAT = [["feuerzeuge", "Feuerzeuge", /feuerzeug/i], ["kids-buntstifte", "Kids Buntstifte", /buntstift/i], ["kugelschreiber", "Kugelschreiber", null], ["bleistifte", "Bleistifte", /bleistift/i], ["notizbuch", "Notizbuch", /notizbuch|partner/i]];
  /* bkat vom Server: Auslandsshops haben übersetzte Titel (17.12.2026) */
  var bicKatOf = function (p) { if (p.bkat) return p.bkat; var t = p.key + " " + (p.slugDe || "") + " " + p.title, k = BIC_KAT.filter(function (x) { return x[2] && x[2].test(t); })[0]; return k ? k[0] : "kugelschreiber"; };
  var bicKatTail = function (p) { return /marker|tipp-ex|korrektur/i.test(p.key + " " + p.title) ? 1 : 0; };
  function vBrand(b) {
    var ks = brandKeys(b), l = sorted(S.cat.products.filter(function (p) { return ks.indexOf(p.key) > -1; })); try { document.title = b.n + " mit deinem Logo – alle Produkte | FS Creative Druckshop"; } catch (e) {}
    if (b.s === "bic") {
      var kat = BIC_KAT.filter(function (x) { return x[0] === S.bkat; })[0], head = '<div class="ps-th-head brand"><img src="/print/produkte/marke-' + esc(b.s) + '.jpg?v=' + BRAND_V + '" alt="' + esc(b.n) + '"><div><h1>' + esc(kat ? b.n + " " + kat[1] : b.n) + '</h1><p class="sub">';
      if (!kat) return '<div class="ps-panel ps-prodpanel"><nav class="ps-crumbs" aria-label="Pfad">' + catA("", "", "ps-link", "Alle Produkte") + ' › <span>Marken</span> › <span>' + esc(b.n) + "</span></nav>" + head + esc(b.d) + " Wähle eine Kategorie.</p></div></div>" +
        '<div class="ps-thg br">' + BIC_KAT.map(function (k) { var lk = l.filter(function (p) { return bicKatOf(p) === k[0]; }); if (!lk.length) return "";
          return '<a class="ps-tht" href="/print?produkte&amp;marke=bic&amp;kat=' + esc(k[0]) + '" data-bkat="' + esc(k[0]) + '"><span class="im"><img src="' + esc(lk[0].img || "") + '" alt="' + esc(k[1]) + '" loading="lazy" style="object-fit:contain;background:#f3f3f5"></span><b>' + esc(k[1]) + " <small>(" + lk.length + ")</small></b></a>"; }).join("") + "</div></div>";
      var lk2 = l.filter(function (p) { return bicKatOf(p) === kat[0]; }).sort(function (x, y) { return bicKatTail(x) - bicKatTail(y); });
      try { document.title = b.n + " " + kat[1] + " mit deinem Logo | FS Creative Druckshop"; } catch (e) {}
      return '<div class="ps-panel ps-prodpanel"><nav class="ps-crumbs" aria-label="Pfad">' + catA("", "", "ps-link", "Alle Produkte") + ' › <span>Marken</span> › <a class="ps-link" href="/print?produkte&amp;marke=bic" data-bkat="">' + esc(b.n) + "</a> › <span>" + esc(kat[1]) + "</span></nav>" + head +
        lk2.length + " Produkt" + (lk2.length === 1 ? "" : "e") + " · alle Preise inkl. Versand innerhalb Österreichs.</p></div></div>" + '<div class="ps-pcs">' + lk2.map(cardSm).join("") + "</div></div>";
    }
    return '<div class="ps-panel ps-prodpanel"><nav class="ps-crumbs" aria-label="Pfad">' + catA("", "", "ps-link", "Alle Produkte") + ' › <span>Marken</span> › <span>' + esc(b.n) + "</span></nav>" +
      '<div class="ps-th-head brand"><img src="/print/produkte/marke-' + esc(b.s) + '.jpg?v=' + BRAND_V + '" alt="' + esc(b.n) + '"><div><h1>' + esc(b.n) + '</h1><p class="sub">' + esc(b.d) + " " + l.length + " Produkt" + (l.length === 1 ? "" : "e") + " · alle Preise inkl. Versand innerhalb Österreichs.</p></div></div>" +
      '<div class="ps-pcs">' + l.map(cardSm).join("") + "</div></div>";
  }
  // BIC-Kategorie wählen (Vormenü) – eigene Adresse, Zurück-Taste über popstate
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-bkat]"); if (!a || !S.cat) return; e.preventDefault();
    S.bkat = a.getAttribute("data-bkat") || ""; S.theme = "marke-bic"; S.group = ""; S.cg = ""; S.q = "";
    try { history.pushState({ pg: "produkte" }, "", "/print?produkte&marke=bic" + (S.bkat ? "&kat=" + encodeURIComponent(S.bkat) : "")); } catch (er) {}
    setPage("produkte", false); });
  function goBrand(s) { var b = brandOf(s); if (!b) return false; S.q = ""; S.flt = {}; S.sub = ""; S.bkat = "";
    if (b.cg) { S.theme = ""; S.group = "clothing-textile"; S.cg = "brand:" + b.s; setPage("produkte", false); }
    else { S.theme = "marke-" + b.s; S.group = ""; S.cg = ""; setPage("produkte", false); }
    try { history.pushState({ pg: "produkte" }, "", brandHref(b)); } catch (e) {}
    return true; }
  function themeTile(t, extra) { var hr = themeHref(t);
    return '<a class="ps-tht' + (extra ? " " + extra : "") + '" href="' + esc(hr) + '"' + (hr.indexOf("thema=") > -1 ? ' data-thema="' + esc(t.s) + '"' : "") + '><span class="im"><img src="' + esc(themeImg(t, 800)) + '" alt="" loading="lazy"></span><b>' + esc(t.n) + " <small>(" + themeN(t) + ")</small></b></a>"; }
  function themesVisible() { var mo = new Date().getMonth() + 1; return THEMES.filter(function (t) { return themeN(t) >= 5 && (!t.m || t.m.indexOf(mo) > -1); }); }
  function themesToday() {   // täglich wechselnd: Reihenfolge aus dem Datum gemischt (für alle gleich, Wien)
    var l = themesVisible().slice(), d = Math.floor((Date.now() + 36e5) / 864e5), r = d;
    for (var i = l.length - 1; i > 0; i--) { r = (r * 9301 + 49297) % 233280; var j = Math.floor(r / 233280 * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; }
    return l; }
  function themesHomeHtml() { var l = themesToday(); if (l.length < 2) return ""; var four = l.slice(0, 4), nx = l[4] || l[0], all = THEMES.filter(function (t) { return themeN(t) > 0; }).length;
    return '<section class="ps-hsec ps-themes"><div class="ps-hsec-h"><h2>Themen</h2><a class="ps-link" href="/print?themen" data-themes="1">Alle ' + all + " Themen →</a></div><div class=\"ps-thg\">" + four.map(function (t) { return themeTile(t); }).join("") +
      '<a class="ps-tht more" href="/print?themen" data-themes="1"><span class="im"><img src="' + esc(themeImg(nx, 800)) + '" alt="" loading="lazy"><i aria-hidden="true">+</i></span><b>Alle Themen <small>(' + all + ")</small></b></a></div></section>"; }
  function vThemes() {
    var l = THEMES.filter(function (t) { return themeN(t) > 0; }); try { document.title = "Themen – Druckideen für jeden Anlass | FS Creative Druckshop"; } catch (e) {}
    return '<div class="ps-panel ps-prodpanel"><nav class="ps-crumbs" aria-label="Pfad">' + catA("", "", "ps-link", "Alle Produkte") + ' › <span>Themen</span></nav><h2>' + l.length + ' Themen</h2><p class="sub">Druckideen für jeden Anlass – vom Büro über Gastronomie bis zu Sportevents.</p><div class="ps-thg all">' + l.map(function (t) { return themeTile(t); }).join("") + "</div></div>";
  }
  function vTheme(t) {
    var ks = themeKeys(t), l = sorted(S.cat.products.filter(function (p) { return ks.indexOf(p.key) > -1; })); try { document.title = t.n + " – Druckideen | FS Creative Druckshop"; } catch (e) {}
    return '<div class="ps-panel ps-prodpanel"><nav class="ps-crumbs" aria-label="Pfad">' + catA("", "", "ps-link", "Alle Produkte") + ' › <a class="ps-link" href="/print?themen" data-themes="1">Themen</a> › <span>' + esc(t.n) + '</span></nav>' +
      '<div class="ps-th-head"><img src="' + esc(themeImg(t, 1600)) + '" alt=""><div><h2>' + esc(t.n) + '</h2><p class="sub">' + l.length + ' Produkte · alle Preise inkl. Versand innerhalb Österreichs.</p></div></div>' +
      '<div class="ps-pcs">' + l.map(cardSm).join("") + "</div></div>";
  }
  function vProducts() {
    if (S.theme === "*") return vThemes();
    var br = /^marke-/.test(S.theme || "") && brandOf(S.theme.slice(6)); if (br && !br.cg) return vBrand(br);
    var th =S.theme && THEMES.filter(function (t) { return t.s === S.theme; })[0]; if (th) return vTheme(th);
    var g = S.group && grpOf(S.group), sub = g && S.sub && subsOf(g).filter(function (x) { return x.slug === S.sub; })[0];
    var crumbs = g || S.q.trim() ? '<nav class="ps-crumbs" aria-label="Pfad">' + catA("", "", "ps-link", "Alle Produkte") + (g ? " › " + catA(g.slug, "", "ps-link", esc(g.name)) : "") + (sub ? " › <span>" + esc(sub.name) + "</span>" : "") + "</nav>" : "";
    var h = sub ? sub.name : g ? g.name : "Alle Produkte";
    try { document.title = LAND_T && !S.q.trim() && LAND_T.k === S.group + "|" + S.sub ? LAND_T.t : (S.q.trim() ? "Suche: " + S.q.trim() : h) + (g || S.q.trim() ? "" : " – " + S.cat.products.length + " Drucksachen & Werbeartikel") + " | FS Creative Druckshop"; } catch (e) {}   // Kategorie-Landingpage: SEO-Titel des Servers behalten
    return '<div class="ps-panel ps-prodpanel">' + crumbs + "<h1>" + esc(h) + '</h1><p class="sub">' + (g ? inGrp(g.slug, sub ? sub.slug : "").length + " Produkte" : S.cat.products.length + " Produkte in " + visGroups().length + " Kategorien") + " · alle Preise inkl. Versand innerhalb Österreichs.</p>" +
      '<div class="ps-find"><input type="search" id="psQ" value="' + esc(S.q) + '" placeholder="Produkt suchen, z. B. Flyer, T-Shirt, Banner …" aria-label="Produkt suchen" autocomplete="off"></div><div id="psGrid">' + gridHtml() + "</div></div>";
  }
  // „ab“-Preise erst laden, wenn die Karte in Sichtweite kommt (je 12 pro Anfrage, Server speichert 12 Std.)
  var fromIO = null, fromQ = [], fromT = 0;
  function fromObserve() {
    var els = [].slice.call(root.querySelectorAll("[data-prod] [data-from]")).filter(function (e) { return !(e.getAttribute("data-from") in FROMP); });
    if (fromIO) fromIO.disconnect();
    if (!("IntersectionObserver" in window)) { loadFrom(els.slice(0, 24).map(function (e) { return e.getAttribute("data-from"); })); return; }
    fromIO = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { fromQ.push(x.target.getAttribute("data-from")); fromIO.unobserve(x.target); } });
      clearTimeout(fromT); fromT = setTimeout(function () { var k = fromQ; fromQ = []; if (k.length) loadFrom(k); }, 150); }, { rootMargin: "400px 0px" });
    els.forEach(function (e) { fromIO.observe(e); });
  }
  var LAND_T = null;   // Titel der direkt aufgerufenen Kategorieseite (vom Server, mit Suchbegriffen)
  function navCat(group, sub) {
    S.group = group || ""; S.sub = sub || ""; S.q = ""; S.flt = {}; S.cg = ""; S.theme = "";
    try { history.pushState({ pg: "produkte" }, "", "/print?produkte" + (S.group ? "&kategorie=" + encodeURIComponent(S.group) : "") + (S.sub ? "&unter=" + encodeURIComponent(S.sub) : "")); } catch (e) {}
    if (S.page !== "produkte" || S.step !== 1 || S.view) { S.view = ""; S.page = "produkte"; S.step = 1; }
    render(); window.scrollTo({ top: 0 });
  }
  // Schritt 2: Ausführung
  // Farbfelder: Hex je Farbname (Print.com liefert nur Namen/Produktfotos), englische Namen auf Deutsch
  var COLORS = {"natur": "#efe6d2", "schwarz": "#111111", "rot": "#d7262e", "weiß": "#ffffff", "himmelblau": "#7ec8f2", "rosa": "#f7b6c8", "gelb": "#ffd800", "orange": "#f57c1f", "apfelgrün": "#8cc63f", "lavendel": "#b9a6dc", "blattgrün": "#3a9a3e", "mittelblau": "#2e6fbf", "türkis": "#1fb5b0", "limettengrün": "#b5d334", "kornblumenblau": "#5a7fd6", "nachtblau": "#1b2a4a", "knallgelb": "#ffe500", "hellgrün": "#8fd16b", "knallgrün": "#29c43a", "königsblau": "#1f4fb5", "wildtaube": "#a59c94", "köningsflieder": "#b38fc9", "kakaobraun": "#6b4430", "aquamarin": "#5fd3c4", "babyrosa": "#f9cfdc", "babyblau": "#a9d2f0", "blau": "#1f5fbf", "karamell": "#c0813f", "grün": "#2e9a47", "karibikblau": "#1aa0c8", "marineblau": "#1d2a4d", "pfirsichfarbenes rouge": "#f2a68a", "palisanderholz": "#6d2e2a", "violett": "#6f3aa8", "matt kristallklar": "#e8eef2", "metallic gold": "#c9a54a", "metallic silber": "#bfc3c7", "metallic schwarz": "#2a2a2e", "metallic perle": "#efe9df", "kirschrot": "#b3122c", "lila metallic": "#8b4fb3", "metallic grün": "#2f8f4e", "metallic fuchsie": "#c8237f", "metallic blau": "#2a5db8", "metallic pink": "#ea5aa0", "metallic hellblau": "#7fb8e6", "metallic hellgrün": "#8fcf6a", "metallic lavendel": "#b9a3d8", "metallic königsblau": "#2245a8", "metallic knall orange": "#f26a1b", "metallic limettengrün": "#b2d23a", "metallic roségold": "#d6a08c", "metallic türkis": "#2bb3b1", "metallisch graphit": "#4a4c50", "silber": "#c0c4c8", "azure blue": "#2f9fe0", "bottle green": "#145a3c", "brick red": "#a8352b", "burgund": "#6d1a2c", "classic olive": "#5d6136", "deep navy": "#141d33", "fuchsie": "#d0287f", "grau meliert": "#a4a6a8", "kellygrün": "#1f9a4a", "light graphite": "#6a6d72", "navy": "#1f2a44", "lila": "#7b4bb0", "royal blue": "#1f4fb5", "sunflower": "#ffc423", "anthrazit": "#3a3d42", "blaues eis": "#cfe5f2", "flaschengrün": "#145a3c", "hellblau": "#9fcbee", "leuchtendes orange": "#ff7a1a", "weinrot": "#6e1a2a", "butter": "#f6e7a6", "canyon-rosa": "#d99a86", "baumwoll rosa": "#f4c9d2", "desert braun": "#a07b5a", "dunkelgrau meliert": "#55585c", "dämmerung": "#8a8fb0", "meliert": "#a4a6a8", "fiesta": "#f15a3a", "grün werden": "#5f9a5a", "heritage braun": "#6a4a36", "india ink grau": "#4a4f57", "khaki": "#a99a6c", "natürlich roh": "#efe6d2", "ozeanblau": "#1d6f9e", "salbei": "#a7b59a", "spectra gelb": "#ffe14a", "stiel grün": "#5b8a3a", "türkise monstera": "#2b8a83", "vintage weiß": "#f3efe6", "blue ice": "#cfe5f2", "cream": "#f5eedb", "dusk": "#8a8fb0", "mindful blue": "#4f6f9c", "misty jade": "#a9c9b7", "natural raw": "#efe6d2", "pink joy": "#f2a7c3", "stone": "#cfc6b6", "holzkohle": "#3c3c3e", "cherry red": "#b3122c", "daisy": "#ffd84a", "forest green": "#244a2e", "light_blue": "#9fcbee", "royal": "#1f4fb5", "sand": "#d8c7a3", "sapphire": "#1a74b8", "sport grey": "#9b9ea2", "farbmix luftballon": "conic-gradient(#e63946 0 25%,#ffd60a 0 50%,#2a9d8f 0 75%,#1f4fb5 0)", "farbmix metallic luftballon": "conic-gradient(#c9a54a 0 25%,#bfc3c7 0 50%,#c8237f 0 75%,#2a5db8 0)"}, COLOR_DE = {"azure blue": "Azurblau", "bottle green": "Flaschengrün", "brick red": "Ziegelrot", "classic olive": "Oliv", "deep navy": "Dunkles Marineblau", "light graphite": "Hellgraphit", "navy": "Marineblau", "royal blue": "Royalblau", "sunflower": "Sonnenblumengelb", "blue ice": "Eisblau", "cream": "Creme", "dusk": "Dämmerung", "mindful blue": "Taubenblau", "misty jade": "Jadegrün", "natural raw": "Natur roh", "pink joy": "Pink", "stone": "Stein", "cherry red": "Kirschrot", "daisy": "Gänseblümchengelb", "forest green": "Waldgrün", "light_blue": "Hellblau", "royal": "Royalblau", "sand": "Sand", "sapphire": "Saphirblau", "sport grey": "Sportgrau", "köningsflieder": "Königsflieder", "grün werden": "Frühlingsgrün", "lila metallic": "Metallic Lila"};
  var colKey = function (n) { return String(n || "").trim().toLowerCase(); };
  // Farbnamen mit Zusätzen („Matt hellblau“, „Mattes grün“, „Mat Mocha“, „Metallic Kupfer“): erst exakt, dann ohne Oberflächen-Zusatz, dann längstes enthaltenes Farbwort
  var COLX = { "gold": "#c9a54a", "silber": "#c4c7cc", "kupfer": "#b8703f", "champagner": "#e6d3ad", "mocha": "#7a5643", "mokka": "#7a5643", "altrosa": "#d9a2a6", "moosbirne": "#9aa267", "hellblau": "#9cd0f2", "dunkelblau": "#1d3a6e", "dunkelgrün": "#1f5a35", "bordeaux": "#6b1f2c", "burgund": "#6b1f2c", "beige": "#e5d6bb", "grau": "#9a9a9a", "anthrazit": "#3b3e42", "braun": "#7a4b2a", "pink": "#ec4f9b", "lila": "#8c5bc0", "mint": "#a8e0cc", "creme": "#f3ead6", "petrol": "#1f6f78", "oliv": "#6f7a3a", "koralle": "#f07a6a", "flieder": "#c3a8dd", "sand": "#d9c7a3", "smaragd": "#1f8a5b", "eisblau": "#cfe9f5", "perlmutt": "#efe9e1" };
  var colHex = function (o) { if (o.color) return o.color; var k = colKey(o.name), all = Object.assign({}, COLX, COLORS); if (all[k]) return all[k];
    var b = k.replace(/\b(matte?s?|mat|glänzend|glaenzend|metallic|metallisch|glitzer|transparent|hochglanz|satin|pastell)\b/g, " ").replace(/\s+/g, " ").trim(); if (all[b]) return all[b];
    var hit = Object.keys(all).filter(function (w) { return w.length >= 3 && (" " + b + " ").indexOf(w) > -1; }).sort(function (x, y) { return y.length - x.length; })[0]; return hit ? all[hit] : ""; };
  var colName = function (n) { return COLOR_DE[colKey(n)] || String(n || "").trim().replace(/_/g, " "); };
  function swatches(name, opts, cur, dis, pr) {
    var all = opts, more = 0; if (opts.length > 14 && !(S.swAll || {})[name]) { var ci = opts.findIndex(function (o) { return String(o.slug) === String(cur); }); opts = opts.slice(0, 12); if (ci >= 12) opts.push(all[ci]); more = all.length - opts.length; }
    return '<div class="ps-sws" role="radiogroup" aria-label="' + esc(pr ? pr.title : "Farbe") + '">' + opts.map(function (o) { var hx = colHex(o), nm = colName(o.name), best = pr && isBest(pr, o.slug), lt = /^#(f|e)[0-9a-f]/i.test(hx) || /^#ff[e-f]/i.test(hx);
      var face = hx ? '<i style="background:' + esc(o.color2 && /^#[0-9a-f]{6}$/i.test(o.color2) && /^#[0-9a-f]{6}$/i.test(hx) ? "linear-gradient(135deg," + hx + " 0 58%," + o.color2 + " 58% 100%)" : hx) + '"' + (lt ? ' class="lt"' : "") + "></i>" : imgOk(o.img) ? '<i class="im"><img src="' + esc(o.img) + '" alt="" loading="lazy"></i>' : "<i></i>";
      return '<label class="ps-sw' + (/metallic|metallisch|gold|silber|perle/i.test(o.name) ? " met" : "") + '" title="' + esc(nm) + '"><input type="radio" name="' + esc(name) + '" value="' + esc(o.slug) + '"' + (String(cur) === String(o.slug) ? " checked" : "") + (dis && dis[o.slug] ? " disabled" : "") + ' aria-label="' + esc(nm) + '"><span>' + face + (best ? '<b class="st" aria-hidden="true">★</b>' : "") + "</span><small>" + esc(nm) + "</small></label>"; }).join("") + (more ? '<button type="button" class="ps-swmore" data-swall="' + esc(name) + '">+' + more + " weitere Farben</button>" : "") + "</div>";
  }
  function chips(name, opts, cur, dis) {
    return '<div class="ps-chips" role="radiogroup">' + opts.map(function (o) { var vis = imgOk(o.img) ? '<img src="' + esc(o.img) + '" alt="" loading="lazy">' : o.color ? '<i class="sw" style="background:' + esc(o.color) + '"></i>' : "";
      return '<label class="ps-chip' + (vis ? " vis" : "") + '"' + (o.desc ? ' title="' + esc(o.desc) + '"' : "") + '><input type="radio" name="' + esc(name) + '" value="' + esc(o.slug) + '"' + (String(cur) === String(o.slug) ? " checked" : "") + (dis && dis[o.slug] ? " disabled" : "") + "><span>" + vis + esc(o.name) + "</span></label>"; }).join("") + "</div>";
  }
  // Häufige Bannergrößen als Schnellwahl (cm), nur was das Produkt erlaubt
  var DIMS = [[100, 50], [150, 50], [200, 50], [200, 100], [250, 100], [300, 100], [400, 100], [300, 150], [300, 200], [500, 100]];
  function dimChips() {
    var C = S.prod.custom; if (C.unit !== "cm") return "";
    var ok = DIMS.filter(function (d) { var w = d[0] * 10, h = d[1] * 10; return w >= C.minW && w <= C.maxW && h >= C.minH && h <= C.maxH; }); if (ok.length < 3) return "";
    return '<div class="ps-dimchips" role="group" aria-label="Häufige Größen">' + ok.map(function (d) { var on = +S.custom.w === d[0] && +S.custom.h === d[1];
      return '<button type="button" class="ps-dimc' + (on ? " on" : "") + '" data-dim="' + d[0] + "x" + d[1] + '" aria-pressed="' + on + '">' + d[0] + " × " + d[1] + "</button>"; }).join("") + "</div>";
  }
  function customHtml(inl) {
    var C = S.prod.custom, cm = C.unit === "cm", f = cm ? 10 : 1, u = C.unit, blank = inl && !isCustom(), cv = blank ? { w: "", h: "" } : S.custom;
    return dimChips() + '<div class="ps-row2 ps-dims"><div class="ps-field"><label for="psW">Breite (' + u + ')</label><input id="psW" type="number" inputmode="decimal" min="' + Math.min(C.minW, C.minH) / f + '" max="' + Math.max(C.maxW, C.maxH) / f + '" step="' + (cm ? 1 : 1) + '" value="' + esc(cv.w) + '"' + (blank ? ' placeholder="z. B. ' + (cm ? 200 : 148) + '"' : "") + '></div>' +
      '<div class="ps-field"><label for="psH">Höhe (' + u + ')</label><input id="psH" type="number" inputmode="decimal" min="' + Math.min(C.minW, C.minH) / f + '" max="' + Math.max(C.maxW, C.maxH) / f + '" step="1" value="' + esc(cv.h) + '"' + (blank ? ' placeholder="z. B. ' + (cm ? 100 : 210) + '"' : "") + '></div><button type="button" class="ps-dimswap" data-dimswap="1" aria-label="Breite und Höhe tauschen" title="Hoch-/Querformat tauschen">⇄</button></div>' +
      '<p class="ps-help">Mindestens ' + lenTxt(C.minW, f === 10) + " × " + lenTxt(C.minH, f === 10) + ", höchstens " + lenTxt(C.maxW, f === 10) + " × " + lenTxt(C.maxH, f === 10) + " (Endformat, ohne Beschnitt).</p>" + longerHtml();
  }
  function propHtml(pr, v) {
    if (!propVisible(pr, v)) return "";
    var opts = optsOf(pr, v), dis = disabledOf(pr), cur = opts.filter(function (o) { return o.slug === S.sel[pr.slug]; })[0];
    var vis = opts.some(function (o) { return imgOk(o.img) || o.color; });
    var ctl = opts.length <= 6 || (vis && opts.length <= 12) ? chips("prop:" + pr.slug, opts, S.sel[pr.slug], dis)
      : selectHtml(pr, opts, dis);
    return '<fieldset class="ps-opt"><legend>' + esc(pr.title) + "</legend>" + ctl + (cur && cur.desc ? '<p class="ps-help">' + esc(cur.desc) + "</p>" : "") + (pr.slug === "size" && isCustom() ? customHtml() : "") + "</fieldset>";
  }
  // Ausführung wie bei druck.at: Abschnitte mit beschrifteten Auswahlkacheln (2 Spalten), seltene Optionen eingeklappt
  var SECT_FORMAT = ["size", "shape", "custom_shape", "orientation", "roll_up_banners"], SECT_MAT = ["material", "color_material", "printtype", "print_position", "type_glue", "color", "color_textile"];
  var NONE_RX = /^(ohne|keine?|nein|nicht|offen geliefert|none|no)\b/i;
  // Zeilen-Bezeichnung: „(Breite x Höhe)“ weglassen; bei Foldern ist das Format das gefalzte Format
  function rowTitle(pr) { var t = String(pr.title || "").replace(/\s*\((Breite|B) ?x ?(Höhe|H)\)\s*$/i, ""); if (pr.slug === "size" && S.sel.fold && FOLD_RX.test(S.sel.fold)) t = "Format gefalzt"; if (t.length > 30 && /:/.test(t)) t = t.replace(/\s*:.*$/, ""); if (pr.slug === "pages") t = t.replace(/\s*[,(]\s*(2 Seiten = 1 Blatt|1 Blatt = 2 Seiten)\)?/i, ""); return t; }
  // Seitenzahl mit Plus/Minus statt langer Liste (Simon 16.11.2026, Abreißkalender bis 1004 Seiten) – Eingabe springt auf die nächste mögliche Seitenzahl
  function pagesStepper(pr, opts, cur) {
    var i = Math.max(0, opts.indexOf(cur)), pv = opts[i - 1], nx = opts[i + 1], v = cur ? cur.slug : opts[0].slug, sh = sheetsTxt(pr, v);
    var b = function (o, t, lab) { return '<button type="button" class="ps-stp"' + (o ? ' data-ddpick="prop:pages|' + esc(o.slug) + '"' : " disabled") + ' aria-label="' + lab + '">' + t + "</button>"; };
    return '<div class="ps-tile"><span class="ps-tl">' + esc(rowTitle(pr)) + '</span><div class="ps-stepper">' + b(pv, "−", "Weniger Seiten") + '<label class="ps-stpv"><input type="number" inputmode="numeric" data-pgin="1" min="' + esc(opts[0].slug) + '" max="' + esc(opts[opts.length - 1].slug) + '" step="' + Math.max(1, parseFloat(opts[1].slug) - parseFloat(opts[0].slug)) + '" value="' + esc(String(parseFloat(v))) + '" aria-label="Seitenzahl"> Seiten</label>' + b(nx, "+", "Mehr Seiten") + "</div>" +
      '<span class="ps-stph">' + esc((sh ? sh + " · " : "") + "möglich: " + parseFloat(opts[0].slug) + "–" + parseFloat(opts[opts.length - 1].slug) + " Seiten") +
      (PC_TPL[S.prod.key] || []).filter(function (x) { return x.pages === String(v); }).map(function (x) { return '<br><b>Entspricht der Vorlage: <a href="' + esc(x.u) + '" target="_blank" rel="noopener" download>' + esc(x.short || x.t) + "</a></b>"; }).join("") + "</span></div>";
  }
  function tileHtml(pr) {
    var opts = optsOf(pr), dis = disabledOf(pr), cur = opts.filter(function (o) { return o.slug === S.sel[pr.slug]; })[0];
    if (/color/.test(pr.slug) && opts.some(function (o) { return colHex(o) || imgOk(o.img); })) return '<div class="ps-tile wide ps-coltile"><span class="ps-tl">' + esc(pr.title) + (cur ? ": <b>" + esc(colName(cur.name)) + "</b>" : "") + '<span class="pd-muted"> · ' + opts.length + " Farben</span></span>" + swatches("prop:" + pr.slug, opts, S.sel[pr.slug], dis, pr) + "</div>";
    if (pr.slug === "pages" && opts.length > 12 && opts.every(function (o) { return parseFloat(o.slug) > 0; })) return pagesStepper(pr, opts, cur);
    var best = cur && isBest(pr, cur.slug), its = propItems(pr), nseg = its.length >= 3 && its.length <= 4;
    var ttl = rowTitle(pr), mi = /finish|lamin/i.test(pr.slug) ? mattInfo(S.prod) : null, rec = mi && mi.tile === pr.slug;
    return '<div class="ps-tile' + (nseg ? " seg" : "") + (best ? " best" : "") + (rec ? " ps-kf" : "") + (S.dd === "prop:" + pr.slug ? " open" + (its.length > 12 ? " wide" : "") : "") + '"><span class="ps-tl">' + esc(ttl) + (best ? ' <span class="ps-bb">★ Bestseller</span>' : "") + (cur && (cur.desc || imgOk(cur.img) || glossOf(pr, cur)) ? '<button type="button" class="ps-i sm" data-ddinfo="prop:' + esc(pr.slug) + "|" + esc(cur.slug) + '" aria-label="Infos zu ' + esc(cur.name) + '" aria-haspopup="dialog">i</button>' : "") + "</span>" + ddHtml("prop:" + pr.slug, ttl, its, S.sel[pr.slug]) +
      (cur && cur.desc ? '<span class="ps-td">' + esc(String(cur.desc).slice(0, 160)) + "</span>" : "") + (rec ? '<span class="ps-kft" role="note">⚠️ ' + esc(mi.tileTxt) + "</span>" : "") + morePc(its.more) + "</div>";
  }
  function sec(title, inner, extra) { return (inner || "") + (extra ? fmtRow(extra) : ""); }
  // Freies Format als eigene Zeile: eingeklappt Maß + Grenzen, aufgeklappt Schnellwahl, Breite/Höhe und Hinweis
  function fmtRow(inner) {
    var C = S.prod.custom, u = C.unit, f = u === "cm" ? 10 : 1, sz = sizeOf(), open = S.dd === "fmtc";
    var val = sz ? (sz.w / f).toLocaleString(NLOC) + " × " + (sz.h / f).toLocaleString(NLOC) + " " + u : "Maße eingeben";
    return '<div class="ps-tile' + (open ? " open" : "") + '"><span class="ps-tl">' + (kind() === "banner" ? "Format" : "Eigenes Format") + '</span><button type="button" class="ps-dd" data-dd="fmtc" aria-expanded="' + open + '"><span class="v">' + esc(val) + " <small>frei wählbar · " + rangeTxt(C) + '</small></span><i aria-hidden="true">▾</i><span class="ps-chg" aria-hidden="true">' + (open ? "Fertig" : "Ändern") + "</span></button>" + (open ? '<div class="ps-cfgc">' + inner + "</div>" : "") + "</div>";
  }   // Ausführung als eine ruhige Liste (Zeile je Option)
  function sectionsHtml(p) {
    var prb = !!probeTile(p), props = p.props.filter(function (pr) { return propVisible(pr) && !(prb && pr.slug === "sample"); }), inS   /* Probedruck steht direkt bei der Anzahl (probeTile) */ = function (l) { return props.filter(function (pr) { return l.indexOf(pr.slug) > -1; }); };
    var ausf = p.bicFam ? inS(["ausfuehrung"]) : [];   // BIC-Familie (17.12.2026): „Ausführung“ ganz oben
    var shq = shapeProp(), shape = shq ? props.filter(function (pr) { return pr === shq; }) : [];   // Form vor der Größe (Beachflags u. ä.)
    var fmt = shape.concat(inS(SECT_FORMAT).filter(function (pr) { return pr !== shq; })), mat = inS(SECT_MAT).filter(function (pr) { return pr !== shq; }), rest = props.filter(function (pr) { return fmt.indexOf(pr) < 0 && mat.indexOf(pr) < 0 && ausf.indexOf(pr) < 0; });
    var isNone = function (pr) { var d = (p.defaults || {})[pr.slug], o = pr.options.filter(function (x) { return x.slug === d; })[0]; return o && NONE_RX.test(String(o.name).trim()); };
    var keep = function (pr) { return pr.slug === "finish" || !isNone(pr); };   // Veredelung immer sichtbar
    var main = rest.filter(keep), minor = rest.filter(function (pr) { return !keep(pr); }), changed = minor.filter(function (pr) { return S.sel[pr.slug] !== (p.defaults || {})[pr.slug]; }).length;
    var tiles = function (l) { return l.map(tileHtml).join(""); };
    // Druckverfahren: „Automatisch“ passt fast immer → unter „Weitere Optionen“ (Simon 12.11.2026); sichtbar oben nur, wenn es umgestellt werden musste
    var pmT = pmTile(), pmM = S.price && S.price.methods && S.price.methods.length > 1, pmFell = / warn/.test(pmT.slice(0, 60)), pmIn = !pmFell && (minor.length || pmM);
    var pmChg = pmIn && S.pm && S.pm !== "auto" ? 1 : 0, mt = minor.map(function (pr) { return rowTitle(pr); }).concat(pmIn && pmM ? ["Druckverfahren"] : []);
    var more = pmIn || minor.length ? '<details class="ps-more"' + (changed || pmChg || S.moreOpen || S.dd === "pm" || (S.dd && minor.some(function (pr) { return S.dd === "prop:" + pr.slug; })) ? " open" : "") + '><summary><span class="ps-more-t">Weitere Optionen</span>' + (changed + pmChg ? ' <b class="ps-cnt">' + (changed + pmChg) + " geändert</b>" : "") + '<small class="ps-more-h">Brauchst du meistens nicht – ist schon sinnvoll eingestellt.' + (mt.length ? " (" + esc(mt.slice(0, 4).join(", ") + (mt.length > 4 ? " u. a." : "")) + ")" : "") + '</small></summary><div class="ps-grid2">' + tiles(minor) + (pmIn ? pmT : "") + "</div></details>" : "";
    var custom = p.kind === "banner" && p.custom && !fmt.some(function (pr) { return pr.slug === "size"; }) ? customHtml() : "";   // sonst steht die freie Eingabe direkt in der Format-Zeile
    // festes Format (z. B. Abreißkalender A5): trotzdem als Zeile zeigen, nicht nur in den Technischen Daten (Simon 16.11.2026)
    var fixF = !fmt.some(function (pr) { return pr.slug === "size"; }) && !custom && !(p.kind === "banner" && p.custom) && prodSize(p) ? '<div class="ps-tile"><span class="ps-tl">Format</span><div class="ps-dd ps-ddfix" role="note"><span class="v">' + esc(prodSize(p).replace(/\s+-\s+/, " · ")) + ' <small>fest vorgegeben</small></span></div></div>' : "";
    return tiles(ausf) + sec("Format", fixF + tiles(fmt), custom) + sec("Material & Druck", tiles(mat) + (pmIn ? "" : pmT)) + tiles(main) + (more ? '<div class="ps-tile wide ps-cfgx">' + more + "</div>" : "");
  }
  // Druckverfahren (Digital/Offset/…): Preise je Verfahren vom Server, günstigstes zuerst; „automatisch“ nimmt immer das günstigste
  function pmTile() {
    var m = S.price && S.price.methods; if (!m || m.length < 2) return '<div data-pmtile hidden></div>';
    var co = S.ctype === "company", amt = function (x) { return eur(co ? x.net : x.gross); }, cheapest = m[0];
    var auto = (S.pm || "auto") === "auto" ? m.filter(function (x) { return x.pm === S.price.pm; })[0] || cheapest : m.filter(function (x) { return x.pm === "offset"; })[0] || cheapest;   // „automatisch“ = was der Server gerade gewählt hat
    var items = [{ val: "auto", name: "Automatisch: " + auto.name, best: true, sub: (auto.pm === "offset" ? "Offsetdruck – hier am günstigsten bzw. gleichauf" : "günstigstes Verfahren für diese Anzahl") + " · " + amt(auto) }].concat(m.map(function (x, i) { return { val: x.pm, name: x.name, sub: amt(x) + (i === 0 ? " · günstigstes" : " · +" + eur((co ? x.net - cheapest.net : x.gross - cheapest.gross))), desc: PM_INFO[x.pm] || "" }; }));
    var cur = S.pm || "auto", isAuto = cur === "auto";
    var fell = !isAuto && S.price.pm && S.price.pm !== cur;   // gewähltes Verfahren bei dieser Auswahl nicht möglich (z. B. Offset-Mindestmenge) → automatisch umgestellt
    if (fell) return '<div data-pmtile class="ps-tile warn' + (items.length <= 4 ? " seg" : "") + (S.dd === "pm" ? " open" : "") + '"><span class="ps-tl">Druckverfahren</span>' + ddHtml("pm", "Druckverfahren", items, S.price.pm) + '<span class="ps-td" style="color:#ffb340">' + esc((m.filter(function (x) { return x.pm === cur; })[0] ? "" : ({ offset: "Offset", digital: "Digitaldruck" }[cur] || cur) + " ist bei dieser Anzahl nicht möglich – automatisch auf " + (m.filter(function (x) { return x.pm === S.price.pm; })[0] || {}).name + " umgestellt.")) + "</span></div>";
    return '<div data-pmtile class="ps-tile' + (items.length <= 4 ? " seg" : "") + (isAuto ? " best" : "") + (S.dd === "pm" ? " open" : "") + '"><span class="ps-tl">Druckverfahren' + (isAuto ? ' <span class="ps-bb">★ empfohlen</span>' : "") + "</span>" + ddHtml("pm", "Druckverfahren", items, cur) + '<span class="ps-td">' + esc(PM_INFO[S.price.pm] || "") + "</span></div>";
  }
  var PM_INFO = { digital: "Ideal für kleine Mengen und schnelle Lieferung – ohne Einrichtekosten.", offset: "Ab mittleren Mengen meist deutlich günstiger, sehr gleichmäßige Farben.", inkjet: "Moderner Inkjet-Digitaldruck – gestochen scharf, bei manchen Ausführungen (z. B. mit Kaschierung) am günstigsten.", digital_uv: "UV-härtende Tinte, direkt auf das Material gedruckt.", screen_printing: "Kräftige, langlebige Farben – ideal für Textilien und Werbeartikel.", sublimation: "Farbe geht ins Material über – waschfest und dauerhaft." };
  // Meterware (z. B. Geschenkbänder): Menge = Meter Band; Rollenlänge aus der fixen Verpackung, Motiv-Rapport = Länge des Formats
  function meterHint(p) {
    if (U(p) !== "m") return ""; var n = +S.copies || 0, roll = +((JSON.stringify(p.fixed || {}).match(/(\d+)_meters?_per_roll/) || [])[1]) || 0, sz = sizeOf(), rep = sz ? Math.max(sz.w, sz.h) : 0;
    return '<span class="ps-td">Die Menge ist in Metern: ' + n.toLocaleString(NLOC) + "\u00a0m Band" + (roll && n >= roll ? ", geliefert auf " + Math.ceil(n / roll) + " Rolle" + (Math.ceil(n / roll) === 1 ? "" : "n") + " à " + roll + "\u00a0m" : "") + "." + (rep >= 100 ? " Dein Motiv wiederholt sich alle " + (rep / 10).toLocaleString(NLOC) + "\u00a0cm (also ca. " + Math.floor(n * 1000 / rep).toLocaleString(NLOC) + "× auf der ganzen Länge)." : "") + "</span>";
  }
  /* Große Auflagen direkt zur Auswahl (Simon 27.11.2026, Rümpelfix: Link mit 2.500 Stk., 5.000 fand der Kunde am Handy nur über „eigene Menge“):
     5.000/10.000 dazu, wenn die Mengen-Bereiche des Druckpartners sie erlauben – gerechnet wird wie bei „eigene Menge“ */
  function bigTiers(p) { if (!p || !p.qty || !p.qty.length || !p.tiers.length) return []; var top = Math.max.apply(null, p.tiers), r = [].concat.apply([], p.qty.map(function (x) { return x.ranges; }));
    return [1000, 2500, 5000, 10000].filter(function (n) { return n > top && r.some(function (g) { return n >= g.min && n <= g.max && (n - g.min) % (g.step || 1) === 0; }); }); }
  function amountHtml(p) {
    var pb = probeTile(p); if (pb && isSmp(S.sel)) return pb + urTile(p);   // Probedruck: immer genau 1 Stück, keine Mengenauswahl
    return pb + amountHtml0(p);
  }
  function amountHtml0(p) {
    var bt = bestTiers(p), tl = p.tiers.concat(bigTiers(p)), inT = tl.indexOf(S.copies) > -1;
    var qi = (inT ? [] : [{ val: S.copies, name: (+S.copies).toLocaleString(NLOC) + "\u00a0" + U() + " (eigene Menge)" }]).concat(tl.map(function (n) { return { val: n, name: n.toLocaleString(NLOC) + "\u00a0" + U() + "", best: bt.indexOf(n) > -1 }; }));
    var sel = ddHtml("copies", "Anzahl", qi, S.copies);
    var own = "";
    if (p.qty && p.qty.length) { var r = [].concat.apply([], p.qty.map(function (x) { return x.ranges; })), mn = Math.min.apply(null, r.map(function (g) { return g.min; })), mx = Math.max.apply(null, r.map(function (g) { return g.max; }));
      var st1 = p.own && r.length === 1 && r[0].step > 1 ? r[0].step : 0;   // eigene Feuerzeuge: nur in festen Schritten (z. B. 200er)
      own = '<label class="ps-own"><span>oder eigene Menge' + (st1 ? " (in " + st1 + "er-Schritten)" : "") + '</span><input id="psQty" class="ps-sel" type="number" inputmode="numeric" min="' + mn + '" max="' + mx + '"' + (st1 ? ' step="' + st1 + '"' : "") + ' value="' + (inT ? "" : S.copies) + '" placeholder="' + mn + "–" + mx.toLocaleString(NLOC) + " " + U() + '"></label>'; }
    var ur = urTile(p);
    return '<div class="ps-tile' + (bt.indexOf(S.copies) > -1 ? " best" : "") + (S.dd === "copies" ? " open" : "") + '"><span class="ps-tl">' + (U(p) === "m" ? "Länge" : "Anzahl") + (bt.indexOf(S.copies) > -1 ? ' <span class="ps-bb">★ Bestseller</span>' : "") + (U(p) !== "m" && motOk() ? ' <span class="pd-muted">· so viele Stück werden insgesamt gedruckt</span>' : "") + "</span>" + sel + own + meterHint(p) + motNote() + "</div>" + motHtml() + ur   // Motive direkt unter der Auflage, Lieferung/Kalender immer zuletzt (Simon 04.11.2026);
  }
  // Produktion: Schnell/Express nur zeigen, wenn sie wirklich früher liefern als eine günstigere Stufe (Termine kommen über /print/api/deltas)
  var UR_ORD = ["standard", "quick", "urgent"];
  function urState() {
    var p = S.prod, b = dlBase(), D = {}, all = !!b;
    /* frühester möglicher Tag je Stufe (auch mit schnellerem Versand) – nicht nur der Standardtag: sonst zeigte Express „früher“, obwohl Standard
       denselben Tag mit Priority-Versand günstiger schafft (Simon 26.11.2026, Broschüre 04.12.: Standard 198 €, Express 262 €) */
    var first = function (days, dt) { var m = dt || ""; (days || []).forEach(function (x) { if (x && x.d && (!m || x.d < m)) m = x.d; }); return m; };
    p.urgency.forEach(function (u) { var me = u.slug === S.urgency, o = me ? S.price : b && DLT[b + "|@u|" + u.slug], dt = o && first(o.days, me ? (o.defDate || o.deliveryDate) : o.date); if (dt) D[u.slug] = dt; else all = false; });
    var hid = [], dom = [], PR = {};
    p.urgency.forEach(function (u) { var v = urPr(u.slug, b); if (v != null) PR[u.slug] = v; });
    if (all) p.urgency.forEach(function (u) { var i = UR_ORD.indexOf(u.slug); if (i > 0 && UR_ORD.slice(0, i).some(function (c) { return D[c] && D[c] <= D[u.slug]; })) hid.push(u.slug); });
    /* Komplett-Check 18.12.2026 (T-Shirt: „Schnell“ 126,12 € < Standard 130,08 €): ist eine schnellere Stufe günstiger und mindestens so früh,
       wird die langsamere ausgeblendet – nie „Schnell“ billiger als „Standard“ anzeigen; die günstigste sichtbare Stufe heißt dann „Standard“ */
    if (all) p.urgency.forEach(function (u) { var i = UR_ORD.indexOf(u.slug); if (i < 0 || hid.indexOf(u.slug) > -1 || PR[u.slug] == null) return;
      if (UR_ORD.slice(i + 1).some(function (c) { return hid.indexOf(c) < 0 && PR[c] != null && PR[c] < PR[u.slug] - 0.004 && D[c] && D[c] <= D[u.slug]; })) { hid.push(u.slug); dom.push(u.slug); } });
    if (!all && S.urLast && S.urLast.key === p.key) { hid = S.urLast.hid.filter(function (x) { return x !== S.urgency; }); dom = (S.urLast.dom || []).filter(function (x) { return x !== S.urgency; }); }   // bis die neuen Termine da sind: letzte Einschätzung
    if (all) S.urLast = { key: p.key, hid: hid, dom: dom };
    return { D: D, hid: hid, dom: dom, all: all, PR: PR };
  }
  /* Preis einer Produktionszeit (Standardtag): aktuelle Stufe aus dem Preis, andere aus /print/api/deltas – nur echte Zahlen (vorher „ab € 0,00“, wenn die Antwort noch fehlte bzw. „busy“ war) */
  function urPr(slug, b) {
    var co = S.ctype === "company", LG = function (o) { var v = o ? +(co ? o.net : o.gross) : NaN; return isFinite(v) && v > 0 ? v : null; }, cur = LG(S.price);
    if (slug === S.urgency) { if (S.price && S.price.wish && S.price.days) { var df = S.price.days.filter(function (x) { return x.d === S.price.defDate; })[0]; if (df && LG(df) != null) return LG(df); } return cur; }   // Chip zeigt den Standardtag der Stufe
    var d = b && DLT[b + "|@u|" + slug]; if (!d || d.busy || d.off) return null;
    if (d.ag != null) return LG({ net: d.an, gross: d.ag });
    var dv = +(co ? d.net : d.gross); return cur != null && isFinite(dv) && cur + dv > 0 ? cur + dv : null;
  }
  function urTile(p) {
    if (p.urgency.length < 2) return "";   // auch Textilien: Kalender mit Liefertagen (Wunsch Simon 05.11.2026)
    var st = urState(), co = S.ctype === "company", b = dlBase(), cur = S.price ? (co ? S.price.net : S.price.gross) : null;
    var vis = p.urgency.filter(function (u) { var d0 = u.slug !== S.urgency && b && DLT[b + "|@u|" + u.slug]; return st.hid.indexOf(u.slug) < 0 && !(d0 && d0.off); }).sort(function (a, b2) { return UR_ORD.indexOf(a.slug) - UR_ORD.indexOf(b2.slug); });   // off: Stufe für diese Ausführung nicht lieferbar
    var LBL = { standard: ["Standard", "günstigste Lieferung", "g"], quick: ["Schnell", "", "p"], urgent: ["Express", "am schnellsten", "y"] };
    if (vis.length && UR_ORD.indexOf(vis[0].slug) > 0 && st.dom.indexOf("standard") > -1) LBL[vis[0].slug] = ["Standard", "günstigste Lieferung", "g"];   // schnellere Stufe ist günstiger → gilt als Standard
    // Preise: aktuelle Stufe aus dem Preis (Tage absolut), andere Stufen aus /print/api/deltas (an/ag = Standardtag, days = alle Tage absolut)
    var LG = function (o) { var v = o ? +(co ? o.net : o.gross) : NaN; return isFinite(v) && v > 0 ? v : null; };
    var opts = vis.map(function (u) { var pr = urPr(u.slug, b);
      return { slug: u.slug, name: (LBL[u.slug] || [u.name])[0], sub: (LBL[u.slug] || [])[1] || "", c: (LBL[u.slug] || [])[2] || "g", date: st.D[u.slug] || "", price: pr }; });
    // Liefertage wie bei Print.com: jeder Tag, den Print.com anbietet, mit dem günstigsten Preis über alle Produktionszeiten (Produktionsstandort wird nicht gezeigt)
    var by = {}, add = function (slug, list) { (list || []).forEach(function (x) { var pr = LG(x); if (pr == null || !x.d) return; if (!by[x.d] || pr < by[x.d].price - 0.004 || (Math.abs(pr - by[x.d].price) < 0.005 && UR_ORD.indexOf(slug) < UR_ORD.indexOf(by[x.d].slug))) by[x.d] = { slug: slug, price: pr, c: ((LBL[slug] || [])[2]) || "g" }; }); };
    p.urgency.forEach(function (u) { if (u.slug === S.urgency) add(u.slug, S.price && S.price.days); else { var d = b && DLT[b + "|@u|" + u.slug]; if (d && d.days) add(u.slug, d.days); } });
    var selDay = S.price && S.price.deliveryDate, curOk = LG(S.price);
    /* ältere Antwort ohne Tage: aktuelle Stufe am gewählten Liefertag (wie in der Zusammenfassung „Lieferung voraussichtlich“), nicht am frühesten Tag der Stufe
       (Komplett-Check 18.12.2026: Kalender 31.12., Zusammenfassung 5. Jänner) – der gewählte Tag steht immer im Kalender */
    opts.forEach(function (o) { var od = o.slug === S.urgency && selDay ? selDay : o.date, op = o.slug === S.urgency && selDay ? curOk : o.price; if (od && !by[od] && op != null) by[od] = { slug: o.slug, price: op, c: o.c }; });
    if (selDay && !by[selDay] && curOk != null) by[selDay] = { slug: S.urgency, price: curOk, c: ((LBL[S.urgency] || [])[2]) || "g" };
    var dates = Object.keys(by).sort(), today = new Date(), days = [];
    var start = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1), last = dates.length ? new Date(dates[dates.length - 1] + "T12:00:00") : new Date(start.getTime() + 6 * 864e5);
    for (var d0 = new Date(start); d0 <= last || days.length < 7; d0 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1)) { days.push(d0); if (days.length > 24) break; }   // Kalendertage (sicher über die Zeitumstellung)
    var iso = function (d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
    var WD = WD_S || ["So.", "Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa."], MO = MON_S || ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];
    var chips = '<div class="ps-urc">' + opts.map(function (o) { var on = o.slug === S.urgency && !(S.price && S.price.wish);
      return '<button type="button" class="' + (on ? "on" : "") + '" data-ddpick="urgency|' + esc(o.slug) + '" aria-pressed="' + on + '"><i class="d ' + o.c + '"></i><b>' + esc(o.name) + "</b>" + (o.price != null ? '<span class="pr">' + (o.slug === S.urgency ? "" : "ab ") + eur(o.price) + "</span>" : '<span class="ps-spin"></span>') + (o.slug === S.urgency ? "" : dlSpan("urgency", { val: o.slug })) + "</button>"; }).join("") + "</div>";   // dlSpan: lädt Termine + Preise der anderen Produktionszeiten
    // Kalenderansicht Mo–So (Wunsch Simon 04.11.2026, Variante B): ganze Wochen ohne Scrollen, Preis im Tag, Farbpunkt = Produktionszeit, Wochenende schmal
    var mon = new Date(start.getFullYear(), start.getMonth(), start.getDate() - ((start.getDay() + 6) % 7)), lastD = days[days.length - 1], cells = [];
    for (var d1 = new Date(mon); d1 <= lastD || cells.length % 7; d1 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate() + 1)) { cells.push(d1); if (cells.length > 42) break; }
    var used = {}; Object.keys(by).forEach(function (k) { used[by[k].c] = 1; });
    var strip = '<div class="ps-urk" role="grid" aria-label="Liefertermine"><div class="hd">' + (WD_S ? WD_S.slice(1).concat(WD_S[0]) : ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]).map(function (w) { return "<span>" + w + "</span>"; }).join("") + "</div>" +
      [0, 1, 2, 3, 4, 5].filter(function (w) { return w * 7 < cells.length; }).map(function (w) { return '<div class="wk">' + cells.slice(w * 7, w * 7 + 7).map(function (d, j) { var k = iso(d), we = j > 4, o = by[k], on = k === selDay, past = d < start;
        return '<div class="c' + (we ? " we" : "") + (past ? " past" : o ? " has" : " none") + (on ? " on" : "") + '"' + (o ? ' role="button" tabindex="0" data-ddpick="urgency|' + esc(o.slug) + "|" + k + '" aria-label="' + WD[d.getDay()] + " " + d.getDate() + ". " + MO[d.getMonth()] + " – " + eur(on && cur != null ? cur : o.price) + '"' : "") + '><span class="n">' + d.getDate() + (j === 0 || d.getDate() === 1 ? "<small>" + MO[d.getMonth()] + "</small>" : "") + "</span>" +
          (o ? '<span class="pp"><i class="d ' + o.c + '"></i>' + eur(on && cur != null ? cur : o.price) + "</span>" : "") + "</div>"; }).join("") + "</div>"; }).join("") + "</div>" +
      '<div class="ps-urk-l"><span class="pd-muted">Punkt = Produktionszeit:</span>' + [["g", "Standard"], ["p", "Schnell"], ["y", "Express"]].filter(function (x) { return used[x[0]]; }).map(function (x) { return '<span><i class="d ' + x[0] + '"></i>' + x[1] + "</span>"; }).join("") + "</div>";
    return '<div class="ps-tile wide ps-urtile" data-urtile><span class="ps-tl">Lieferung</span>' + chips + strip + '<span class="ps-td">Lieferung frei Haus innerhalb Österreichs · Zustellung durch den Paketdienst, in Einzelfällen auch erst am darauffolgenden Werktag.</span></div>';
  }

  // Neue Termine da: Kachel aktualisieren; gewählte Stufe ohne früheren Termin → automatisch auf die günstigere mit gleichem Termin
  function urScroll() { var w = root.querySelector(".ps-urs"), on = w && w.querySelector(".c.on"); if (on && w.scrollWidth > w.clientWidth) w.scrollLeft = Math.max(0, on.offsetLeft - w.clientWidth + on.offsetWidth + 8); }   // gewählter Liefertag immer sichtbar
  function urRefresh() {
    if (S.step !== 2 || !S.prod) return; var st = urState();
    if (st.all && st.hid.indexOf(S.urgency) > -1) { var cur = st.D[S.urgency], isDom = st.dom.indexOf(S.urgency) > -1, to = UR_ORD.filter(function (c) { return st.D[c] && st.D[c] <= cur && st.hid.indexOf(c) < 0; })[0];
      if (to && to !== S.urgency && isDom) { S.urgency = to; S.dday = ""; toast("Eine schnellere Produktion ist hier sogar günstiger – wir haben sie gewählt."); render(); loadPrice(); return; }
      if (to && to !== S.urgency) { var from = S.urgency; S.urgency = to; S.dday = ""; toast("„" + ((S.prod.urgency.filter(function (u) { return u.slug === from; })[0] || {}).name || from) + "“ bringt hier keinen früheren Liefertermin – wir haben die günstigere Produktion gewählt."); render(); loadPrice(); return; } }
    /* Vorauswahl = frühester Tag zum günstigsten Preis (Review 19.11.2026: 27.11. kostete gleich viel wie der vorausgewählte 30.11.) – nur solange der Kunde selbst nichts gewählt hat */
    if (st.all && !S.urTouched && !S.dday && S.price && S.price.deliveryDate) { var co2 = S.ctype === "company", b2 = dlBase(), best = null, lg = function (x) { return co2 ? x.net : x.gross; };
      S.prod.urgency.forEach(function (u) { var list = u.slug === S.urgency ? S.price.days : (b2 && (DLT[b2 + "|@u|" + u.slug] || {}).days); (list || []).forEach(function (x) { var pr = lg(x); if (pr == null || !x.d) return; if (!best || pr < best.p - 0.004 || (Math.abs(pr - best.p) < 0.005 && x.d < best.d)) best = { p: pr, d: x.d, u: u.slug }; }); });
      var curP = lg(S.price); if (best && best.d < S.price.deliveryDate && best.p <= curP + 0.005 && S.urAuto !== b2 + best.d) { S.urAuto = b2 + best.d; S.urgency = best.u; S.dday = best.d; render(); loadPrice(); return; } }
    var el = root.querySelector("[data-urtile]"); if (!el || S.dd === "urgency") return; var h = urTile(S.prod); if (el.outerHTML === h) return;
    var tmp = document.createElement("div"); tmp.innerHTML = h; if (tmp.firstChild) { el.replaceWith(tmp.firstChild); fillRows(); dlPaint(); urScroll(); }
  }
  function qtyHtml(p) {
    var cp = '<fieldset class="ps-opt"><legend>Anzahl</legend>' + chips("copies", p.tiers.map(function (n) { return { slug: n, name: n.toLocaleString(NLOC) + "\u00a0" + U() + "" }; }), S.copies);
    if (p.qty && p.qty.length) { var r = [].concat.apply([], p.qty.map(function (x) { return x.ranges; })), mn = Math.min.apply(null, r.map(function (g) { return g.min; })), mx = Math.max.apply(null, r.map(function (g) { return g.max; }));
      cp += '<div class="ps-qty"><label for="psQty">Andere Menge</label><input id="psQty" type="number" inputmode="numeric" min="' + mn + '" max="' + mx + '" value="' + (p.tiers.indexOf(S.copies) < 0 ? S.copies : "") + '" placeholder="' + mn + "–" + mx.toLocaleString(NLOC) + '"></div>'; }
    return cp + "</fieldset>";
  }
  /* Druckart je Position (Simon 26.11.2026: „vorne Stick, hinten Druck“): S.textile.pm = { positions_chest: "embroidery" } – ohne Eintrag gilt S.textile.method */
  function texPosM(slug) { return ((S.prod && S.prod.methods) || []).filter(function (x) { return (x.positions || []).indexOf(slug) > -1; }); }
  function texPmOf(slug) { var t = S.textile || {}, ms = texPosM(slug), k = t.pm && t.pm[slug]; if (k && ms.some(function (x) { return x.key === k; })) return k; return ms.some(function (x) { return x.key === t.method; }) ? t.method : (ms[0] ? ms[0].key : t.method); }
  function texFixPm() { var t = S.textile; if (!t) return; var pm = {}; (t.positions || []).forEach(function (sl) { var k = texPmOf(sl); if (k !== t.method) pm[sl] = k; }); if (Object.keys(pm).length) t.pm = pm; else delete t.pm; }
  function texMethodText() { var t = S.textile || {}, p = S.prod || {}, sh = function (k) { var m = (p.methods || []).filter(function (x) { return x.key === k; })[0]; return m ? m.label.replace(/ \(.*$/, "") : k; };
    if (!t.pm || !Object.keys(t.pm).length) return sh(t.method); return (p.positions || []).filter(function (x) { return (t.positions || []).indexOf(x.slug) > -1; }).map(function (x) { return x.title + ": " + sh(texPmOf(x.slug)); }).join(" · "); }
  function textileHtml(p) {
    var t = S.textile, m = p.methods.filter(function (x) { return x.key === t.method; })[0] || p.methods[0];
    var meth = '<fieldset class="ps-opt"><legend>Druckart</legend>' + chips("tmethod", p.methods.map(function (x) { return { slug: x.key, name: x.label }; }), t.method) + "</fieldset>";
    var pmRows = p.methods.length > 1 ? p.positions.filter(function (x) { return t.positions.indexOf(x.slug) > -1 && texPosM(x.slug).length > 1; }) : [];
    /* Stick nur nennen, wo es Stick gibt (Komplett-Check 18.12.2026: T-Shirt mit Transfer-/Siebdruck zeigte „vorne Stick, hinten Druck“) */
    var hasStick = p.methods.some(function (x) { return /embroid|stick/i.test(String(x.key || "") + " " + String(x.pm || "") + " " + String(x.label || "")); });
    var pmH = pmRows.length ? '<div class="ps-pm"><p class="ps-help" style="margin:10px 0 6px"><b>Druckart je Position</b> ' + (hasStick ? "– z. B. vorne Stick, hinten Druck:" : "– für jede Position kannst du eine eigene Druckart wählen:") + "</p>" + pmRows.map(function (x) { var cur = texPmOf(x.slug);
      return '<label class="ps-pmr" style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0"><span>' + esc(x.title) + '</span><select name="tpm" data-pos="' + esc(x.slug) + '" style="max-width:62%">' + texPosM(x.slug).map(function (y) { return '<option value="' + esc(y.key) + '"' + (y.key === cur ? " selected" : "") + ">" + esc(y.label.replace(/ \(.*$/, "")) + "</option>"; }).join("") + "</select></label>"; }).join("") + "</div>" : "";
    var pos = '<fieldset class="ps-opt"><legend>Druckpositionen</legend><div class="ps-chips">' + p.positions.map(function (x) { var ok = texPosM(x.slug).length > 0;
      return '<label class="ps-chip"><input type="checkbox" name="tpos" value="' + esc(x.slug) + '"' + (t.positions.indexOf(x.slug) > -1 ? " checked" : "") + (ok ? "" : " disabled") + "><span>" + esc(x.title) + (x.area && x.area[0] ? ' <small class="pd-muted">max. ' + x.area[0] + " × " + x.area[1] + " mm</small>" : "") + "</span></label>"; }).join("") + "</div>" + pmH + '<p class="ps-help">Mindestens eine Position. Jede weitere Position kostet extra – der Preis rechts aktualisiert sich sofort. Pro Position lädst du im nächsten Schritt dein Logo hoch.</p></fieldset>';
    var grpS = [], gOf = function (n) { var m = String(n).match(/^(Herren|Damen|Unisexe?|Kinder|Kids|Baby)\s+(.*)$/i); return m ? [m[1].replace(/^unisexe$/i, "Unisex"), m[2]] : ["", n]; };
    p.sizes.forEach(function (x) { var g = gOf(x.name), G = grpS.filter(function (y) { return y.n === g[0]; })[0]; if (!G) { G = { n: g[0], l: [] }; grpS.push(G); } G.l.push({ slug: x.slug, short: g[1] }); });
    /* Größentabelle (Review 19.11.2026): Maße je Größe liefert der Hersteller – Link zur Tabelle des Modells */
    var szTab = '<p class="ps-help"><a class="ps-link" target="_blank" rel="noopener" href="https://www.google.com/search?q=' + encodeURIComponent(p.title + " Größentabelle") + '">📏 Größentabelle des Herstellers ansehen</a> – unsicher bei der Größe? Schreib uns, wir helfen gern.</p>';
    var sz = '<fieldset class="ps-opt"><legend>Größen &amp; Stückzahl</legend>' + szTab + grpS.map(function (G) { return (G.n ? '<p class="ps-szg">' + esc(G.n) + "</p>" : "") + '<div class="ps-sizes">' + G.l.map(function (x) { var v = t.sizes[x.slug] || 0;
      return '<div class="ps-size' + (v ? " on" : "") + '"><span class="sz">' + esc(x.short) + '</span><div class="ps-step"><button type="button" data-tstep="' + esc(x.slug) + '|-1" aria-label="' + esc(G.n + " " + x.short) + ' weniger">−</button><input type="number" inputmode="numeric" min="0" max="5000" data-tsize="' + esc(x.slug) + '" value="' + (v || "") + '" placeholder="0" aria-label="' + esc(G.n + " " + x.short) + ' Stück"><button type="button" data-tstep="' + esc(x.slug) + '|1" aria-label="' + esc(G.n + " " + x.short) + ' mehr">+</button></div></div>'; }).join("") + "</div>"; }).join("") +
      '<p class="ps-help">Gesamt: <b id="psTexTotal">' + totalCopies().toLocaleString(NLOC) + "\u00a0Stk.</b>" + (m.min > 1 ? " · " + esc(m.label.replace(/ \(.*$/, "")) + " ab " + m.min + " Stück" : "") + " · Der Preis hängt nicht von der Größe ab.</p></fieldset>";
    return meth + pos + sz;
  }
  // Warenkorb/Kasse: Hinweise zur Datei als Pop-up (automatische Prüfung beim Hochladen + Hinweise aus der Vorschau)
  function warnPop(id) {
    var x = S.cart.filter(function (c) { return c.id === id; })[0]; if (!x) return; var back = document.activeElement;
    var L = (x.checks || []).map(function (c) { return [c.level, c.text]; }).concat((x.clientWarn || []).map(function (t) { return ["warn", t]; }));
    var m = document.createElement("div"); m.className = "ps-pop"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Hinweise zur Datei");
    m.innerHTML = '<div class="ps-pop-c ps-warnpop"><div class="ps-pop-b"><span class="ps-pop-k">' + esc(x.title) + " · " + esc(x.fileName || "Druckdatei") + "</span><h3>Hinweise zur Datei</h3>" +
      (L.length ? '<ul class="ps-wl">' + L.map(function (w) { return '<li class="' + (w[0] === "error" ? "e" : "w") + '"><span aria-hidden="true">' + (w[0] === "error" ? "✕" : "⚠") + "</span><span>" + esc(w[1]) + "</span></li>"; }).join("") + "</ul>"
        : "<p>Bei der automatischen Prüfung gab es Hinweise zu dieser Datei. Öffne das Druck-PDF und kontrolliere Format, Ränder und Bildqualität.</p>") +
      '<p class="pd-muted">Das sind Hinweise, keine Fehler, die eine Bestellung verhindern. Du kannst so bestellen, die Datei ersetzen (Position entfernen und neu hochladen) oder an der Kasse den Profi-Datencheck wählen – dann sehen wir sie uns vor dem Druck persönlich an.</p>' +
      '<div class="ps-pop-a">' + (x.fileId ? '<a class="ps-btn primary" target="_blank" rel="noopener" href="/print/api/file/' + esc(x.fileId) + "?t=" + esc(x.fileToken) + '&pdf=1">Druck-PDF ansehen</a>' : "") + '<button type="button" class="ps-btn" data-popx="1">Schließen</button></div></div><button type="button" class="ps-pop-x" data-popx="1" aria-label="Schließen">×</button></div>';
    var close = function () { m.remove(); document.removeEventListener("keydown", k0); if (back && back.focus) back.focus(); }, k0 = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    m.addEventListener("click", function (e) { if (e.target === m || e.target.closest("[data-popx]")) close(); });
    document.addEventListener("keydown", k0); document.body.appendChild(m); var f = m.querySelector("[data-popx]"); if (f) f.focus();
  }
  // „Wir gestalten für dich“: Pop-up mit aktueller Konfiguration, Briefing-Text, Dateien und Kontakt → Anfrage an FS Creative (statt Kontaktformular)
  function briefPop() {
    var p = S.prod; if (!p) return; var back = document.activeElement, files = [], me = S.me || {}, cu = S.customer || {}, t0 = Date.now();
    var pr = S.price, co = S.ctype === "company", priceTxt = pr ? eur(co ? pr.net : pr.gross) + (co ? " netto" : " inkl. USt") : "";
    var labels = (pr && pr.labels && pr.labels.length ? pr.labels : p.props.map(function (x) { return [x.title, labelOf(x.slug)]; })).filter(function (l) { return l && l[1]; });
    var link = ""; try { link = cfgLink(p.key, cfgPack()); } catch (e) {}
    var val = function (k) { return esc(cu[k] || me[k] || ""); };
    var m = document.createElement("div"); m.className = "ps-pop"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Gestaltung anfragen");
    m.innerHTML = '<div class="ps-pop-c ps-brief"><div class="ps-pop-b"><span class="ps-pop-k">Wir gestalten für dich</span><h3>Gestaltung anfragen</h3><p>Sag uns kurz, was drauf soll – wir melden uns mit Entwurf und Angebot. Gedruckt wird erst nach deiner Freigabe.</p>' +
      '<div class="ps-brief-cfg"><b>' + esc(p.title) + " · " + totalCopies().toLocaleString(NLOC) + "\u00a0" + U() + "</b><span>" + esc(labels.map(function (l) { return l[1]; }).join(" · ")) + "</span>" + (priceTxt ? "<span>Druckpreis laut Konfiguration: " + esc(priceTxt) + " (Gestaltung nach Angebot)</span>" : "") + "</div>" +
      '<label class="ps-bf"><span>Was soll gestaltet werden? *</span><textarea id="bfText" rows="5" maxlength="4000" placeholder="z. B. Anlass, Texte, Stil, Farben, was dir wichtig ist …"></textarea></label>' +
      '<div class="ps-bf"><span>Dateien (optional) – Logo, Fotos, Texte · max. 5 Dateien à 15 MB</span><label class="ps-drop small ps-bfdrop"><input type="file" id="bfFiles" multiple accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,.svg,.ai,.eps,.psd,.tif,.tiff,.zip,.doc,.docx,.txt,.rtf,.odt"><b>Dateien auswählen oder hierher ziehen</b></label><ul class="ps-bfl" id="bfList"></ul></div>' +
      '<div class="ps-bf2"><label class="ps-bf"><span>Name *</span><input id="bfName" autocomplete="name" value="' + esc([cu.firstName || me.firstName, cu.lastName || me.lastName].filter(Boolean).join(" ")) + '"></label><label class="ps-bf"><span>E-Mail *</span><input id="bfMail" type="email" autocomplete="email" value="' + val("email") + '"></label>' +
      '<label class="ps-bf"><span>Telefon</span><input id="bfTel" type="tel" autocomplete="tel" value="' + val("phone") + '"></label><label class="ps-bf"><span>Firma / Verein</span><input id="bfCo" autocomplete="organization" value="' + val("company") + '"></label></div>' +
      '<input type="text" id="bfHp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px">' +
      '<label class="ps-cb"><input type="checkbox" id="bfOk"><span>Ich bin einverstanden, dass FS Creative meine Angaben und Dateien zur Bearbeitung dieser Anfrage speichert (<a href="/datenschutz" target="_blank" rel="noopener">Datenschutz</a>).</span></label>' +
      '<p class="ps-err" id="bfErr" hidden></p><div class="ps-pop-a"><button type="button" class="ps-btn primary" id="bfSend">Anfrage senden</button><button type="button" class="ps-btn" data-popx="1">Abbrechen</button></div></div>' +
      '<button type="button" class="ps-pop-x" data-popx="1" aria-label="Schließen">×</button></div>';
    var q = function (id) { return m.querySelector("#" + id); }, err = function (t) { var e = q("bfErr"); if (!e) return; e.textContent = t || ""; e.hidden = !t; };
    var list = function () { q("bfList").innerHTML = files.map(function (f, i) { return "<li><span>📎 " + esc(f.name) + " <small>" + Math.max(1, Math.round(f.size / 1024)).toLocaleString(NLOC) + ' KB</small></span><button type="button" class="ps-link" data-bfdel="' + i + '">Entfernen</button></li>'; }).join(""); };
    var add = function (fl) { [].forEach.call(fl || [], function (f) { if (files.length >= 5) { err("Maximal 5 Dateien."); return; } if (f.size > 15 * 1024 * 1024) { err("„" + f.name + "“ ist größer als 15 MB."); return; } files.push(f); }); list(); };
    var close = function () { m.remove(); document.removeEventListener("keydown", k0); if (back && back.focus) back.focus(); }, k0 = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    m.addEventListener("click", function (e) { if (e.target === m || e.target.closest("[data-popx]")) { close(); return; } var d = e.target.closest("[data-bfdel]"); if (d) { files.splice(+d.getAttribute("data-bfdel"), 1); list(); } });
    m.addEventListener("change", function (e) { if (e.target.id === "bfFiles") { err(""); add(e.target.files); e.target.value = ""; } });
    var dz = m.querySelector(".ps-bfdrop"); ["dragover", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); if (ev === "drop") { err(""); add(e.dataTransfer && e.dataTransfer.files); } }); });
    var up = function (f) { return new Promise(function (ok, no) { var x = new XMLHttpRequest(); x.open("POST", "/print/api/brief/file"); x.setRequestHeader("X-Print-Shop", "1"); x.setRequestHeader("Content-Type", "application/octet-stream"); x.setRequestHeader("X-File-Name", encodeURIComponent(f.name));
      x.onload = function () { var j = null; try { j = JSON.parse(x.responseText); } catch (e) {} if (j && j.ok) ok(j); else no(new Error((j && j.error) || "Upload fehlgeschlagen")); }; x.onerror = function () { no(new Error("Keine Verbindung")); }; x.send(f); }); };
    q("bfSend").addEventListener("click", function () {
      var b = this, text = q("bfText").value.trim(), name = q("bfName").value.trim(), mail = q("bfMail").value.trim();
      if (!text && !files.length) { err("Bitte kurz beschreiben, was gestaltet werden soll."); q("bfText").focus(); return; }
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { err("Bitte Name und eine gültige E-Mail-Adresse angeben."); return; }
      if (!q("bfOk").checked) { err("Bitte die Einwilligung zum Datenschutz bestätigen."); return; }
      err(""); b.disabled = true; var done = [], i = 0;
      var next = function () { if (i >= files.length) return send(); b.textContent = "Datei " + (i + 1) + " von " + files.length + " wird hochgeladen …"; up(files[i]).then(function (j) { done.push({ id: j.id, token: j.token }); i++; next(); }).catch(function (e) { b.disabled = false; b.textContent = "Anfrage senden"; err(e.message); }); };
      var send = function () { b.textContent = "Wird gesendet …";
        api("/print/api/brief", { name: name, email: mail, phone: q("bfTel").value.trim(), company: q("bfCo").value.trim(), text: text, consent: true, website: q("bfHp").value, t: t0, files: done,
          cfg: { product: p.key, title: p.title, copies: totalCopies(), price: priceTxt, labels: labels.slice(0, 14), link: link } }).then(function (j) {
          if (!j.ok) { b.disabled = false; b.textContent = "Anfrage senden"; err(j.error || "Konnte nicht gesendet werden."); return; }
          m.querySelector(".ps-pop-b").innerHTML = '<span class="ps-pop-k">Wir gestalten für dich</span><h3>Danke, ' + esc(name.split(" ")[0]) + '! 🎉</h3><p>Deine Anfrage für ' + esc(p.title) + " ist bei uns angekommen" + (done.length ? " – samt " + done.length + (done.length === 1 ? " Datei" : " Dateien") : "") + ". Wir melden uns in der Regel innerhalb von 1–2 Werktagen mit Entwurf und Angebot an " + esc(mail) + '.</p><div class="ps-pop-a"><button type="button" class="ps-btn primary" data-popx="1">Schließen</button></div>';
        }).catch(function () { b.disabled = false; b.textContent = "Anfrage senden"; err("Keine Verbindung – bitte erneut versuchen."); }); };
      next();
    });
    document.addEventListener("keydown", k0); document.body.appendChild(m); var tf = q("bfText"); if (tf) tf.focus();
  }
  function galImgs(p) { var im = (p.images || []).filter(imgOk); if (!im.length && imgOk(p.img)) im = [p.img];
    if (p.bicImgs) { var cur = S.prod === p && S.sel ? S.sel : (p.defaults || {}), bc = cur.color || (p.defaults && p.defaults.color), bk = p.bicFam ? (cur.ausfuehrung || (p.defaults || {}).ausfuehrung) + "|" + bc : bc; return ((p.bicImgs[bk] || im) || []).filter(imgOk); }   // BIC (17.12.2026): Fotos der gewählten Farbe (Familie: der gewählten Ausführung)
    if (p.cap && p.capViews && im.length) {   // Caps (Simon 07.12.2026): vorne, hinten, Seiten, flach – jeweils in der gewählten Farbe
      var cc = (S.prod === p && S.sel && S.sel.color) || (p.defaults && p.defaults.color), mk = function (f) { return im[0].replace(/([?&]f=)[^&]*/, "$1" + encodeURIComponent(f)); };
      return [mk(cc)].concat((p.capViews[cc] || []).map(function (v) { return mk(cc + "-" + v); }), im.filter(function (u) { return /[?&]f=multi\b/.test(u); })); }
    if (p.own && S.prod === p && S.sel && S.sel.color && im.length) im = [im[0].replace(/([?&]f=)[^&]*/, "$1" + encodeURIComponent(S.sel.color))].concat(im.slice(1));   // eigenes Feuerzeug: Bild in der gewählten Gehäusefarbe
    return im; }
  /* Prüfbefund 18.12.2026: BIC-Farben ohne eigenes Foto zeigen das Foto einer anderen Farbe → deutliches Farbfeld + Hinweis „Foto beispielhaft – deine Farbe: …“ */
  function noPhColor(p) {
    if (!p || !p.bicNoPh || !p.bicNoPh.length) return null;
    var cur = S.prod === p && S.sel ? S.sel : (p.defaults || {}), bc = cur.color || (p.defaults && p.defaults.color), bk = p.bicFam ? (cur.ausfuehrung || (p.defaults || {}).ausfuehrung) + "|" + bc : bc;
    if (p.bicNoPh.indexOf(bk) < 0) return null;
    var pr = (p.props || []).filter(function (x) { return x.slug === "color"; })[0], o = pr && (pr.options || []).filter(function (x) { return x.slug === bc; })[0];
    return o ? { name: o.name, hex: o.color || "#cccccc", hex2: o.color2 || "" } : null;
  }
  function noPhDot(c, sz) { return '<span aria-hidden="true" style="display:inline-block;vertical-align:middle;flex:none;width:' + sz + "px;height:" + sz + "px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35);background:" + esc(c.hex2 ? "linear-gradient(135deg," + c.hex + " 50%," + c.hex2 + " 50%)" : c.hex) + '"></span>'; }
  function noPhNote(c) { return c ? '<p class="ps-help" role="note" style="margin:6px 0 0;display:flex;align-items:center;gap:8px">' + noPhDot(c, 22) + "<span>Foto beispielhaft – deine Farbe: <b>" + esc(c.name) + "</b></span></p>" : ""; }
  function galleryHtml(p) {
    var im = galImgs(p); if (!im.length) return "";
    var i = Math.min(S.gal, im.length - 1), np = noPhColor(p);
    return '<div class="ps-gal' + (p.own ? " own" : "") + '"><div class="main"><img src="' + esc(im[i]) + '" alt="' + esc(p.title) + '" data-galzoom="1"><button type="button" class="ps-gal-z" data-galzoom="1" aria-label="Bild vergrößern" title="Vergrößern">⤢</button>' + (np ? '<span style="position:absolute;top:10px;right:10px;pointer-events:none">' + noPhDot(np, 44) + "</span>" : "") + (p.glb ? '<button type="button" class="ps-3dbtn" data-own3d="1" aria-label="In 3D ansehen und drehen">↻ 3D ansehen</button>' : "") + (p.own ? '<span class="ps-visnote">Abbildung dient nur zur Visualisierung</span>' : "") + (im.length > 1 ? '<span class="ps-gal-n">' + (i + 1) + " / " + im.length + "</span>" : "") + "</div>" + (im.length > 1 ? '<div class="th">' + im.map(function (u, k) { return '<button type="button" data-gal="' + k + '" aria-label="Bild ' + (k + 1) + '" aria-pressed="' + (k === i) + '"><img src="' + esc(u.replace(/w=\d+/, "w=160")) + '" alt="" loading="lazy"></button>'; }).join("") + "</div>" : "") + noPhNote(np) + "</div>";
  }
  /* 3D-Ansicht der eigenen Werbefeuerzeuge (Simon 04.12.2026): Blender-Modell in echten Maßen (GLB) mit Google model-viewer (erst bei Bedarf geladen),
     Gehäusefarbe zum Ansehen umschaltbar, im Logo-Schritt mit dem eigenen Logo vorne/hinten auf der echten Druckfläche (Materialien Logo_vorne/Logo_hinten) */
  var mvLoad = null;
  function needMV() {
    if (!window.customElements) return Promise.resolve(false); if (customElements.get("model-viewer")) return Promise.resolve(true);
    if (!mvLoad) mvLoad = new Promise(function (res) { var s = document.createElement("script"); s.type = "module"; s.src = "/print/model-viewer.min.js?v=" + (window.PRINT_V || "1"); s.onload = function () { customElements.whenDefined("model-viewer").then(function () { res(true); }); }; s.onerror = function () { mvLoad = null; res(false); }; document.head.appendChild(s); });
    return mvLoad;
  }
  // Logo mittig in die Druckfläche (Seitenverhältnis aw:ah) setzen → PNG mit Transparenz für die Logo-Fläche des Modells
  function logoTex(src, aw, ah) { return new Promise(function (res) { var im = new Image(); if (!/^data:/.test(src)) im.crossOrigin = "anonymous";
    im.onload = function () { try { var W = 1024, H = Math.max(16, Math.round(W * ah / aw)), cv = document.createElement("canvas"); cv.width = W; cv.height = H; var x = cv.getContext("2d"), f = Math.min(W * 0.96 / im.naturalWidth, H * 0.96 / im.naturalHeight), w = im.naturalWidth * f, h = im.naturalHeight * f; x.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); res(cv.toDataURL("image/png")); } catch (e) { res(null); } };
    im.onerror = function () { res(null); }; im.src = src; }); }
  function own3dPop() {
    var p = S.prod; if (!p || !p.glb) return; var back = document.activeElement;
    var cp = (p.props || []).filter(function (x) { return x.slug === "color"; })[0], cols = cp ? cp.options : [], cur = (S.sel && S.sel.color) || (p.defaults && p.defaults.color) || (cols[0] && cols[0].slug);
    var L = isLogo() && S.pmkL ? S.pmkL.filter(function (x) { return x && x.src; }) : [];
    var m = document.createElement("div"); m.className = "ps-lb ps-3dpop"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", p.title + " – 3D-Ansicht");
    m.innerHTML = '<div class="ps-3dwrap"><div class="ps-3dbox"><p class="ps-3dload"><span class="ps-spin"></span> 3D-Ansicht wird geladen …</p></div>' +
      (cols.length > 1 ? '<div class="ps-3dcols" role="group" aria-label="Gehäusefarbe ansehen">' + cols.map(function (o) { return '<button type="button" data-c3d="' + esc(o.slug) + '" aria-pressed="' + (o.slug === cur) + '" aria-label="' + esc(o.name) + '" title="' + esc(o.name) + '" style="background:' + esc(o.color || "#ccc") + '"></button>'; }).join("") + "</div>" : "") +
      '<p class="ps-3dcap">' + (L.length ? "Dein Logo " + (L.length > 1 ? "vorne und hinten" : "auf der Druckfläche") + " · " : "") + "Ziehen zum Drehen, zoomen mit Mausrad oder zwei Fingern · echte Maße " + esc(p.sizeLabel || "") + "<br><b>Dient nur zur Visualisierung</b> – Form, Details und Farben können vom Original abweichen.</p></div>" +
      '<button type="button" class="ps-lb-x" aria-label="Schließen">×</button>';
    var mv = null, matBy = function (n) { return mv && mv.model ? mv.model.materials.filter(function (x) { return x.name === n; })[0] : null; };
    var paint = function (slug) { var o = cols.filter(function (c) { return c.slug === slug; })[0], mt = matBy("Gehaeuse"); if (o && mt && o.color) mt.pbrMetallicRoughness.setBaseColorFactor(o.color); };
    var close = function () { m.remove(); document.removeEventListener("keydown", key); document.documentElement.classList.remove("ps-noscroll"); if (back && back.focus) back.focus(); };
    var key = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    m.addEventListener("click", function (e) { var c = e.target.closest("[data-c3d]"); if (c) { cur = c.getAttribute("data-c3d"); [].forEach.call(m.querySelectorAll("[data-c3d]"), function (b) { b.setAttribute("aria-pressed", String(b === c)); }); paint(cur); return; }
      if (e.target === m || e.target.closest(".ps-lb-x")) close(); });
    document.addEventListener("keydown", key); document.documentElement.classList.add("ps-noscroll"); document.body.appendChild(m); var x0 = m.querySelector(".ps-lb-x"); if (x0) x0.focus();
    needMV().then(function (ok) { var box = m.querySelector(".ps-3dbox"); if (!box || !m.parentNode) return;
      if (!ok) { box.innerHTML = '<p class="ps-3dload">Die 3D-Ansicht wird von diesem Browser leider nicht unterstützt.</p>'; return; }
      box.innerHTML = '<model-viewer src="' + esc(p.glb) + '" camera-controls touch-action="pan-y" shadow-intensity="1" shadow-softness="0.9" exposure="1.05" environment-image="neutral" camera-orbit="0deg 84deg auto" interaction-prompt="none" alt="' + esc(p.title) + ' in 3D"></model-viewer>';
      mv = box.querySelector("model-viewer");
      mv.addEventListener("load", function () { paint(cur);
        L.forEach(function (l) { var mt = matBy(l.slug === "area2" || l.slug === "positions_back" ? "Logo_hinten" : "Logo_vorne"), a = l.area || [50, 20]; if (!mt) return;
          logoTex(l.src, a[0], a[1]).then(function (u) { return u ? mv.createTexture(u) : null; }).then(function (t) { if (t) mt.pbrMetallicRoughness.baseColorTexture.setTexture(t); }).catch(function () {}); }); }, { once: true });
      mv.addEventListener("error", function () { box.innerHTML = '<p class="ps-3dload">Das 3D-Modell konnte nicht geladen werden.</p>'; }, { once: true });
    });
  }
  // Großansicht der Produktbilder: Klick aufs Bild, Pfeile/Wischen zum Blättern, Esc oder Klick daneben schließt
  // own = { title, ims, alts } für andere Bilderreihen (Druckprojekte aus der Region, Wunsch Simon 06.11.2026)
  function galPop(i, own) {
    var p = own || S.prod, im = own ? own.ims : p ? galImgs(p) : []; if (!im.length) return; var k = Math.max(0, Math.min(i || 0, im.length - 1)), back = document.activeElement;
    var m = document.createElement("div"); m.className = "ps-lb"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", p.title + " – Bilder");
    var draw = function () { m.innerHTML = '<img src="' + esc(String(im[k]).replace(/w=\d+/, "w=1800")) + '" alt="' + esc(own && own.alts ? own.alts[k] : p.title + " – Bild " + (k + 1)) + '">' +
      (im.length > 1 ? '<button type="button" class="ps-lb-n p" data-lb="-1" aria-label="Vorheriges Bild">‹</button><button type="button" class="ps-lb-n n" data-lb="1" aria-label="Nächstes Bild">›</button><span class="ps-lb-c">' + (own && own.alts ? esc(own.alts[k]) + " · " : "") + (k + 1) + " / " + im.length + "</span>" : "") +
      '<button type="button" class="ps-lb-x" aria-label="Schließen">×</button>'; var x = m.querySelector(".ps-lb-x"); if (x) x.focus(); };
    var go = function (d) { k = (k + d + im.length) % im.length; draw(); };
    var close = function () { m.remove(); document.removeEventListener("keydown", key); document.documentElement.classList.remove("ps-noscroll"); if (back && back.focus) back.focus(); };
    var key = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } else if (e.key === "ArrowLeft" && im.length > 1) go(-1); else if (e.key === "ArrowRight" && im.length > 1) go(1); };
    m.addEventListener("click", function (e) { var b = e.target.closest("[data-lb]"); if (b) { go(+b.getAttribute("data-lb")); return; } if (e.target === m || e.target.closest(".ps-lb-x")) close(); });
    var x0 = null; m.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    m.addEventListener("touchend", function (e) { if (x0 == null || im.length < 2) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); });
    document.addEventListener("keydown", key); document.documentElement.classList.add("ps-noscroll"); document.body.appendChild(m); draw();
  }
  function aboutHtml(p) {
    var va = p.bicFam && p.varAbout && S.prod === p && S.sel ? p.varAbout[S.sel.ausfuehrung] : "";   // BIC-Familie (17.12.2026): Beschreibung der gewählten Ausführung
    var t = (va ? txt(va) : "") || txt(p.about) || (/\n/.test(String(p.summary || "")) ? txt(p.summary) : "") || (/\n/.test(String(p.desc || "")) ? txt(p.desc) : ""); if (!t && !p.summary) return "";
    var lines = t.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean), bul = lines.filter(function (x) { return /^[-*•]/.test(x); });
    var body = (lines.filter(function (x) { return !/^[-*•]/.test(x); }).map(function (x) { return "<p>" + esc(x.replace(/[#*_]+/g, "")) + "</p>"; }).join("")) + (bul.length ? "<ul>" + bul.map(function (x) { return "<li>" + esc(x.replace(/^[-*•]\s*/, "").replace(/[#*_]+/g, "")) + "</li>"; }).join("") + "</ul>" : "");
    // Produkttext immer sichtbar (Anfang), alles Weitere von Print.com eingeklappt darunter
    var paras = lines.filter(function (x) { return !/^[-*•]/.test(x); }).map(function (x) { return x.replace(/[#*_]+/g, ""); }), headN = 0, len = 0;
    if (!bul.length) paras = paras.map(function (x) { return /:\s*$/.test(x) ? x.replace(/(^|[.!?])\s*[^.!?]*:\s*$/, "$1").trim() : x; }).filter(Boolean);   // „Vorteile …:“ ohne Liste darunter abschneiden
    while (headN < paras.length && (headN === 0 || len + paras[headN].length < 380)) { len += paras[headN].length; headN++; }
    var head = paras.slice(0, headN), tail = paras.slice(headN), li = function (l) { return l.length ? "<ul>" + l.map(function (x) { return "<li>" + esc(x.replace(/^[-*•]\s*/, "").replace(/[#*_]+/g, "")) + "</li>"; }).join("") + "</ul>" : ""; };
    if (!lines.length) return '<div class="ps-about"><p>' + esc(lead(p.summary)) + "</p></div>";
    var shortBul = bul.length <= 6 && !tail.length;
    return '<div class="ps-about' + (len > 160 || tail.length || bul.length ? " clamp" : "") + '">' + head.map(function (x) { return "<p>" + esc(x) + "</p>"; }).join("") + (shortBul ? li(bul) : "") +
      (tail.length || !shortBul ? '<details class="ps-more-txt"><summary>Mehr zum Produkt</summary>' + tail.map(function (x) { return "<p>" + esc(x) + "</p>"; }).join("") + (shortBul ? "" : li(bul)) + "</details>" : "") + '<button type="button" class="ps-link ps-about-more" data-aboutmore="1">Mehr lesen</button></div>';
  }
  document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-aboutmore]"); if (b && b.parentNode) { b.parentNode.classList.remove("clamp"); b.remove(); } });   // Handy: Produkttext erst gekürzt
  // ── Technische Daten: Format, Material, Druck, fest vorgegebene Ausstattung (z. B. Ösen, Druckverfahren) + Einsatz/Beständigkeit je Material ──
  function fmtSize(w, h) { if (Math.max(w, h) < 1000) return mmF(w) + " × " + mmF(h) + " mm"; var big = Math.max(w, h) >= 10000, u = function (v) { return big && v >= 1000 ? String(Math.round(v / 10) / 100).replace(".", ",") + " m" : String(Math.round(v) / 10).replace(".", ",") + " cm"; }; return u(w) + " × " + u(h); }
  var USE = [   // [Muster im Material/Produkt, Einsatz, Eigenschaften] – erste passende Regel gilt
    [/vlies|non.?woven|recyban/i, "Außen, für Events und Aktionen", "Leicht, PVC-frei und recycelbar; wetterfest für Veranstaltungen und Saisonaktionen – nicht für den jahrelangen Dauereinsatz gedacht"],
    [/mesh|gitter|\bnetz/i, "Außen", "Winddurchlässig dank feiner Löcher – für Gerüste, Bauzäune und windige Standorte; wetterfest und reißfest"],
    [/blockout/i, "Innen & außen", "Lichtundurchlässig – auch beidseitig bedruckt scheint nichts durch; wetterfest und reißfest"],
    [/backlit|citylight/i, "Leuchtkästen & Schaufenster", "Für Hinterleuchtung gemacht – Farben leuchten gleichmäßig"],
    [/frontlit|\bpvc\b|\bplanen?\b/i, "Außen", "Wetterfest, reißfest und UV-beständig – der Standard für Banner im Freien"],
    [/\bpes\b|polyester|textil|\bstoff|fahne|flag/i, "Innen & außen", "Knitterarm, leicht und edel in der Optik – für Messen, Rahmen und Beachflags"],
    [/blueback/i, "Außen auf Plakatwänden", "Blickdichte blaue Rückseite – zum Kleistern auf Plakatwände; Papier, daher nur begrenzt witterungsbeständig"],
    [/yupo|teslin|synaps|reißfest|reissfest|synthet|polyart/i, "Innen & außen", "Wasser- und reißfest – hält Regen, Fett und Knicke aus"],
    [/vinyl|folie|foil/i, "Innen & außen", "Wasserfest und robust; Haltbarkeit draußen je nach Untergrund und Witterung"],
    [/forex|hartschaum|dibond|\balu|acryl|plexi|kapa|wabe|karton.?platte/i, "Innen (je nach Platte auch außen)", "Formstabile Platte – direkt aufstellbar oder montierbar"],
    [/papier|paper|bilderdruck|gesatineerd|silk|offset|recycl|karton|board|biotop|recystar|bankpost|\d{2,3}\s*g/i, "Innenbereich", "Papier ist nicht wetterfest – draußen nur kurzzeitig oder geschützt (z. B. hinter Glas)", 1]   // nur ab A4 (Plakate) – bei Visitenkarten & Co. selbstverständlich
  ];
  var BAG_RX = /tasche|beutel|\bbags?\b|tote|rucksack|shopper/i;
  // Produktgröße (z. B. Tasche „43 × 18 × 35 cm“): eigenes Feld vom Server, sonst Größen-Angabe aus den Produktdaten – immer getrennt von der Druckfläche
  function prodSize(p) {
    if (p.sizeLabel && /\d/.test(p.sizeLabel)) return p.sizeLabel.replace(/\s*[x*]\s*/g, " × ");
    var s = (p.specs || []).filter(function (x) { return x[2] === "size" && /\d/.test(x[1]); })[0]; if (!s) return "";
    var t = /\(([^)]*)\)/.exec(s[0]); return s[1].replace(/\s*[x*]\s*/g, " × ") + (t && /x|×/.test(t[1]) ? " (" + t[1].replace(/\s*x\s*/g, " × ") + ")" : "");
  }
  function prodMm(p) { var t = prodSize(p).replace(/,/g, "."), m = /(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)(?:\s*×\s*(\d+(?:\.\d+)?))?\s*(mm|cm)?/.exec(t); if (!m) return null; var f = m[4] === "mm" ? 1 : 10; return { w: +m[1] * f, h: +(m[3] || m[2]) * f }; }   // B × T × H → Ansicht B × H
  function specRows(p) {
    var rows = [], sp = p.props.filter(function (x) { return x.slug === "size"; })[0], sz = sizeOf(), specs = p.specs || [], hasDims = !sp && sz;
    var psz = prodSize(p), gift = (p.group || (p.cat && p.cat.main)) === "gifts-merchandise-promotional";
    /* Werbeartikel (Simon 18.12.2026): die Größen-Option ist meist die Druckfläche (Ventilator „20 × 15 mm“), nicht das Produkt → so benennen, wenn
       die Option so heißt oder das Produkt eigene Maße hat */
    var szArea = sp && (/druck|bedruck|logo/i.test(sp.title || "") || (gift && specs.some(function (x) { return x[2] !== "size" && /produkt|product/i.test(x[0] + " " + x[2]) && /\d/.test(x[1]); })));
    if (sp && sz && !isCustom()) rows.push([szArea ? "Druckfläche" : "Format", labelOf("size") + (/\d\s*[x×]\s*\d/.test(labelOf("size")) ? "" : " · " + fmtSize(sz.w, sz.h))]);
    else if (sz && p.dimsArea) { if (psz) rows.push(["Produktgröße", psz]); rows.push(["Druckfläche", "max. " + fmtSize(sz.w, sz.h)]); }
    else if (sz) rows.push([isCustom() || p.kind === "banner" ? "Format (gewählt)" : "Endformat", fmtSize(sz.w, sz.h)]);
    var mat = labelOf("material") || (specs.filter(function (x) { return x[2] === "material"; })[0] || [])[1] || "";
    specs.forEach(function (x) { if (x[2] === "size" && (hasDims || psz)) return; rows.push([x[0].replace(/\s*\(.*\)$/, ""), x[1]]); });
    var u = null; [mat, labelOf("color_material"), p.title + " " + (p.desc || "")].some(function (hay) { if (!hay) return false; for (var i = 0; i < USE.length; i++) if (USE[i][0].test(hay)) { u = USE[i]; return true; } return false; });   // Material zuerst, dann Produkt
    if (u && u[3] && !(sz && Math.max(sz.w, sz.h) >= 290)) u = null;
    // Einsatz/Beständigkeit beschreiben Druckmaterialien (Banner, Plakate, Platten) – nie bei Werbeartikeln (Kunststoff-Ventilator bekam den Stofftext, 18.12.2026)
    if (u && !gift && p.kind !== "textile" && p.kind !== "promo" && !BAG_RX.test(p.title + " " + (p.cat && p.cat.subName || ""))) { rows.push(["Einsatz", u[1]]); rows.push(["Beständigkeit", u[2]]); }
    var fin = labelOf("finish"); if (fin && /kaschier|lamin|cellophan/i.test(fin)) rows.push(["Schutz", "Folienkaschierung schützt vor Feuchtigkeit, Kratzern und Abrieb"]);
    return rows;
  }
  function specsHtml(p) {
    var tx = kind() === "textile" || kind() === "promo";   // Textil/Werbeartikel: nur Marke, Material & Co. (Größen/Druck wählt man unten)
    var rows = tx ? (p.specs || []).filter(function (x) { return !/^(size|printtype|quality_level|color.*|textile_sizes)$/.test(x[2]) && !/^variabel$/i.test(x[1]); }).map(function (x) { return [x[0].replace(/\s*\(.*\)$/, ""), x[1]]; }) : specRows(p);
    if (tx) { var ps = prodSize(p), la = logoPositions(); rows = (ps ? [["Produktgröße", ps]] : []).concat(la.length && la[0].area ? [[la.length > 1 ? "Druckflächen" : "Druckfläche", la.map(function (x) { return (la.length > 1 ? x.title + ": " : "max. ") + mmF(x.area[0]) + " × " + mmF(x.area[1]) + " mm"; }).join(" · ")]] : [], rows); }
    if (rows.length < (tx ? 1 : 2)) return "";
    return '<details class="ps-specs"' + (!p.props.length ? " open" : "") + '><summary>Technische Daten <span class="pd-muted">· ' + rows.length + " Angaben</span></summary><dl>" + rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("") + "</dl></details>";
  }
  // ── Schnellauswahl: drei fertige Pakete (Beliebt / Günstig / Hochwertig) – ein Klick, darunter weiterhin die volle Auswahl ──
  var PRE = {};
  function presetsOldOf(p) {   // bis 18.11.2026 (Beliebt / Hochwertig) – ersetzt durch drei Stufen weiter unten
    if (kind() === "banner" && S.presetBase && p.custom) {   // Banner (Wunsch Simon 05.11.2026): klassisch (PVC) und winddurchlässig (Mesh), je 2 × 1 m
      var bm = p.props.filter(function (x) { return x.slug === "material"; })[0]; if (!bm) return [];
      var pvc = bm.options.filter(function (o) { return /frontlit/i.test(o.name + o.slug) && /510/.test(o.name + o.slug); })[0] || bm.options.filter(function (o) { return /frontlit|pvc/i.test(o.name + o.slug) && !/blockout|mesh/i.test(o.name + o.slug); })[0],
        mesh = bm.options.filter(function (o) { return /mesh/i.test(o.name + o.slug); })[0];
      if (!pvc || !mesh) return [];
      var f = p.custom.unit === "cm" ? 10 : 1, mkb = function (sl) { return Object.assign({}, S.presetBase, { material: sl }); }, mw = Math.max(p.custom.minW, Math.min(p.custom.maxW, 2000)), mh = Math.max(p.custom.minH, Math.min(p.custom.maxH, 1000));   // Grenzen in mm, Eingabe in der Produkteinheit
      return { base: mkb(pvc.slug), cheap: [], prem: excluded(mkb(mesh.slug)) ? null : mkb(mesh.slug), fin: null, names: ["Klassisch", "Winddurchlässig"], icons: ["▭", "≋"], custom: { w: mw / f, h: mh / f }, sizeTxt: fmtSize(mw, mh) };
    }
    if (kind() !== "flat" || !S.presetBase) return [];
    var prop = function (sl) { return p.props.filter(function (x) { return x.slug === sl; })[0]; }, mat = prop("material"), fin = prop("finish"), base = S.presetBase;
    if (!mat) return [];
    var gr = function (o) { return +((String(o.name).match(/(\d{2,4})\s*g/) || [])[1] || 0); }, ob = function (sl) { return mat.options.filter(function (o) { return o.slug === sl; })[0] || {}; };
    var coated = mat.options.filter(function (o) { return /gesatineerd|silk/.test(o.slug) && gr(o) >= 90; }), g0 = gr(ob(base.material)) || 135;
    var ok = function (sel) { return !excluded(sel); }, mk = function (o) { return Object.assign({}, base, o); };
    // Günstig: Kandidaten (leichtere bzw. gleich schwere Papiere) – gewählt wird nach echtem Preis
    var cheap = [];   // bewusst kein „Günstig“-Paket: nur Beliebt und Hochwertig
    // Hochwertig: schwereres mattes Papier + matte Folie, sonst Rückfall-Varianten
    var lams = fin ? fin.options.filter(function (o) { return /matt|scratch/.test(o.slug) && /lamin/.test(o.slug); }).sort(function (a, b) { return (/^double/.test(b.slug) === (base.printtype === "44")) - (/^double/.test(a.slug) === (base.printtype === "44")); }) : [];
    if (lams.some(function (o) { return /scratch/.test(o.slug); })) lams = lams.filter(function (o) { return /scratch/.test(o.slug); });
    var heav = coated.filter(function (o) { return /silk/.test(o.slug) && gr(o) > g0; }).sort(function (a, b) { return Math.abs(gr(a) - g0 * 1.35) - Math.abs(gr(b) - g0 * 1.35); });
    var prem = []; heav.slice(0, 3).forEach(function (h) { lams.slice(0, 2).forEach(function (l) { prem.push(mk({ material: h.slug, finish: l.slug })); }); }); lams.slice(0, 2).forEach(function (l) { prem.push(mk({ finish: l.slug })); }); heav.slice(0, 2).forEach(function (h) { prem.push(mk({ material: h.slug })); });
    prem = prem.filter(ok)[0];
    return { base: mk({}), cheap: cheap, prem: prem, fin: fin };
  }
  function presetOldHtml(p) {
    var P = presetsOf(p); if (!P || !P.base) return "";
    var co = S.ctype === "company", key = function (sel) { return JSON.stringify([sel, S.copies, S.urgency, S.ctype, S.pm || "auto", P.custom || null]); }, price = function (sel) { return PRE[key(sel)]; };
    var desc = function (sel) { return (P.sizeTxt ? [P.sizeTxt] : []).concat([optName("material", sel.material)]).concat(sel.finish && P.fin ? [optName("finish", sel.finish)] : []).filter(function (t) { return t && !NONE_RX.test(t); }).join(" · "); };
    var isOnC = function () { return !P.custom || (S.custom && +S.custom.w === P.custom.w && +S.custom.h === P.custom.h); };
    var isOn = function (sel) { return isOnC() && Object.keys(sel).every(function (k) { return String(S.sel[k]) === String(sel[k]); }); };
    var bp = price(P.base), cheapSel = null;
    if (bp) P.cheap.forEach(function (c) { var cp = price(c); if (cp && cp.gross < bp.gross - 0.5 && (!cheapSel || cp.gross < price(cheapSel).gross)) cheapSel = c; });
    var NM = P.names || ["Beliebt", "Hochwertig"], IC = P.icons || ["★", "◆"];
    var lite = false, l = [{ id: "beliebt", name: NM[0], icon: IC[0], sel: P.base, custom: P.custom }].concat(P.prem && !lite ? [{ id: "premium", name: NM[1], icon: IC[1], sel: P.prem, custom: P.custom }] : []);
    window.__presets = l;
    var todo = [P.base].concat(P.cheap, P.prem ? [P.prem] : []).filter(function (sel) { return !(key(sel) in PRE); });
    if (todo.length) setTimeout(function () { var left = todo.length; todo.forEach(function (sel) { var k = key(sel); PRE[k] = null;
      api("/print/api/price", Object.assign(cfgOf(), P.custom ? { custom: P.custom } : {}, { sel: sel, country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "" })).then(function (j) { PRE[k] = j.ok ? j.price : false; }).catch(function () { PRE[k] = false; }).then(function () {
        if (--left) return; var box = document.getElementById("psPre"); if (box && S.step === 2) box.outerHTML = presetHtml(S.prod); }); }); }, 0);
    if (l.length < 2 && !lite && !todo.length) return "";
    return '<section class="ps-sec ps-pre" id="psPre"><h3>Schnellauswahl <span class="pd-muted">· ein Klick, alles passend eingestellt</span></h3><div class="ps-pres">' + l.map(function (x) { var pr = price(x.sel), on = isOn(x.sel);
      return '<button type="button" class="ps-preb' + (on ? " on" : "") + '" data-preset="' + x.id + '" aria-pressed="' + on + '"><span class="pi" aria-hidden="true">' + x.icon + '</span><b>' + esc(x.name) + "</b><small>" + esc(desc(x.sel)) + '</small><span class="pp">' + (pr ? eur(co ? pr.net : pr.gross) : pr === false ? "–" : '<span class="ps-spin"></span>') + "</span>" + (on ? '<span class="ck">✓ gewählt</span>' : "") + "</button>"; }).join("") + (lite ? '<div class="ps-preb ps-prepc"><span class="pi" aria-hidden="true">🖥️</span><b>Weitere Optionen</b><small>Alle Papiere, Formate und Veredelungen findest du am PC.</small><button type="button" class="ps-link" data-act="moball">Hier alle zeigen</button></div>' : "") + "</div>" +
      '<p class="ps-pre-more">' + (lite ? "Unten siehst du die beliebtesten Optionen – Format, Papier, Veredelung und Anzahl." : (kind() === "banner" ? "Oder unten alles selbst einstellen – Größe, Material, Konfektion und Stückzahl." : "Oder unten alles selbst einstellen – Format, Papier, Veredelung und Anzahl.")) + "</p>" +
      '<p class="ps-newbie"><span aria-hidden="true">👋</span> <span><b>Neu beim Drucken?</b> Die Vorauswahl passt für die meisten – einfach auf „Weiter zur Gestaltung“. Dort lädst du deine Datei hoch, gestaltest online oder lässt uns gestalten. Unsicher? <a class="ps-link" href="#" data-chat-open>Frag uns im Chat</a>.</span></p></section>';
  }
  /* Schnellauswahl in drei Stufen (Simon 18.11.2026): Preiswert = wirklich das Günstigste (ohne Veredelung), Durchschnitt = etwas besser
     (unteres Viertel zwischen den beiden, gern der Bestseller), Hochwertig = schweres gestrichenes Material + matte Folie. Aus echten Preisen (/print/api/deltas). */
  var SV = null, svBusyK = "", svBusyAt = 0, svTry = 0, SV_FMT = ["size", "fold", "printtype"];
  function svProp(sl) { return S.prod.props.filter(function (x) { return x.slug === sl; })[0]; }
  function svQ() { var r = svProp("roll_up_banners"); return r && r.options.length > 1 ? r : svProp("material"); }
  function svOpt(pr, v) { return pr.options.filter(function (o) { return o.slug === v; })[0] || { name: "", slug: "" }; }
  var svGr = function (o) { return +((String((o.name || "") + " " + (o.slug || "")).match(/(\d{2,4})\s*(g|gr)(?![a-z])/i) || [])[1] || 0); };
  function svKey() { return JSON.stringify([S.prod.key, S.sel.size || "", S.sel.fold || "", S.sel.printtype || "", isCustom() ? [S.custom.w, S.custom.h] : 0, S.copies, S.ctype, S.urgency]); }
  function svBase() { var b = Object.assign({}, S.presetBase || S.sel); SV_FMT.forEach(function (k) { if (S.sel[k] != null) b[k] = S.sel[k]; }); return b; }
  function svCands() {
    var base = svBase(), q = svQ(), fin = svProp("finish"), C = [], seen = {};
    var none = fin ? fin.options.filter(function (o) { return NONE_RX.test(String(o.name).trim()) || /^(none|no|geen)$/i.test(o.slug); })[0] : null;
    var coat = function (o) { return /silk|gesatineerd|bilderdruck|gestrichen|coated|matt/i.test(o.slug + " " + o.name) && !/natur|offset|recycl|kraft|invercote|karton|bio/i.test(o.slug + " " + o.name) ? 1 : 0; };
    var add = function (id, sel, extra) { if (excluded(sel)) return; var k = JSON.stringify(sel); if (seen[k]) return; seen[k] = 1; var o = q ? svOpt(q, sel[q.slug]) : { name: "", slug: "" }; C.push(Object.assign({ id: id, sel: sel, gr: q ? svGr(o) : 0, co: coat(o) }, extra || {})); };
    add("base", Object.assign({}, base));
    if (!q) return C;
    var opts = q.options.filter(function (o) { return !NONE_RX.test(String(o.name).trim()) && o.slug !== "none"; });
    /* Komplett-Check 18.12.2026 (Hängeetiketten: „Stufen werden berechnet …“ 15–25 s): höchstens 7 Papiere + 4 veredelte Varianten + Basis = 1 Abfrage (statt 2 × 12) */
    if (opts.length > 7) { opts = opts.slice().sort(function (a, b) { return svGr(a) - svGr(b); }); var st = (opts.length - 1) / 6, pk = []; for (var i = 0; i < 7; i++) if (pk.indexOf(opts[Math.round(i * st)]) < 0) pk.push(opts[Math.round(i * st)]); opts = pk; }
    opts.forEach(function (o, i) { var s = Object.assign({}, base); s[q.slug] = o.slug; if (none) s.finish = none.slug; add("q" + i, s); if (none && excluded(s)) { var s2 = Object.assign({}, base); s2[q.slug] = o.slug; add("r" + i, s2); } });
    var dbl = base.printtype === "44", lams = fin ? fin.options.filter(function (o) { return /lamin|kaschier/i.test(o.slug + " " + o.name) && /matt/i.test(o.slug + " " + o.name); }) : [];
    var lamScr = lams.filter(function (o) { return /scratch|kratzfest/i.test(o.slug + " " + o.name); }); if (lamScr.length) lams = lamScr;   // Hochwertig: immer kratzfeste Kaschierung, sofern möglich (Simon 24.11.2026)
    lams.sort(function (a, b) { return (/^double|beidseit/i.test(b.slug + b.name) === dbl) - (/^double|beidseit/i.test(a.slug + a.name) === dbl); });
    q.options.filter(function (o) { return svGr(o) > 0; }).sort(function (a, b) { return (coat(b) - coat(a)) || (svGr(b) - svGr(a)); }).slice(0, 2).forEach(function (h, i) {
      lams.slice(0, 2).forEach(function (l, j) { var s = Object.assign({}, base); s[q.slug] = h.slug; s.finish = l.slug; add("p" + i + j, s, { lam: true }); }); });
    var lamC = C.filter(function (c) { return c.lam; }); return C.filter(function (c) { return !c.lam; }).slice(0, 12 - lamC.length).concat(lamC);   // veredelte Varianten (Hochwertig) nie abschneiden
  }
  function svPickFrom(key, ok) {
    var V = { key: key }; if (!ok.length) return V;
    var by = ok.slice().sort(function (a, b) { return a.net - b.net; }), hasGr = ok.some(function (c) { return c.gr > 0; });
    V.cheap = by[0];
    var pr = ok.filter(function (c) { return c.lam; }); if (!pr.length) pr = ok;
    V.prem = pr.slice().sort(function (a, b) { return hasGr ? (b.gr - a.gr) || (a.net - b.net) : b.net - a.net; })[0];
    if (V.prem === V.cheap || V.prem.net <= V.cheap.net + 0.01) V.prem = by.length > 1 && by[by.length - 1].net > V.cheap.net + 0.01 ? by[by.length - 1] : null;
    var lo = V.cheap.net, hi = V.prem ? V.prem.net : lo * 2, tgt = lo + (hi - lo) * 0.25, base = ok.filter(function (c) { return c.id === "base"; })[0];
    var btw = ok.filter(function (c) { return c !== V.cheap && c !== V.prem && !c.lam && c.net > lo + 0.01 && c.net < hi - 0.01 && (!hasGr || c.gr >= V.cheap.gr); });
    var near = function (c) { return Math.abs(c.net - tgt); }, fam = function (c) { return c.co === V.cheap.co ? 0 : 1; };   // gleiche Papierfamilie wie Preiswert (z. B. gestrichen), nur schwerer
    V.mid = base && btw.indexOf(base) > -1 && base.net <= lo + (hi - lo) * 0.45 && !fam(base) ? base : btw.sort(function (a, b) { return (fam(a) - fam(b)) || (near(a) - near(b)); })[0] || null;
    return V;
  }
  function svLoad() {
    var key = svKey(); if (svBusyK === key) return; svBusyK = key; if (!svTry) svBusyAt = Date.now();
    var C = svCands(); if (C.length < 2) { SV = { key: key }; svBusyK = ""; return; }
    var cfg = Object.assign(cfgOf(), { pm: "auto", country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "" }), parts = [];
    for (var i = 0; i < C.length; i += 12) parts.push(C.slice(i, i + 12));   // Server: max. 12 Varianten je Abfrage, Preise relativ zur gleichen Basis
    Promise.all(parts.map(function (pt) { return api("/print/api/deltas", Object.assign({}, cfg, { alts: pt.map(function (c) { return { k: c.id, sel: c.sel }; }) })); })).then(function (rs) {
      if (!S.prod || svKey() !== key) { svBusyK = ""; return; }
      var busy = rs.some(function (r) { return r && r.busy; }), D = {}; rs.forEach(function (r) { if (r && r.ok && r.d) Object.assign(D, r.d); });
      C.forEach(function (c) { var x = D[c.id]; if (x && x.busy) busy = true; c.net = x && !x.off && !x.busy && isFinite(x.net) ? +x.net : NaN; });
      var ok = C.filter(function (c) { return isFinite(c.net); });
      if (busy && svTry++ < 4) { svBusyK = ""; setTimeout(function () { if (S.step === 2) svLoad(); }, 2500); return; }
      svTry = 0; SV = svPickFrom(key, ok); svBusyK = ""; var box = document.getElementById("psPre"); if (box && S.step === 2) box.outerHTML = presetHtml(S.prod);
    }).catch(function () { svBusyK = ""; SV = { key: key }; });
  }
  function presetsOf(p) {
    if (!(kind() === "flat" || kind() === "banner") || !S.presetBase || !svQ()) return null;
    if (!SV || SV.key !== svKey()) { svLoad(); return { wait: true }; }
    var L = [["cheap", "Preiswert", "€"], ["mid", "Durchschnitt", "★"], ["prem", "Hochwertig", "◆"]].filter(function (l) { return SV[l[0]]; });
    return { list: L.map(function (l) { return { id: l[0], name: l[1], icon: l[2], sel: SV[l[0]].sel }; }) };
  }
  function presetHtml(p) {
    var P = presetsOf(p); if (!P) return "";
    if (P.wait) return '<section class="ps-sec ps-pre" id="psPre"><h3>Schnellauswahl <span class="pd-muted">· Preiswert, Durchschnitt oder Hochwertig</span></h3><p class="pd-muted"><span class="ps-spin"></span> Stufen werden berechnet …</p></section>';
    if (P.list.length < 2) return "";
    var co = S.ctype === "company", cust = isCustom() && S.custom ? { w: S.custom.w, h: S.custom.h } : null, key = function (sel) { return JSON.stringify([sel, S.copies, S.urgency, S.ctype, S.pm || "auto", cust]); }, price = function (sel) { return PRE[key(sel)]; };
    var q = svQ(), fin = svProp("finish"), desc = function (sel) { var t = [optName(q.slug, sel[q.slug])]; if (fin && sel.finish) { var fn = optName("finish", sel.finish); if (fn && !NONE_RX.test(String(fn).trim())) t.push(fn); } return t.filter(Boolean).join(" · "); };
    var isOn = function (sel) { return Object.keys(sel).every(function (k) { return String(S.sel[k]) === String(sel[k]); }); };
    var HINT = { cheap: "Das Günstigste – solide Standardqualität", mid: "Etwas besser – unsere Empfehlung", prem: "Schwer und veredelt – macht Eindruck" };
    window.__presets = P.list;
    var todo = P.list.map(function (x) { return x.sel; }).filter(function (sel) { return !(key(sel) in PRE); });
    if (todo.length) setTimeout(function () { var left = todo.length; todo.forEach(function (sel) { var k = key(sel); PRE[k] = null;
      api("/print/api/price", Object.assign(cfgOf(), { sel: sel, country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "" })).then(function (j) { PRE[k] = j.ok ? j.price : false; }).catch(function () { PRE[k] = false; }).then(function () {
        if (--left) return; var box = document.getElementById("psPre"); if (box && S.step === 2) box.outerHTML = presetHtml(S.prod); }); }); }, 0);
    return '<section class="ps-sec ps-pre" id="psPre"><h3>Schnellauswahl <span class="pd-muted">· ein Klick, alles passend eingestellt</span></h3><div class="ps-pres">' + P.list.map(function (x) { var pr = price(x.sel), on = isOn(x.sel);
      return '<button type="button" class="ps-preb' + (on ? " on" : "") + '" data-preset="' + x.id + '" aria-pressed="' + on + '"><span class="pi" aria-hidden="true">' + x.icon + '</span><b>' + esc(x.name) + "</b><small>" + esc(HINT[x.id] + " · " + desc(x.sel)) + '</small><span class="pp">' + (pr ? eur(co ? pr.net : pr.gross) : pr === false ? "–" : '<span class="ps-spin"></span>') + "</span>" + (on ? '<span class="ck">✓ gewählt</span>' : "") + "</button>"; }).join("") + "</div>" +
      '<p class="ps-pre-more">' + (kind() === "banner" ? "Oder unten alles selbst einstellen – Größe, Material, Konfektion und Stückzahl." : "Oder unten alles selbst einstellen – Format, Papier, Veredelung und Anzahl.") + "</p></section>";
  }
  /* unbedruckt geliefert (Roll-Up Banner Systeme u. a.): „ohne Druck“, keine Gestaltung – Preisfeld, mobile Leiste und Konfigurator */
  function blankProd(p) { p = p || S.prod; if (!p || isLogo()) return false; var f = p.fixed || {}; return !!(p.blank || S.noFile || String(f.printingmethod || "") === "raw_material" || /^0+$/.test(String(f.printtype || ""))); }
  /* Matte Papiere (Simon 23./24.11.2026, auch Umschläge/Einbände von Blöcken, Broschüren …): kratzfeste matte Folienkaschierung empfehlen – Veredelungs-Zeile orange,
     Hinweis + Pop-up vor der Gestaltung, bis kratzfest gewählt ist. NUR bei mattem Papier und NUR wenn kratzfest mit dem gewählten Papier wirklich möglich ist – sonst gar kein Hinweis.
     Geprüft wird die Außenseite = eigener Umschlag, sonst das Material. */
  function mattInfo(p) {
    var none = { tile: "", tileTxt: "", note: "", pop: "", scr: null, opts: [] }, k = kind(); if (!p || k === "textile" || k === "promo" || blankProd(p)) return none;
    var fx = p.fixed || {}, val = function (s) { var v = S.sel[s] != null ? S.sel[s] : fx[s]; if (v == null) return ""; var pr = (p.props || []).filter(function (x) { return x.slug === s; })[0], o = pr && pr.options.filter(function (x) { return x.slug === v; })[0]; return String(v) + " " + (o ? o.name : ""); };
    var cov = val("cover_material"), hasCov = !!cov.trim() && !/^(none|selfcover|none_cover)(\s|$)/i.test(cov.trim());
    var surf = hasCov ? cov : val("material");
    var isMatt = /silk|\bmatt/i.test(surf) && /papier|paper|silk|bilderdruck|terraprint/i.test(surf) && !/gesatineerd|gl(ä|a)nz|gloss|folie|foil|lamin|kaschier|vinyl|pvc/i.test(surf);
    if (!isMatt) return none;
    var scratchRx = /scratch|kratzfest/i;
    var finSlugs = Object.keys(Object.assign({}, fx, S.sel)).filter(function (s) { return /finish|lamin/i.test(s) && !/spot|products|calendar/i.test(s); });
    var lamVals = finSlugs.map(val).filter(function (v) { return /lamin|kaschier|cellophan/i.test(v); });
    if (lamVals.some(function (v) { return scratchRx.test(v); })) return none;
    var scr = null, opts = [];
    (p.props || []).forEach(function (pr) { if (scr || !/finish|lamin/i.test(pr.slug) || /spot/i.test(pr.slug) || !propVisible(pr)) return;
      var ok = pr.options.filter(function (o) { if (!scratchRx.test(o.slug + " " + o.name)) return false; try { var ch = resolveWith(pr.slug, o.slug); if (ch === null || Object.keys(ch).some(function (k) { return /material|weight|paper/i.test(k); })) return false; var db = dlBase(); return !(db && DLT[db + "|" + pr.slug + "|" + o.slug] === false); } catch (e) { return false; } });   // „ändert Material“ bzw. laut Print.com nicht lieferbar = mit diesem Papier nicht möglich
      if (ok.length) { scr = pr; opts = ok; } });
    if (!scr) return none;   // kratzfest mit diesem Papier nicht möglich → keine Hinweise
    var mattLam = lamVals.some(function (v) { return /matt|soft_?touch/i.test(v) && !/gloss|gl(ä|a)nz/i.test(v); }), unprot = !lamVals.length || mattLam;
    /* Simon 10.12.2026: Softtouch IST eine Folie – kratzfest als Alternative „statt Softtouch“ nennen, nicht als zusätzliche Folie */
    var soft = lamVals.some(function (v) { return /soft_?touch/i.test(v); });
    var tip = soft ? " Als Alternative empfehlen wir die <b>kratzfeste matte Folienkaschierung</b> (statt Softtouch, nicht zusätzlich) – du kannst sie oben bei der Veredelung wählen."
      : " Unsere Empfehlung: die <b>kratzfeste matte Folienkaschierung</b> – sie ist deutlich widerstandsfähiger, du kannst sie oben bei der Veredelung wählen.";
    return { tile: scr.slug, scr: scr, opts: opts, soft: soft, pop: unprot ? "matt" : "", tileTxt: soft ? "Softtouch ist empfindlich gegen Kratzer – Alternative: kratzfeste matte Folienkaschierung (statt Softtouch)." : "Bei mattem Papier dringend empfohlen: kratzfeste matte Folienkaschierung.",
      note: !unprot ? "" : '<p class="ps-help ps-info" role="note"><b>Hinweis:</b> ' + (soft ? "Softtouch ist eine samtige Folie, aber empfindlich gegen Kratzer und Fingerabdrücke – vor allem auf dunklen, vollflächigen Motiven" : mattLam ? "Mattes Papier mit normaler matter Folienkaschierung ist empfindlich" : hasCov ? "Der Umschlag bzw. Einband ist aus mattem Papier ohne Folienkaschierung" : "Mattes Papier ohne Folienkaschierung") + (soft ? "." : " – dadurch kann es zu Kratzern und Abrieb kommen.") + tip + "</p>" };
  }
  function mattNote(p) { return mattInfo(p).note; }
  /* Simon 24.11.2026: „Weiter zur Gestaltung“ bei mattem Papier ohne Schutz (keine bzw. nur normale matte Kaschierung) → Pop-up mit Haftungshinweis; mit kratzfester Kaschierung kein Pop-up */
  function mattPop(next) {
    var mi = mattInfo(S.prod), key = S.prod.key + "|" + JSON.stringify(S.sel);
    if (!mi.pop || S.mattOk === key) return false;
    var scr = mi.scr, cur = scr ? String(S.sel[scr.slug] || "") : "", opt = scr && (mi.opts.filter(function (o) { return /double|beidseitig/i.test(cur) === /double|beidseitig/i.test(o.slug + " " + o.name); })[0] || mi.opts[0]);
    var old = document.getElementById("psMattPop"); if (old) old.remove();
    var d = document.createElement("div"); d.id = "psMattPop"; d.className = "ps-mpop";
    d.innerHTML = '<div class="ps-mpop-bg" data-mp="x"></div><div class="ps-mpop-c" role="dialog" aria-modal="true" aria-labelledby="psMpT"><h3 id="psMpT">' + (mi.soft ? "⚠️ Softtouch ist nicht kratzfest" : "⚠️ Mattes Papier ohne Kratzschutz") + '</h3><p>' + (mi.soft ? "Softtouch ist eine samtige Folienkaschierung – fühlt sich toll an, ist aber empfindlich: Besonders auf dunklen, vollflächigen Motiven können durch Produktion, Weiterverarbeitung und Transport <b>Kratzer, Abrieb und Fingerabdrücke</b> sichtbar werden." : "Du hast mattes Papier ohne kratzfeste Folienkaschierung gewählt. Matte Oberflächen sind empfindlich – durch Produktion, Weiterverarbeitung und Transport kann es zu <b>Kratzern und Abrieb</b> kommen.") + '</p><p>Für solche Kratzer oder Abriebe übernehmen wir <b>keine Haftung</b>.</p>' + (opt ? (mi.soft ? '<p>Robuster ist die <b>kratzfeste matte Folienkaschierung</b> – sie ersetzt Softtouch (beide zusammen sind nicht möglich), wirkt ebenso edel matt, fühlt sich nur etwas weniger samtig an.</p>' : '<p>Mit der <b>kratzfesten matten Folienkaschierung</b> ist die Oberfläche geschützt – wir empfehlen sie dringend.</p>') : "") + '<div class="ps-mpop-b">' + (opt ? '<button type="button" class="ps-btn primary" data-mp="scr">' + (mi.soft ? "Kratzfest statt Softtouch" : "Kratzfest wählen") + '</button>' : "") + '<button type="button" class="ps-btn' + (opt ? "" : " primary") + '" data-mp="ok">' + (mi.soft ? "Bei Softtouch bleiben" : "Verstanden, trotzdem weiter") + '</button></div></div>';
    document.body.appendChild(d);
    var close = function () { d.remove(); document.removeEventListener("keydown", esc0); }, esc0 = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc0);
    d.addEventListener("click", function (e) { var b = e.target.closest("[data-mp]"); if (!b) return; var a = b.getAttribute("data-mp"); close();
      if (a === "ok") { S.mattOk = key; next(); } else if (a === "scr" && opt) { setProp(scr.slug, opt.slug); var tw = 0, sw = setInterval(function () { var w = root.querySelector(".ps-wish") || document.querySelector(".ps-wish"); if (w) { clearInterval(sw); w.scrollIntoView({ behavior: "smooth", block: "center" }); } else if (++tw > 20) clearInterval(sw); }, 400); } });   // nicht lieferbar mit diesem Papier → Shop zeigt passende Alternativen (z. B. stärkeres Papier)
    var f = d.querySelector(".ps-btn.primary"); if (f) f.focus();
    return true;
  }
  function vOptions() {
    var p = S.prod, v = selValues(), k = kind();
    var props = presetHtml(p) + sectionsHtml(p), cust = "";
    var amount = k === "textile" ? '<section class="ps-sec"><h3>Druck &amp; Größen</h3>' + textileHtml(p) + "</section>" : amountHtml(p);
    var area = k === "flat" && p.dimsArea && sizeOf() ? '<p class="ps-help ps-info">' + (prodSize(p) ? "Produktgröße " + esc(prodSize(p)) + " · " : "") + "Druckfläche max. " + fmtSize(sizeOf().w, sizeOf().h) + " · deine Datei wird automatisch eingepasst.</p>" : k === "promo" ? (function () { var a = logoPositions()[0].area; var ps = prodSize(p); return '<p class="ps-help ps-info">' + (ps ? "Produktgröße " + esc(ps) + " · " : "") + "Druckfläche max. " + a[0] + " × " + a[1] + " mm · dein Logo wird mittig platziert · jede Datei wird automatisch geprüft.</p>"; })() : "";
    var ur = k === "textile" && p.urgency.length > 1 ? '<div class="ps-cfg ps-cfg-ur">' + urTile(p) + "</div>" : "";
    var who = '<fieldset class="ps-opt"><legend>Preise anzeigen für</legend><div class="ps-who"><div class="ps-seg" role="group" aria-label="Kundentyp"><button type="button" data-ctype="private" aria-pressed="' + (S.ctype === "private") + '">Privat</button><button type="button" data-ctype="company" aria-pressed="' + (S.ctype === "company") + '">Firma</button></div>' +
      '<select class="ps-sel" data-country aria-label="Lieferland">' + S.cat.countries.map(function (c) { return '<option value="' + c.code + '"' + ((S.customer.country || "AT") === c.code ? " selected" : "") + ">Lieferung nach " + esc(c.name) + "</option>"; }).join("") + "</select></div></fieldset>";
    var crumbs = p.cat ? '<p class="ps-crumb">' + esc(p.cat.mainName || "") + (p.cat.subName ? " › " + esc(p.cat.subName) : "") + "</p>" : "";
    var np = noPhColor(p), im = galImgs(p), more = im.slice(1), thumb = im.length ? '<div class="ps-cfg-ims' + (p.own ? " own" : "") + '"><button type="button" class="ps-cfg-im" data-galzoom="1" aria-label="Produktbilder ansehen" style="position:relative"><img src="' + esc(String(im[0]).replace(/w=\d+/, "w=400")) + '" alt="' + esc(p.title) + '">' + (np ? '<span style="position:absolute;top:4px;right:4px;pointer-events:none">' + noPhDot(np, 26) + "</span>" : "") + "</button>" +
      (more.length ? '<div class="ps-cfg-th">' + more.slice(0, 4).map(function (u, i) { var rest = i === 3 && more.length > 4 ? more.length - 3 : 0;   // max. 4 kleine Bilder, auf dem vierten „+N“ (Wunsch Simon 04.11.2026)
        return '<button type="button" data-galpop="' + (i + 1) + '" aria-label="' + (rest ? "Alle " + im.length + " Bilder ansehen" : "Bild " + (i + 2) + " ansehen") + '"><img src="' + esc(String(u).replace(/w=\d+/, "w=160")) + '" alt="" loading="lazy">' + (rest ? "<span>+" + rest + "</span>" : "") + "</button>"; }).join("") + "</div>" : "") + "</div>" : "";   // 3D-Knopf hier entfernt (Simon 11.12.2026: nur mit Kundenlogo interessant → bleibt im Schritt Gestalten)
    var fct = facts(p), sz = sizeOf(), b0 = (S.price && S.price.bleed != null) ? S.price.bleed : p.bleed;
    /* Unbedruckte Produkte (Simon 23.11.2026: Roll-Up Banner Systeme = nur Kassette, kein Banner): deutlich „ohne Druck“ statt Gestaltung/Druckvorlage */
    var blank = blankProd(p);
    var blankNote = blank ? '<p class="ps-musttpl" role="note"><b>Ohne Druck:</b> Du bekommst ' + esc(p.title) + (/unbedruckt/i.test(p.title) ? "" : " unbedruckt") + " – es wird nichts bedruckt, Druckdaten brauchst du keine." + (/roll-?up/i.test(p.key + " " + p.title) ? ' Das Banner ist nicht dabei – Roll-up mit bedrucktem Banner gibt es unter <a class="ps-link" href="/print/rollups">Roll-ups</a>.' : "") + "</p>" : "";
    /* Simon 23.11.2026: bei Foldern auf den Plan (vielfach gefaltet, z. B. Orts-/Wanderpläne) verweisen */
    if (p.key === "folder" && prodByKey("maps")) blankNote += '<p class="ps-help ps-info" role="note">Mehr Falzungen nötig – z. B. für einen Orts-, Wander- oder Pistenplan? Dafür gibt es den <a class="ps-link" href="/print/plan" data-prod="maps">Plan</a> (vielfach gefaltet).</p>';
    var foot = blank ? "" : k === "flat" && sz && !p.dimsArea ? '<p class="ps-cfg-foot">' + (U(p) === "m" ? "Motivfläche (wiederholt sich auf dem ganzen Band) " : "Endformat ") + fmtSize(sz.w, sz.h) + (b0 ? " · Eigene Datei: bitte rundherum " + String(b0).replace(".", ",") + " mm mehr Hintergrund anlegen, der beim Schneiden wegfällt (" + mmF(sz.w + 2 * b0) + " × " + mmF(sz.h + 2 * b0) + " mm)" + (p.designer ? " – im Online-Designer automatisch" : "") : "") + (tplBtn("") ? ' · <a class="ps-link" href="' + esc(tplUrl()) + '">Druckvorlage herunterladen</a>' : "") + "</p>" : "";
    return '<div class="ps-layout ps-cfgv"><div class="ps-cfgm">' + crumbs + '<div class="ps-cfg-h">' + thumb + '<div><h1>' + esc(p.title) + '</h1><p class="sub">' + esc(badDesc(p) ? "Alles ist schon sinnvoll eingestellt – ändere nur, was du brauchst." : lead(p.desc) || "Alles ist schon sinnvoll eingestellt – ändere nur, was du brauchst.") + "</p>" + (fct.length ? '<ul class="ps-facts">' + fct.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" : "") + blankNote + noPhNote(np) + (p.proof ? '<p class="ps-help ps-info" role="note"><b>Korrekturabzug:</b> Vor dem Druck wird ein Korrekturabzug deines Logos erstellt und geprüft – gedruckt wird erst nach der Freigabe.</p>' : "") + cfgBarHtml() + "</div></div>" +
      (function () { var ab = aboutHtml(p), lt = String(lead(p.desc) || "").trim(); return lt && ab.replace(/<[^>]+>/g, "").trim() === lt ? "" : ab; })() + presetHtml(p) + (p.mustTpl ? '<p class="ps-musttpl" role="note"><b>⚠️ Vorlage verwenden:</b> ' + esc(p.mustTpl) + "</p>" : "") + cust + '<div class="ps-cfg">' + sectionsHtml(p) + (k === "textile" ? "" : amountHtml(p)) + "</div>" + (k === "textile" ? '<section class="ps-sec"><h3>Druck &amp; Größen</h3>' + textileHtml(p) + "</section>" + ur : "") + area + mattNote(p) + foot + specsHtml(p) + (isLogo() ? "" : selInfoHtml(p)) + accHtml(p) +
      '<div class="ps-nav"><button type="button" class="ps-btn" data-go="1">Zurück</button><button type="button" class="ps-btn primary" id="psNext2" data-act="next2">' + (isLogo() ? "Weiter zum Logo" : blank ? "Weiter" : "Weiter zur Gestaltung") + "</button></div></div>" +
      '<aside class="ps-price" id="psPrice" aria-live="polite"></aside></div>';
  }
  // Druckvorlage (PDF) für genau diese Ausführung: Endformat, Beschnitt, Sicherheitsabstand, Falzlinien
  function tplUrl() {
    var c = { sel: S.sel, copies: S.copies }; if (isCustom()) c.custom = S.custom;
    return "/print/api/template?dl=1&product=" + encodeURIComponent(S.prod.key) + "&c=" + encodeURIComponent(JSON.stringify(c));
  }
  // Offizielle Druckvorlagen des Produktionspartners (ZIP-Inhalt je Ausführung, /print/api/workfiles) – sonst unsere Hilfslinien-Vorlage
  var WFC = {}, ACC = {};
  function wfKey() { return S.prod.key + JSON.stringify([S.sel, isCustom() ? S.custom : null]); }
  function wfHtml(cls) {
    var p = S.prod; if (!p || p.kind === "textile") return tplBtn(cls); var k = wfKey(), w = WFC[k];
    if (w === undefined) { WFC[k] = null; var c = { sel: S.sel, copies: S.copies }; if (isCustom()) c.custom = S.custom;
      api("/print/api/workfiles?product=" + encodeURIComponent(p.key) + "&c=" + encodeURIComponent(JSON.stringify(c)), null, "GET").then(function (j) { WFC[k] = (j && j.files) || []; if (S.prod && wfKey() === k && WFC[k].length) render(); }).catch(function () { WFC[k] = []; }); }
    if (!w || !w.length) return tplBtn(cls);
    var mb = function (b) { return b >= 1048576 ? String(Math.round(b / 104857.6) / 10).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB"; };
    return '<div class="ps-wf' + (cls ? " " + cls : "") + '"><p class="ps-wf-h"><span aria-hidden="true">📐</span> <b>Offizielle Druckvorlage' + (w.length > 1 ? "n" : "") + '</b> <small>vom Hersteller, passend zu deiner Auswahl</small></p>' +
      w.map(function (f) { return '<a class="ps-wf-f" href="' + esc(f.url) + '" download><span class="t">' + esc(f.type) + "</span><span>" + esc(f.name) + "</span><small>" + mb(f.size) + '</small><span class="dl" aria-hidden="true">↓</span></a>'; }).join("") + "</div>" + pcTpl(p, cls);
  }
  // Passendes Zubehör laut Hersteller (z. B. Pappaufsteller → Kartonstütze, Fußplatten) – nur Produkte aus unserem Sortiment, mit Link zur fertigen Auswahl
  function accHtml(p) {
    if (!p || p.kind === "textile") return ""; var a = ACC[p.key];
    if (a === undefined) { ACC[p.key] = null; api("/print/api/accessories?product=" + encodeURIComponent(p.key), null, "GET").then(function (j) { ACC[p.key] = (j && j.items) || []; if (S.prod && S.prod.key === p.key && ACC[p.key].length) render(); }).catch(function () { ACC[p.key] = []; }); }
    if (!a || !a.length) return "";
    // gleiches Zubehör (z. B. „Briefumschläge farbig“ in 200 Format-/Farbvarianten) als EINE Kachel – Variante wählt man auf der Produktseite (Simon 10.11.2026)
    var grp = {}, order = []; a.forEach(function (x) { var k = x.key || x.title; if (!grp[k]) { grp[k] = []; order.push(k); } grp[k].push(x); });
    a = order.map(function (k) { var l = grp[k], x = l[0]; return l.length === 1 ? x : Object.assign({}, x, { variant: l.length + " Varianten – Format und Farbe auf der Produktseite wählen", many: l.length }); });
    return '<section class="ps-acc"><h3>Passendes Zubehör</h3><div class="ps-acc-l">' + a.map(function (x) { var href = x.many ? (x.slug ? "/print/" + x.slug : "/print?produkt=" + encodeURIComponent(x.key)) : (x.slug ? "/print/" + x.slug + "?c=" : "/print?produkt=" + encodeURIComponent(x.key) + "&c=") + b64e(JSON.stringify({ s: x.sel, q: 1 }));
      return '<a class="ps-acc-i" href="' + esc(href) + '">' + (imgOk(x.img) ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : '<span class="ph" aria-hidden="true">🧩</span>') + "<span><b>" + esc(x.title) + "</b>" + (x.variant ? "<small>" + esc(x.variant) + "</small>" : "") + '</span><span class="go" aria-hidden="true">→</span></a>'; }).join("") + '</div><p class="ps-help">Zubehör bestellst du als eigene Position – einfach öffnen, prüfen und in den Warenkorb legen.</p></section>';
  }
  function tplBtn(cls) {
    var p = S.prod; if (!p || p.kind === "textile" || p.kind === "promo" || (!sizeOf() && !(S.sel.fold && FOLD_RX.test(S.sel.fold)))) return "";
    var f = S.price && S.price.folds, b0 = (S.price && S.price.bleed != null) ? +S.price.bleed : +p.bleed || 0;
    return '<a class="ps-tpl' + (cls ? " " + cls : "") + '" href="' + esc(tplUrl()) + '" download><span class="ic" aria-hidden="true">📐</span><span><b>Druckvorlage herunterladen (PDF)</b><small>Für InDesign, Illustrator, Affinity, Canva &amp; Co. – ' + (p.imprint ? "mit der Druckfläche in Originalgröße" : (b0 ? "mit Beschnitt, Sicherheitsabstand" : "mit Endformat und Sicherheitsabstand") + (f ? " und Falzlinien" : "")) + ", passend zu deiner Auswahl.</small></span><span class=\"dl\" aria-hidden=\"true\">↓</span></a>" +
      pcTpl(p, cls);
  }
  function pcTpl(p, cls) { return (PC_TPL[p.key] || []).map(function (x) { return '<a class="ps-tpl' + (cls ? " " + cls : "") + '" href="' + esc(x.u) + '" target="_blank" rel="noopener" download><span class="ic" aria-hidden="true">' + x.ic + "</span><span><b>" + esc(x.t) + "</b><small>" + esc(x.s) + '</small></span><span class="dl" aria-hidden="true">↓</span></a>'; }).join(""); }
  // fertige Vorlagen von Print.com je Produkt (Simon 16.11.2026: Abreißkalender 2027)
  var PC_TPL = { "tear-off-calendars": [{ ic: "📅", pages: "736", short: "Kalendervorlage 2027 herunterladen", t: "Kalendervorlage 2027 herunterladen (ZIP)", s: "Fertige Tagesblätter 1. Jänner – 31. Dezember 2027 mit Jahresübersicht, als PDF und InDesign-Datei (IDML) zum Bearbeiten – Logo oder Motiv einfach ergänzen. Monatsnamen auf Englisch, in InDesign änderbar.", u: "https://assets.ctfassets.net/ez9mp376cw6o/5JpsCQnDcvkiDfxyXce6yi/6086ec0b0b6bef5192a4c329a413e252/Tear-off-calendar-days-2027.zip" }] };
  // Druckdaten-Anforderungen für genau diese Ausführung: Skizze (Beschnitt, Endformat, Sicherheitsabstand, Falz) + Checkliste + Profi-Details
  function mmF(v) { return (Math.round(v * 10) / 10).toLocaleString(NLOC, { maximumFractionDigits: 1, useGrouping: false }); }   /* Maße im Landesformat: „149,9“ (DE), „149.9“ (EN) – Komplett-Check 18.12.2026 */
  // Technische Sonderfarben (Palette /print/sonderfarben.ase): Name → [Anzeigefarbe nur zur Unterscheidung, Bedeutung]
  var SPOTS = {"White":["#8fd3ff","Weißdruck"],"Kisscut":["#ff0000","Anschnitt (Kiss-Cut)"],"Thrucut":["#ff00ff","Konturschnitt (durch)"],"Insidecut":["#800080","Innenschnitt"],"Vcut":["#00ff00","V-Schnitt"],"Perforation":["#ffff00","Perforation"],"Creasing":["#ff8000","Rillung"],"Score":["#80ff00","Ritzlinie"],"Drilling":["#0000ff","Bohrlöcher"],"Numbering":["#000000","Nummerierung"],"Scodix Spot":["#00ffff","Partieller Glanzlack"],"Scodix Sense 40":["#0080ff","3D-Lack 40 µm"],"Scodix Sense 80":["#008080","3D-Lack 80 µm"],"Scodix Foil Gold":["#ffff00","Folie Gold"],"Scodix Foil Silver":["#cccccc","Folie Silber"],"Scodix Foil Copper":["#e36678","Folie Kupfer"],"Scodix Foil Rose":["#ffb200","Folie Roségold"],"Scodix Foil Glitter":["#ff0000","Folie Glitzer"],"Scodix Foil Rainbow":["#00ff00","Folie Regenbogen"],"Cold Foil":["#00ff80","Kaltfolie"]};
  function spotChip(n) { var x = SPOTS[n]; return '<span class="ps-spot"><i style="background:' + (x ? x[0] : "#888") + '"></i>' + esc(n) + "</span>"; }
  // Welche Sonderfarben braucht die Druckdatei für genau diese Ausführung? → [[Name, Erklärung], …]
  // Weißdruck an Slug ODER Namen erkennen – Print.com nennt 5/0 mit Weiß z. B. nur „50_200“ (Name „Einseitig farbig + Weiß (5/0)“)
  function isWhite(slug) { var v = String((S.sel || {})[slug] || "").toLowerCase(); if (/white/.test(v)) return true; var pr = (S.prod.props || []).filter(function (x) { return x.slug === slug; })[0], o = pr && pr.options.filter(function (x) { return String(x.slug) === String(S.sel[slug]); })[0]; return !!o && /wei(ß|ss)|white/i.test(o.name || ""); }
  function spotNeeds() {
    var p = S.prod, v = Object.assign({}, p.fixed || {}, S.sel), out = [], none = /^(none|no|nee|geen|ohne|without|clean_cut|no_.*)$/;
    var add = function (n, t) { if (!out.some(function (x) { return x[0] === n; })) out.push([n, t]); };
    Object.keys(v).forEach(function (k) { var x = String(v[k] == null ? "" : v[k]).toLowerCase(); if (!x || none.test(x)) return;
      if (/^printtype/.test(k) && (/white/.test(x) || isWhite(k))) add("White", "deckende weiße Schicht hinter den Farben – Druckfarben sind lasierend (durchscheinend), auf transparentem oder farbigem Material wirken sie erst mit Weiß darunter kräftig und blickdicht wie auf Papier. Weiß wird nur dort gedruckt, wo du Flächen in „White“ anlegst (meist genau unter dem Motiv); wo kein White liegt, bleibt das Material durchsichtig bzw. in seiner Farbe");
      if (/kiss_?cut/.test(x)) add("Kisscut", "Schnittkontur als geschlossene Linie um jedes Motiv – nur die Folie wird geschnitten");
      else if (/die_?cut|thru_?cut/.test(x)) add("Thrucut", "Schnittkontur als geschlossene Linie – hier wird komplett durchgeschnitten");
      else if (/^custom_shape/.test(k) && /shape|complex|simple|contour/.test(x)) add("Thrucut", "Umriss als eine durchgehende, geschlossene Vektorlinie zeichnen, Sonderfarbe „Thrucut“, auf Überdrucken gestellt – entlang dieser Linie wird ausgeschnitten (ohne enge Ecken und schmale Stege). Das Design rundum 10 mm über die Linie hinaus anlegen (Beschnitt)");
      if (k === "die_cut" && !/kiss/.test(x)) add("Thrucut", "Stanzkontur deiner Form als geschlossene Linie – hier wird ausgestanzt. genau eine Form; Schlitze/Löcher als schmale geschlossene Aussparungen im selben Thrucut-Pfad. Rill-/Perforationslinien und Bohrungen dürfen mit dabei sein (Sonderfarben „Creasing“, „Perforation“, „Drilling“)");
      if (/^(variable_creasing_line|creasing_lines?)$/.test(k)) add("Creasing", "Lage der Rilllinie(n) als gerade Linie einzeichnen");
      if (/^spot_finish/.test(k) && !/foil|sense|3d/.test(x)) add("Scodix Spot", "Flächen, die veredelt (glänzend lackiert) werden");
      if (/^perforation/.test(k)) add("Perforation", "Lage der Perforationslinie(n) als gerade Linie einzeichnen");
      if (/drill/.test(k) && !/corner/.test(x)) add("Drilling", "Bohrlöcher als Kreis in Originalgröße an die gewünschte Stelle setzen");
      if (/numbering/.test(k)) add("Numbering", "Feld für die fortlaufende Nummer als Rechteck markieren");
      if (/cold_?foil/.test(x)) add("Cold Foil", "Flächen für die Kaltfolie anlegen");
      else if (/foil/.test(x) && /spot|scodix|gold|silver|copper|rose|rainbow|glitter/.test(x)) { var fo = /silver/.test(x) ? "Silver" : /copper/.test(x) ? "Copper" : /rose/.test(x) ? "Rose" : /rainbow/.test(x) ? "Rainbow" : /glitter/.test(x) ? "Glitter" : "Gold"; add("Scodix Foil " + fo, "Flächen für die Folienveredelung anlegen"); }
      if (/spot_?uv|spot_?varnish|scodix_?spot/.test(x)) add("Scodix Spot", "Flächen, die glänzend lackiert werden");
      if (/sense|3d_?(varnish|lak|lack)|raised/.test(x)) add(/80/.test(x) ? "Scodix Sense 80" : "Scodix Sense 40", "Flächen für den erhabenen 3D-Lack");
    });
    return out;
  }
  function spotItem() {
    var need = spotNeeds(), pms = /pantone/i.test(labelOf("printtype") || "") || /pms/.test(String(S.sel.printtype || ""));
    if (!need.length && !pms) return null;
    return ["🎯", "Sonderfarben", (need.length ? "Deine Ausführung braucht in der Datei: " + need.map(function (x) { return '<span class="ps-spotr">' + spotChip(x[0]) + " " + esc(x[1]) + "</span>"; }).join("") +
      " Als <b>Volltonfarbe mit genau diesem Namen</b> anlegen, 100 %, auf Überdrucken, am besten auf eigener Ebene. " : "") +
      (pms ? "Pantone-Farben als <b>Volltonfarbe mit exaktem Namen</b> anlegen (z. B. PANTONE 286 C) – nicht in CMYK umwandeln. " : "") +
      '<a href="/print/sonderfarben.ase" download>Farbpalette laden (.ase)</a> · <a href="/print/hilfe#sonderfarben" target="_blank" rel="noopener">alle Sonderfarben erklärt</a>'];
  }
  function reqSketch(sz, b, safe, f) {
    var W = 200, H = Math.round(W * sz.h / sz.w); if (H > 250) { H = 250; W = Math.round(H * sz.w / sz.h); } if (H < 70) H = 70;
    if (W < 70) W = 70;   /* sehr schmale, hohe Formate (z. B. 15 × 500 mm): Mindestbreite – sonst negative Breiten in der Skizze (Konsolenfehler, Komplett-Check 23.11.2026) */
    var pb = 9, ps = 13, VW = W + 2 * pb, VH = H + 2 * pb, lines = "";
    if (f) { (f.x || []).forEach(function (x) { var xx = pb + x / sz.w * W; lines += '<line x1="' + xx + '" y1="' + (pb - 4) + '" x2="' + xx + '" y2="' + (pb + H + 4) + '" class="fo"/>'; });
      (f.y || []).forEach(function (y) { var yy = pb + y / sz.h * H; lines += '<line x1="' + (pb - 4) + '" y1="' + yy + '" x2="' + (pb + W + 4) + '" y2="' + yy + '" class="fo"/>'; }); }
    return '<svg class="ps-req-svg" viewBox="0 0 ' + VW + " " + VH + '" role="img" aria-label="Skizze: Beschnitt, Endformat und Sicherheitsabstand">' +
      (b ? '<rect x="0.75" y="0.75" width="' + (VW - 1.5) + '" height="' + (VH - 1.5) + '" rx="3" class="bl"/>' : "") +
      '<rect x="' + pb + '" y="' + pb + '" width="' + W + '" height="' + H + '" class="tr"/>' +
      (safe ? '<rect x="' + (pb + ps) + '" y="' + (pb + ps) + '" width="' + Math.max(10, W - 2 * ps) + '" height="' + Math.max(10, H - 2 * ps) + '" rx="2" class="sa"/>' : "") + lines +   /* ohne Sicherheitsabstand (Aufdruck/Druckfläche) keine grüne Linie */
      '<g class="tx"><rect x="' + (pb + ps + 8) + '" y="' + (pb + ps + 10) + '" width="' + Math.min(70, W - 2 * ps - 16) + '" height="6" rx="3"/><rect x="' + (pb + ps + 8) + '" y="' + (pb + ps + 22) + '" width="' + Math.min(110, W - 2 * ps - 16) + '" height="4" rx="2"/><rect x="' + (pb + ps + 8) + '" y="' + (pb + ps + 31) + '" width="' + Math.min(90, W - 2 * ps - 16) + '" height="4" rx="2"/></g></svg>';
  }
  // Sicherheitsabstand: Produktwert, bei Tunnelsaum Tunnelbreite + 1 cm (wie Server safeFor)
  function sleeveCm() { var m = 0; Object.keys(S.sel || {}).forEach(function (k) { var x = /^sleeve_(\d+)_?cm$/.exec(String(S.sel[k])); if (x) m = Math.max(m, +x[1]); }); return m; }
  function safeOf() { if (S.prod.imprint) return 0; var sl = sleeveCm(); return Math.max(+S.prod.safe || 3, sl ? sl * 10 + 10 : 0); }
  function reqList(l, cls) { return l.length ? '<ul class="ps-req-l' + cls + '">' + l.map(function (x) { return '<li' + (x[3] ? ' class="' + x[3] + '"' : "") + '><span class="ri" aria-hidden="true">' + x[0] + "</span>" + (x[4] ? '<details class="ps-req-fold"><summary><b>' + x[1] + '</b><em>Mehr anzeigen</em></summary><span>' + x[2] + "</span></details>" : "<div><b>" + x[1] + "</b><span>" + x[2] + "</span></div>") + "</li>"; }).join("") + "</ul>" : ""; }
  function reqHtml(open) {
    var p = S.prod, sz = sizeOf(), sd = sides(), b = (S.price && S.price.bleed != null) ? +S.price.bleed : +p.bleed || 0, safe = safeOf(), dpi = p.dpi || 300, f = S.price && S.price.folds, cl = f && S.price.closed, big = p.kind === "banner" || dpi < 200;
    if (!sz) return "";
    var fileW = sz.w + 2 * b, fileH = sz.h + 2 * b, unit = function (v) { return big && v >= 1000 ? mmF(v / 10) + " cm" : mmF(v) + " mm"; };
    var pgN = pagesNeeded(), pagesTxt = pgN ? "<b>" + pgN + " Seiten in einer PDF</b> (inkl. Umschlag) – am besten Einzelseiten in Leserichtung (Doppelseiten oder Umschlag als Bogen zerlegen wir automatisch): Seite 1 = Titel, Seite " + pgN + " = Rückseite; leere Seiten bitte mitzählen"
      : sd === 2 ? (f ? "Seite 1 = Außenseite, Seite 2 = Innenseite" : "Seite 1 = Vorderseite, Seite 2 = Rückseite") + " – beide in einer PDF" : "1 Seite";
    var items = [
      ["📏", "Anzulieferndes Format", "Datei anlegen in <b>" + fmtSize(fileW, fileH) + "</b> – Endformat " + fmtSize(sz.w, sz.h) + (b ? " plus " + mmF(b) + " mm Beschnitt je Seite" : " (ohne Beschnitt)") + (cl ? "; gefalzt " + mmF(cl.w) + " × " + mmF(cl.h) + " mm" : "")],
      ["🛡️", "Sicherheitsabstand", "Texte, Logos und wichtige Inhalte mindestens <b>" + mmF(safe) + " mm</b> vom Rand des Endformats entfernt" + (sleeveCm() ? " – im Tunnelsaum (" + sleeveCm() + " cm) steckt die Stange, dort nichts Wichtiges platzieren" : p.kind === "banner" ? " – im Randbereich sitzen Saum und Ösen" : "")],
      ["🖼️", "Auflösung", "Bilder mit mindestens <b>" + dpi + " dpi</b> in Endgröße" + (big ? " (für Großformat genügt das, aus der Entfernung gesehen)" : "") + "; Logos und Texte am besten als Vektor"],
      ["📄", "Seiten", pagesTxt],
      ["🎨", "Farben", "<b>CMYK</b> (Druckfarben) anlegen – RGB-Dateien werden beim Druck umgerechnet, leuchtende Bildschirmfarben wirken dann etwas ruhiger"],
      ["🔤", "Schriften", "In der PDF <b>einbetten</b> oder in Pfade umwandeln; Schriftgröße ab " + (big ? "20 pt" : "6 pt") + ", feine Linien ab 0,25 pt"],
      ["📦", "Datei", "<b>PDF</b> (Profis: PDF/X-4), alternativ JPG/PNG · max. 500 MB · keine Schnittmarken"]
    ];
    // Aufdruck (Werbeartikel, Taschen, Textil, Tampon-/Siebdruck): Druckfläche statt Endformat, kein Beschnitt, kein Sicherheitsabstand
    if (p.imprint) { var pms = /pantone|sonderfarbe/i.test(labelOf("printtype") || "");
      items = [["📏", "Druckfläche", "<b>max. " + fmtSize(sz.w, sz.h) + "</b> – dein Motiv in dieser Größe oder kleiner anlegen, <b>ohne Beschnitt</b>; wir platzieren es mittig in der Druckfläche"],
        ["✒️", "Logo", "Am besten als <b>Vektor</b> (PDF, AI, EPS oder SVG); Schriften in Pfade umwandeln, feine Linien ab 0,3 pt" + (pms ? ". Fotos und Farbverläufe sind im " + esc(labelOf("printtype")) + " nicht möglich" : "")],
        ["🎨", "Farben", pms ? "<b>Pantone-Farben</b> laut gewählter Farbanzahl – bitte die Pantone-Nummern in der Datei angeben" : "<b>CMYK</b> (Druckfarben) anlegen – RGB wird beim Druck umgerechnet"],
        ["📦", "Datei", "<b>PDF</b> mit nur dem Motiv – ohne Hintergrundfläche, ohne Rahmen und Schnittmarken · max. 500 MB"]]; }
    var casR = cassetteMm(sz); if (casR) items.splice(2, 0, ["🧾", "Kassette unten", "Die unteren <b>ca. " + casR + " mm</b> verschwinden im Standfuß (Kassette) – dort nur Hintergrund, keine Texte oder Logos. Die Vorschau zeigt den Bereich grau."]);
    if (p.mustTpl) items.unshift(["⚠️", "Vorlage verwenden – Pflicht", esc(p.mustTpl) + " " + wfHtml("soft"), "wide"]);
    var spi = spotItem(); if (spi && !p.imprint) items.splice(5, 0, spi);
    // Transparentes Material (Plexiglas, Fensterfolie, transparente Aufkleber …): was bleibt durchsichtig, wozu Weiß? (Wunsch Simon 05.11.2026 nach Kundenfrage)
    var selV = Object.keys(S.sel || {}).map(function (k) { return String(S.sel[k] || "").toLowerCase(); }).join(" ");
    if (!p.imprint && /transparent|clear|klar/.test(selV) && !/opal/.test(selV)) {
      var wh = isWhite("printtype");
      var blk0 = /^(yes|ja|true)$/i.test(String((S.sel || {})["block-out-foil"] || ""));   // Blockout-Folie: leere Stellen wirken weiß statt durchsichtig
      items.splice(5, 0, ["🔍", "Transparentes Material", (blk0 ? "Mit der gewählten <b>Blockout-Folie</b> ist nichts durchsichtig: Wo deine Datei keinen Inhalt hat, sieht man den <b>weißen Kleber</b> der Folie. "
          : "Wo deine Datei <b>keinen Inhalt</b> hat, bleibt das Material <b>klar durchsichtig</b> – also PNG mit transparentem Hintergrund oder PDF ohne weiße Hintergrundfläche anlegen. ") +
        (wh ? "Für deckende, kräftige Farben legst du in der Sonderfarbe <b>„White“</b> eine Fläche genau unter dein Motiv – nur dort wird Weiß gedruckt." + (blk0 ? "" : " Auch weiße Stellen im Motiv brauchen „White“, sonst bleiben sie durchsichtig.")
          : blk0 ? "<b>Ohne Weißdruck</b> sind die Farben lasierend – der weiße Kleber dahinter lässt sie trotzdem hell wirken, weiße Stellen im Motiv erscheinen über den Kleber weiß. Für satte, deckende Farben „+ Weiß“ wählen."
          : "<b>Ohne Weißdruck</b> sind die Farben lasierend: Licht scheint durch, das Motiv wirkt wie Glasmalerei und auf dunklem Untergrund dunkler. <b>Weiß wird nicht gedruckt</b> – weiße Stellen im Motiv bleiben durchsichtig. Für deckende, kräftige Farben die Ausführung mit „+ Weiß“ wählen."), "wide"]); }
    // Druck hinter Plexiglas (Rückseitendruck) und Fotos hinter Acrylglas: nicht spiegeln, Blockout-Folie, Bohrungen (Wunsch Simon 05.11.2026)
    var spec = function (k) { var x = (p.specs || []).filter(function (y) { return y[2] === k; })[0]; return x ? String(x[1]) : ""; }, sv = S.sel || {};
    var photoAc = /lambda|c-typ/i.test(spec("printingmethod") + " " + (p.summary || "") + " " + (p.about || "")) && /acryl|plexi/i.test(p.title + " " + spec("material"));
    if (!p.imprint && (/rückseite/i.test(spec("printing_side")) || photoAc)) {
      var blk = /^(yes|ja|true)$/i.test(String(sv["block-out-foil"] || ""));
      items.splice(5, 0, ["🪞", "Druck hinter Plexiglas", photoAc
        ? "Dein Foto wird als <b>echter Fotoabzug</b> (C-Print) hinter 3 mm Plexiglas auf eine Dibond-Platte kaschiert – nichts ist durchsichtig, Weiß im Motiv bleibt weiß. Datei <b>ganz normal, seitenrichtig</b> anlegen – <b>nicht spiegeln</b>. Fotos dürfen hier in <b>RGB</b> (sRGB / Adobe RGB) bleiben, die Fotobelichtung gibt sie besonders brillant wieder."
        : "Gedruckt wird auf die <b>Rückseite</b> der Platte, du siehst dein Motiv durch das Plexiglas – mit Tiefe und Glanz. Datei <b>ganz normal, seitenrichtig</b> anlegen – <b>nicht spiegeln</b>, das übernimmt die Druckerei. " +
          (/transparent|clear|klar/.test(selV) && !/opal/.test(selV) ? "" : isWhite("printtype") ? "Mit <b>Weißdruck</b> (5/0) liegt hinter den Farben eine deckende weiße Schicht – nur dort, wo du die Sonderfarbe „White“ anlegst. " : "Ohne Weißdruck (4/0) sind die Farben lasierend und Licht scheint durch – für kräftige, deckende Farben „+ Weiß (5/0)“ wählen. ") +
          (blk ? "Die <b>Blockout-Folie</b> macht die Platte komplett lichtdicht: Ihr Kleber ist weiß, die Rückseite schwarz – <b>unbedruckte Stellen wirken dann weiß</b>, nicht durchsichtig." : ""), "wide"]);
    }
    var dh = String(sv.drillholes || ""); if (!p.imprint && /corner/.test(dh)) items.splice(5, 0, ["🔩", "Bohrungen in den Ecken", "In jede Ecke kommt ein Loch (" + esc(labelOf("drillholes").replace(/^An jeder Ecke\s*/i, "").replace(/[()]/g, "")) + ") – die Bohrungen setzt die Druckerei, du musst nichts einzeichnen. Lass in den Ecken rund <b>3 cm</b> frei von Text und wichtigen Motivteilen."]);
    // Hinweise zur Druckdatei aus den Infos jeder gewählten bzw. fest vorgegebenen Option – automatisch für alle Produkte (print-shop.js fileHints)
    var fh = []; (p.props || []).forEach(function (pr) { var o = pr.options.filter(function (x) { return String(x.slug) === String((S.sel || {})[pr.slug]); })[0]; if (o && o.file && !(/drill/.test(pr.slug) && /corner/.test(o.slug))) fh.push([pr.title || pr.slug, o.name, o.file]); });   // Eckbohrungen: Print.com-Text widersprüchlich – eigener Hinweis „nichts einzeichnen“
    (p.specs || []).forEach(function (x) { if (x[3]) fh.push([x[0], x[1], x[3]]); });
    if (fh.length) items.push(["📋", "Zu deiner Ausführung", fh.map(function (x) { return "<b>" + esc(x[0]) + ": " + esc(x[1]) + "</b> – " + esc(x[2]); }).join("<br>"), "wide"]);
    // Druckspezifikationen des Herstellers zu diesem Produkt (z. B. Abreißkalender: Umschlag als Doppelseite, Rücken unbedruckt) – automatisch für alle Produkte (Simon 16.11.2026)
    /* nur Hinweise zu gewählten Optionen zeigen (Simon 19.11.2026: Folie/UV-Lack, Stanzen, Nummerieren … auch wenn gar nicht gewählt) – Rest gesammelt unter „Weitere Herstellerhinweise“ */
    var selNames = (p.props || []).map(function (pr) { var o = pr.options.filter(function (x) { return String(x.slug) === String((S.sel || {})[pr.slug]); })[0]; return o ? String(o.name || "") : ""; })
      .filter(function (t) { return t && !/^(ohne|nein|keine?|none|no)\b/i.test(t.trim()); }).join(" ").toLowerCase() + " " + String(p.title || "").toLowerCase();
    var qaTopics = [[/folie|foil|uv|lack|veredel|scodix|spot/i, /folie|foil|lack|uv|veredel|spot|scodix|glanz/], [/eigene form|stanz|kontur|rill|loch|perfor|bohr/i, /stanz|form|kontur|rill|loch|perfor|bohr|cut/], [/nummer|personali/i, /nummer|personali/], [/wei(ß|ss)druck|white/i, /wei(ß|ss)|white|5\/|transparent|klar/], [/überdruck|overprint/i, /^\b$/]];
    var qaRel = function (x) { var q = String(x.q || ""); for (var t = 0; t < qaTopics.length; t++) if (qaTopics[t][0].test(q)) return qaTopics[t][1].test(selNames); return true; };
    var qaAll = (p.qa && p.qa.items) || [], qaMore = qaAll.filter(function (x) { return !qaRel(x); });
    var qaFmt = function (a) { return esc(a).replace(/\n{2,}/g, "\n").replace(/\n/g, "<br>").replace(/(^|<br>)\s*[-–]\s+/g, "$1• ").replace(/\s*\(siehe unten\)/gi, ""); };
    qaAll.filter(qaRel).forEach(function (x) { items.push(["📘", esc(x.q), qaFmt(x.a), "wide", true]); });   /* eingeklappt – zu viel Text */
    if (qaMore.length) items.push(["📚", "Weitere Herstellerhinweise (" + qaMore.length + ")", "Nur für Sonderausführungen, die du gerade nicht gewählt hast: " + qaMore.map(function (x) { return esc(x.q); }).join(" · ") + "<br><br>" + qaMore.map(function (x) { return "<b>" + esc(x.q) + "</b><br>" + qaFmt(x.a); }).join("<br><br>"), "wide", true]);
    var pz = String((S.sel || {}).personalize || ""); if (pz && !/^(__none|none|no|nee|geen|without.*|no_.*|0)$/i.test(pz)) items.splice(5, 0, ["📇", "Personalisierung (Excel)", "Lege in der Druckdatei die Felder an, die sich ändern (Name, Nummer, Code …). Die Daten schickst du als <b>Excel- oder CSV-Datei</b> – eine Zeile pro Exemplar, eine Spalte je Feld, Spaltenüberschrift = Feldname. Antworte nach der Bestellung einfach mit der Datei auf die Bestellbestätigung; wir prüfen sie vor dem Druck."]);
    if (Math.max(fileW, fileH) > 5000) items.splice(1, 0, ["🔎", "Maßstab", "So große Formate legst du am besten im <b>Maßstab 1:10</b> an (" + mmF(fileW / 10) + " × " + mmF(fileH / 10) + " mm inkl. Beschnitt) – Bilder dann mit " + dpi * 10 + " dpi"]);
    if (f) items.splice(2, 0, ["📐", "Falz", "Falzlinien laut Vorlage – keine Texte direkt auf die Falz legen, " + esc(f.name || "") + (f.note ? " · " + esc(f.note) : "")]);
    return '<details class="ps-req"' + (open ? " open" : "") + '><summary><span class="ic" aria-hidden="true">✓</span><span><b>Druckdaten-Anforderungen</b><small>' + esc(p.title) + " · " + (p.imprint ? "Druckfläche max. " + fmtSize(sz.w, sz.h) : fmtSize(fileW, fileH) + (b ? " inkl. Beschnitt" : " · ohne Beschnitt")) + "</small></span><i aria-hidden=\"true\">▾</i></summary>" +
      /* Aufdruck-Produkte (Druckfläche): kein Beschnitt, kein Sicherheitsabstand – in Kopfzeile und Legende auch nicht so nennen (Komplett-Check 23.11.2026) */
      '<div class="ps-req-b"><figure class="ps-req-fig">' + reqSketch(sz, b, safe, f) + "<figcaption>" + (p.imprint ? '<span><i class="tr"></i>Druckfläche (max.)</span>' : '<span><i class="bl"></i>Beschnitt ' + (b ? mmF(b) + " mm" : "–") + '</span><span><i class="tr"></i>Endformat</span><span><i class="sa"></i>Sicherheitsabstand ' + mmF(safe) + " mm</span>") + (f ? '<span><i class="fo"></i>Falz</span>' : "") + "</figcaption></figure>" +
      reqList(items.filter(function (x) { return x[3] !== "wide"; }), "") + "</div>" +
      // lange Hinweise (Ausführung, Herstellerangaben) über die volle Breite in zwei Spalten – sonst bleibt links unter der Skizze alles leer (Simon 16.11.2026)
      reqList(items.filter(function (x) { return x[3] === "wide"; }), " ps-req-w") +
      '<details class="ps-req-pro"><summary>Für Profis</summary><ul><li>Farbprofil: ISO Coated v2 / PSO Coated v3 (Bogen), Gesamtfarbauftrag max. 300 %</li><li>Große schwarze Flächen als Tiefschwarz (z. B. 40/30/30/100), Text in reinem Schwarz (0/0/0/100)</li><li>Hintergründe und randabfallende Bilder immer bis in den Beschnitt ziehen</li><li>Transparenzen reduzieren bzw. PDF/X-4 verwenden, Überdrucken nur bewusst einsetzen</li><li>Technische Sonderfarben (Weiß, Konturschnitt, Perforation, Bohrung, Veredelung …): <a href="/print/sonderfarben.ase" download>Farbpalette (.ase)</a> für Illustrator, InDesign &amp; Affinity · <a href="/print/hilfe#sonderfarben" target="_blank" rel="noopener">Übersicht</a></li>' + (sd === 2 ? "<li>Vorder- und Rückseite gleich ausgerichtet (Kopf an Kopf)</li>" : "") + "</ul></details>" +
      wfHtml("soft") + '<p class="ps-req-f">Jede Datei prüfen wir beim Hochladen automatisch – du siehst sofort eine Vorschau mit allen Rändern. Unsicher? Wähle beim Hochladen oder an der Kasse den Profi-Datencheck, dann sieht sich ein Profi deine Daten vor dem Druck persönlich an.</p></details>';
  }
  function logoReqHtml(pos) {
    return '<div class="ps-req ps-req-logo" ><div class="ps-req-b"><ul class="ps-req-l">' +
      '<li><span class="ri" aria-hidden="true">🖼️</span><div><b>Beste Qualität</b><span>Vektor-PDF oder <b>PNG mit transparentem Hintergrund</b>, <span>mindestens 1000 px an der langen Seite</span></span></div></li>' +
      '<li><span class="ri" aria-hidden="true">📏</span><div><b>Druckfläche</b><span>' + pos.map(function (x) { return esc(x.title) + " max. " + mmF(x.area[0]) + " × " + mmF(x.area[1]) + " mm"; }).join(" · ") + (kind() === "textile" ? " – dein Logo wird in Originalgröße oben mittig platziert, zu große Logos werden verkleinert" : " – dein Logo wird in Originalgröße mittig platziert, zu große Logos werden verkleinert") + "</span></div></li>" +
      '<li><span class="ri" aria-hidden="true">🎨</span><div><b>' + (S.prod.cap ? "Stick" : "Farben") + "</b><span>" + (S.prod.cap ? "Bis zu 6 der 15 Garnfarben, keine Farbverläufe oder Schatten; Schrift mindestens 6,35 mm hoch, Linien mindestens 1,3 mm, Zwischenräume nicht zu eng – beim 3D-Stick nur kräftige Formen (Linien 5–12,7 mm)" : "Kräftige, klare Farben; sehr feine Linien und Schrift unter 2 mm Höhe werden auf Textil bzw. kleinen Werbeartikeln unscharf") + '</span></div></li>' +
      '<li><span class="ri" aria-hidden="true">✓</span><div><b>Kein Rahmen, kein Hintergrund</b><span>Nur das Logo selbst – weiße Flächen um das Logo werden sonst mitgedruckt</span></div></li></ul></div></div>';
  }
  // Schritt 3: Gestalten / Druckdatei (Drucksachen, Banner)
  /* Unbedruckt ohne Konturschnitt (Simon 12.11.2026, z. B. Kartonstützen): keine Druckdatei – Platzhalter statt Upload, direkt in den Warenkorb */
  function noFileObj() { return { noFile: true, kind: "none", fileId: "", token: "", name: "Unbedruckt – keine Druckdaten nötig", checks: [], pages: 0 }; }
  function vNoFile() {
    return '<div class="ps-layout"><div class="ps-panel"><h2>Keine Druckdaten nötig</h2><p class="sub">' + esc(S.prod.title) + ' wird unbedruckt geliefert – du musst nichts hochladen oder gestalten.</p>' +
      '<div class="ps-offer"><span class="ic" aria-hidden="true">✓</span><div><b>Fertig zum Bestellen</b><span>Lege die Ausführung einfach in den Warenkorb.</span></div></div>' +
      '<div class="ps-nav"><button type="button" class="ps-btn" data-go="2">Zurück zur Ausführung</button><button type="button" class="ps-btn primary" data-act="next3">In den Warenkorb →</button></div></div><aside class="ps-price" id="psPrice" aria-live="polite"></aside></div>';
  }
  function vDesign() { if (S.noFile && S.file && S.file.noFile && !isLogo()) return vNoFile(); var h0 = vDesign0(); if (!offerOn()) return h0; var f = S.offer.fee || {}, co = S.ctype === "company";
    return '<div class="ps-offer"><span class="ic" aria-hidden="true">🎨</span><div><b>Von FS Creative für dich gestaltet</b><span>Die fertige Druckdatei ist schon eingesetzt – bitte kurz prüfen und in den Warenkorb legen.' + (f.net > 0 ? " Die Grafikbearbeitung (" + eur(co ? f.net : f.gross) + " " + (co ? "netto" : "inkl. USt") + ") wird automatisch hinzugefügt." : "") + (S.offer.note ? "<br>" + esc(S.offer.note) : "") + "</span></div></div>" + h0; }
  /* Drei Felder nebeneinander: Online gestalten / Datei hochladen / Wir gestalten für dich. Textil: Shirt-Designer farblich hervorgehoben (Simon 19.11.2026) */
  function modesHtml(active) {
    var p = S.prod, sz = sizeOf(), tx = kind() === "textile", up = active === "upload";
    var c1 = tx ? '<button type="button" class="ps-mode ps-mode-hi" data-act="texdesign"><span class="ic" aria-hidden="true">👕</span><b>Im Shirt-Designer gestalten</b><em class="ps-mode-badge">Empfohlen · gratis</em><span>Text, Logo, Bilder, Formen und QR-Code direkt auf dem ' + esc(texKindName()) + ' in deiner Farbe platzieren – mit Live-Vorschau.</span></button>'
      : '<button type="button" class="ps-mode" data-act="mode:design"' + (p.designer && sz ? "" : " disabled") + '><span class="ic" aria-hidden="true">🎨</span><b>Online gestalten</b><span>' + (p.designer && sz ? "Mit Vorlagen, eigenen Ideen oder gratis mit unserer KI – Schnittränder und Abstände sind schon eingezeichnet." : "Für dieses Produkt nicht verfügbar – bitte eine Druckdatei hochladen.") + '</span></button>';
    var c2 = '<button type="button" class="ps-mode' + (up ? " on" : "") + '" data-act="mode:' + (up ? "" : "upload") + '" aria-pressed="' + up + '"><span class="ic" aria-hidden="true">⬆️</span><b>' + (tx ? "Logo hochladen" : "Druckdatei hochladen") + '</b><span>' + (tx ? "Du hast schon ein Logo (PNG oder PDF)? Du platzierst es selbst im Shirt-Designer – oder wir erledigen das mit dem Profi-Datencheck." : "Du hast schon eine fertige PDF (oder JPG/PNG)? Wir prüfen Format, Seiten und Auflösung automatisch.") + '</span></button>';
    var c3 = '<button type="button" class="ps-mode ps-mode-agency" data-act="brief"><span class="ic" aria-hidden="true">🤝</span><b>Wir gestalten für dich</b><span>Keine Zeit oder keine Idee? Unser Team gestaltet dein Motiv – du bekommst vorab einen Entwurf und ein Angebot.</span></button>';
    return '<div class="ps-modes ps-modes3' + (up ? " sel" : "") + '">' + c1 + c2 + c3 + "</div>";
  }
  function upWhoBox(tx) {
    return '<div class="ps-hibox" id="psHibox" role="group" aria-label="Wer richtet die Datei ein?"><b class="ps-hibox-t">' + (tx ? "Wie geht es mit deinem Logo weiter?" : "Wer richtet deine Druckdatei ein?") + '</b><div class="ps-hibox-o">' +
      '<button type="button" class="ps-hibox-b" data-act="upwho:self"><span class="ic" aria-hidden="true">' + (tx ? "👕" : "🛠️") + '</span><b>' + (tx ? "Selbst im Shirt-Designer platzieren" : "Ich richte die Datei selbst ein") + '</b><span>' + (tx ? "Dein Logo öffnet sich nach dem Hochladen im Shirt-Designer – Größe und Position bestimmst du." : "Du lädst deine Druckdatei hoch, siehst sofort die automatische Prüfung und passt Format, Beschnitt &amp; Co. selbst an.") + '</span></button>' +
      '<button type="button" class="ps-hibox-b pro" data-act="upwho:pro"><span class="ic" aria-hidden="true">✅</span><b>Profi-Datencheck · +' + eur(PRO_CHECK) + '</b><span>' + (tx ? "Lade dein Logo einfach hoch – wir prüfen es persönlich und platzieren es druckfertig auf den gewählten Positionen." : "Du lädst deine Datei einfach hoch – wir prüfen sie persönlich vor dem Druck (Format, Beschnitt, Auflösung, Farben) und melden uns, falls etwas nicht passt.") + '</span></button></div></div>';
  }
  function vDesign0() {
    var p = S.prod, sz = sizeOf(), sd = sides(), b = (S.price && S.price.bleed != null) ? S.price.bleed : p.bleed;
    var cl = S.price && S.price.folds && S.price.closed;
    /* Maße immer mit Komma und ohne Rechenreste (85,4 statt 85.4) */
    var spec = sz ? (cl ? "offen " : "") + mmF(sz.w) + " × " + mmF(sz.h) + " mm" + (cl ? ", gefalzt " + mmF(cl.w) + " × " + mmF(cl.h) + " mm" : "") + (b ? " (Datei mit Beschnitt " + mmF(sz.w + 2 * b) + " × " + mmF(sz.h + 2 * b) + " mm)" : "") : "";
    var mtabs = "";
    if (S.mot.n > 1 && motOk()) { motSave(); mtabs = cbackHtml() + '<div class="ps-mtabs" role="tablist" aria-label="Motive">' + S.mot.split.map(function (v, i) { var f = S.mot.files[i], done = f && f.file && !f.file.blocked;
      return '<button type="button" role="tab" data-moti="' + i + '" aria-selected="' + (i === S.mot.i) + '" class="' + (done ? "done" : "") + '"><b>Motiv ' + (i + 1) + "</b><small>" + v.toLocaleString(NLOC) + "\u00a0" + U() + " · " + (done ? "✓ fertig" : "offen") + "</small></button>"; }).join("") + "</div>"; }
    var h = '<div class="ps-panel">' + mtabs + '<h2>' + (S.mot.n > 1 && motOk() ? "Motiv " + (S.mot.i + 1) + ": gestalten oder hochladen" : "Gestalten oder Datei hochladen") + '</h2><p class="sub">' + esc(p.title) + (spec ? (p.dimsArea ? (prodSize(p) ? " · Produkt " + esc(prodSize(p)) : "") + " · Druckfläche " : " · Endformat ") + esc(spec) : " · Format bitte laut Produktbeschreibung anlegen") + " · " + (pagesNeeded() ? pagesNeeded() + " Seiten (inkl. Umschlag)" : sd === 2 ? (p.key === "folder" ? "Außen- und Innenseite" : "Vorder- und Rückseite") : "einseitig") + "</p>";
    if (S.file) {   // Upload-/Ergebnis-Ansicht: links große Vorschau (auf dem Produkt / mit Druckrändern), rechts Datei, Status, Anpassen, Prüfungen
      var f = S.file, tab = S.pvTab === "mock" ? "mock" : "pfv", sum = [p.title].concat(p.props.slice(0, 3).map(function (pr) { return labelOf(pr.slug); }).filter(Boolean)).concat(S.mot.n > 1 && motOk() && S.mot.split[S.mot.i] ? [(+S.mot.split[S.mot.i]).toLocaleString(NLOC) + " von " + (+S.copies).toLocaleString(NLOC) + "\u00a0" + U() + ""] : S.copies ? [(+S.copies).toLocaleString(NLOC) + "\u00a0" + U() + ""] : []).join(" · ");
      var ch = f.checks || [], okN = ch.filter(function (c) { return c.level === "ok"; }), top = ch.filter(function (c) { return c.level !== "ok"; }).concat(okN), shown = top.slice(0, 4), rest = top.slice(4);
      return studioHtml(f, mtabs, sum, spec, top, shown, rest);
    } else if (S.mode === "upload" && !S.upWho) {   /* vor dem Hochladen: selbst einrichten oder Profi – als hervorgehobene Box unter der Auswahl, keine neue Ansicht (Simon 19.11.2026) */
      h += modesHtml("upload") + upWhoBox(false);
    } else if (S.mode === "upload") {
      h += '<p class="ps-help ps-info">' + (S.upWho === "pro" ? "✅ <b>Profi-Datencheck (+" + eur(PRO_CHECK) + ")</b> – lade deine Datei hoch, wir prüfen sie vor dem Druck persönlich." : "🛠️ <b>Du richtest die Datei selbst ein.</b>") + ' <button type="button" class="ps-link" data-act="upwho:">ändern</button></p>';
      h += (p.designer && sz ? '<div class="ps-modesw" role="group" aria-label="Wie möchtest du gestalten?"><button type="button" data-act="mode:design">🎨 Online gestalten</button><button type="button" class="on" aria-pressed="true">⬆️ Druckdatei hochladen</button></div>'
        : '<p class="ps-modeback"><button type="button" class="ps-link" data-act="mode:">← Zurück zur Auswahl</button></p>');
      h += '<label class="ps-drop" id="psDrop"><input type="file" id="psFile"' + (twoUp() || multiMot() ? " multiple" : "") + ' accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"><span style="font-size:30px" aria-hidden="true">📄</span><b>Datei auswählen oder hierher ziehen</b><small>' + (sz ? "PDF (empfohlen), JPG oder PNG" : "Druckfertige PDF") + " · max. 500 MB" + (spec ? " · " + esc(spec) : "") + (pagesNeeded() ? " · " + pagesNeeded() + " Seiten als PDF" : multiMot() ? " · mehrere Dateien auf einmal = je Datei ein Motiv (ab Motiv " + (S.mot.i + 1) + ")" : sd === 2 ? " · 2 Seiten: eine 2-seitige PDF oder zwei Bilder (" + sideNames()[0] + " + " + sideNames()[1] + ")" : "") + '</small><div class="ps-prog" id="psProg" hidden><i></i></div></label><div id="psUpErr"></div>' + tplBtn() +
        reqHtml(true);
    } else {
      h += modesHtml("") + (reqHtml(false) || tplBtn("soft"));
    }
    return '<div class="ps-layout">' + h + '<div class="ps-nav"><button type="button" class="ps-btn" data-go="2">Zurück zur Ausführung</button>' + (S.file && !blk(S.file) ? '<button type="button" class="ps-btn primary" data-act="next3">' + (S.mot.n > 1 && motOk() ? "Weiter →" : "In den Warenkorb →") + "</button>" : '<span class="ps-nav-hint">' + (S.file ? "Bitte die rot markierten Punkte korrigieren – oder den Profi-Datencheck wählen." : S.mode === "upload" && S.upWho ? "Lade oben deine Druckdatei hoch." : S.mode === "upload" ? "Wähle oben, wer die Datei einrichtet." : "Wähle oben, wie du deine Druckdaten erstellst.") + "</span>") + '</div></div><aside class="ps-price" id="psPrice" aria-live="polite"></aside></div>';
  }
  // Schritt 3: Logos (Textil / Werbeartikel) – eine Datei je Position, danach eine gemeinsame PDF
  function vLogos() {
    var pos = logoPositions();
    var slots = pos.map(function (x) { var l = S.logos[x.slug];
      return '<div class="ps-logo"><div class="ps-logo-h"><b>' + esc(x.title) + '</b><span class="pd-muted">max. ' + x.area[0] + " × " + x.area[1] + " mm</span></div>" +
        (l ? '<div class="ps-file" style="margin-top:8px"><div><b>' + esc(l.name) + '</b><div class="pd-muted">' + (l.blocked ? '<span style="color:var(--ps-bad)">bitte anderes Logo</span>' : "Logo geprüft") + '</div></div><button type="button" class="ps-btn small" data-act="clearlogo:' + esc(x.slug) + '">Anderes Logo</button></div>' + checksHtml(l.checks.filter(function (c) { return c.level !== "ok"; }))
          : (S.prod.own && x.slug !== "area" && S.logos.area && !S.logos.area.blocked ? '<button type="button" class="ps-btn small" data-act="samelogo:' + esc(x.slug) + '" style="margin:8px 0">Gleiches Logo wie ' + (x.slug === "area2" ? "Vorderseite" : "vorne") + "</button>" : "") + '<label class="ps-drop small" data-logo="' + esc(x.slug) + '"><input type="file" data-logo="' + esc(x.slug) + '" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"><b>Logo auswählen oder hierher ziehen</b><small>PNG mit transparentem Hintergrund (mind. 1000 px) oder Vektor-PDF · max. 500 MB' + (S.prod.cap && !(S.sel && S.sel.stick === "druck") ? "<br>Für den Stick: bis 6 Garnfarben, keine Verläufe, Schrift ab 6,35 mm, Linien ab 1,3 mm" : "") + '</small><div class="ps-prog" hidden><i></i></div></label>') +
        '<div class="ps-uperr" data-err="' + esc(x.slug) + '"></div></div>'; }).join("");
    /* Caps (Simon 07.12.2026): zuerst wählen – selbst gestalten/hochladen (gratis) oder Datenaufbereitung durch uns (25 €, Vorgaben + Upload) */
    var capFresh = S.prod.cap && !S.file && !S.capDesign && !Object.keys(S.logos || {}).length;
    if (capFresh && !S.upWho) return '<div class="ps-panel"><h2>Gestalten oder Logo hochladen</h2><p class="sub">' + esc(S.prod.title) + " · " + pos.map(function (x) { return esc(x.title); }).join(", ") + "</p>" + capWhoBox() + '<div class="ps-nav"><button type="button" class="ps-btn" data-go="2">Zurück</button><span class="ps-nav-hint">Wähle oben, wie es weitergeht.</span></div></div>';
    if (S.prod.cap && S.upWho === "graphic") slots = '<p class="ps-help ps-info">✎ <b>Datenaufbereitung durch uns (+' + eur(CAP_GRAPHIC) + ')</b> – wir machen aus deinen Vorgaben die fertige Stickdatei und schicken sie dir vor der Produktion zur Freigabe. <button type="button" class="ps-link" data-act="upwho:">ändern</button></p>' +
      '<label class="ps-capbrief"><b>Deine Vorgaben</b><span class="pd-muted">Was soll wohin? Schriftzug, Größe, Farben, Position – je genauer, desto besser.</span><textarea data-capbrief maxlength="2000" rows="4" placeholder="z. B. Logo vorne mittig, ca. 10 cm breit, Schrift in Weiß · hinten klein unsere Webadresse">' + esc(S.capBrief || "") + "</textarea></label>" +
      '<p class="pd-muted" style="margin:10px 0 4px">Logo, Skizze oder Foto hochladen (je Position eine Datei – auch ein Handyfoto reicht):</p>' + slots;
    else if (S.prod.cap) slots = (capFresh ? '<p class="ps-help ps-info">🧢 <b>Du gestaltest selbst.</b> <button type="button" class="ps-link" data-act="upwho:">ändern</button></p>' : "") + capDesignBox(pos) + (S.mode === "design" && S.file ? "" : slots);   // Caps: Designer oder Logo-Upload
    var merged = S.file ? '<div class="ps-file"><div><b>Logo-PDF für den Druck</b><div class="pd-muted">' + (S.file.pages || pos.length) + " Seite(n) – eine je Position · " + (S.file.blocked ? '<span style="color:var(--ps-bad)">bitte korrigieren</span>' : "bereit") + '</div></div><a class="ps-btn small" target="_blank" rel="noopener" href="/print/api/file/' + esc(S.file.fileId) + "?t=" + esc(S.file.token) + '&pdf=1">PDF ansehen</a></div>' + checksHtml(S.file.checks.filter(function (c) { return c.level === "error"; })) : "";
    var tx = kind() === "textile", tdz = tx ? texDesignHtml(pos) : "";
    if (tx && S.file && S.mode !== "design") { if (S.previews && S.previews.length) merged += '<div class="ps-thumbs">' + S.previews.map(function (src, i) { return '<figure><img src="' + esc(src) + '" alt=""><figcaption>' + esc((pos[i] || {}).title || "") + "</figcaption></figure>"; }).join("") + '</div><p class="pd-muted ps-texpv">Nur Vorschau zur Visualisierung – Schnitt, Farbe und Lage des Drucks können am gelieferten Kleidungsstück abweichen. Gedruckt wird dein Logo in der gezeigten Größe.</p>'; else setTimeout(texPvMake, 0); }
    if (tx && S.mode === "design" && S.file) return '<div class="ps-panel"><h2>Dein Shirt-Design</h2><p class="sub">' + esc(S.prod.title) + " · " + pos.map(function (x) { return esc(x.title); }).join(", ") + "</p>" + tdz + merged +
      '<div class="ps-nav"><button type="button" class="ps-btn" data-go="2">Zurück</button><button type="button" class="ps-btn primary" data-act="next3"' + (S.file && !blk(S.file) ? "" : " disabled") + ">In den Warenkorb →</button></div></div>";
    /* Textil: zuerst drei Felder (Shirt-Designer hervorgehoben / Logo hochladen / Wir gestalten), beim Hochladen die Frage Designer oder Profi als Box darunter (Simon 19.11.2026) */
    var txFresh = tx && !S.file && !S.texDesign && !Object.keys(S.logos || {}).length, txHead = '<div class="ps-panel"><h2>Gestalten oder Logo hochladen</h2><p class="sub">' + esc(S.prod.title) + " · " + pos.map(function (x) { return esc(x.title); }).join(", ") + "</p>", txNav = '<div class="ps-nav"><button type="button" class="ps-btn" data-go="2">Zurück</button><span class="ps-nav-hint">Wähle oben, wie du dein Motiv erstellst.</span></div></div>';
    if (txFresh && S.mode !== "upload") return txHead + modesHtml("") + txNav;
    if (txFresh && !S.upWho) return txHead + modesHtml("upload") + upWhoBox(true) + txNav;
    var txWho = tx && S.mode === "upload" && S.upWho ? '<p class="ps-help ps-info">' + (S.upWho === "pro" ? "✅ <b>Profi-Datencheck (+" + eur(PRO_CHECK) + ")</b> – lade dein Logo hoch, wir prüfen es und platzieren es für dich." : "👕 <b>Du platzierst dein Logo selbst im Shirt-Designer.</b>") + ' <button type="button" class="ps-link" data-act="upwho:">ändern</button></p>' : "";
    return '<div class="ps-panel"><h2>' + (tx || S.prod.cap ? "Gestalten oder Logo hochladen" : "Logo hochladen") + '</h2><p class="sub">' + esc(S.prod.title) + " · " + (tx ? "ein Logo je Druckposition" : "Logo für die Druckfläche") + (S.upWho === "graphic" && S.prod.cap ? ". Wir bereiten dein Motiv für den Stick auf.</p>" : S.upWho === "pro" ? ". Wir prüfen dein Logo persönlich und platzieren es in der Druckfläche.</p>" : (tx ? ". Das Logo wird automatisch geprüft und in Originalgröße oben mittig in der Druckfläche platziert.</p>" : ". Das Logo wird automatisch geprüft und in Originalgröße mittig in der Druckfläche platziert.</p>")) + txWho + (tx && S.upWho === "pro" && !S.texDesign ? "" : tdz) + '<div class="ps-logos">' + slots + "</div>" + (Object.keys(S.logos || {}).length && !tx ? pmkHtml() : "") + (S.file ? "" : logoReqHtml(pos)) + merged +
      '<div class="ps-nav"><button type="button" class="ps-btn" data-go="2">Zurück</button><button type="button" class="ps-btn primary" data-act="next3"' + (S.file && !blk(S.file) ? "" : " disabled") + ">In den Warenkorb →</button></div></div>";
  }
  // Shirt-Designer (2D): Kleidungsstück in der gewählten Farbe, je Druckposition gestalten (Text, Bilder, Formen, QR …) → Logo-PDF wie beim Upload; Druckart-Vorschlag
  function texDesignHtml(pos) {
    var m = S.texMeta, t = S.textile, p = S.prod, n = totalCopies(), sc = (p.methods || []).filter(function (x) { return x.key === "screen1"; })[0], hint = "";
    if (m && sc && t.method !== "screen1" && !m.photo && m.colors === 1 && n >= sc.min && pos.every(function (x) { return sc.positions.indexOf(x.slug) > -1; }))
      hint = '<div class="ps-texhint" role="note"><b>Tipp: Dein Design ist einfarbig.</b> Ab ' + sc.min + " Stück ist <b>Siebdruck 1-farbig</b> meist günstiger und besonders langlebig. " + '<button type="button" class="ps-btn small" data-act="texscreen">Auf Siebdruck umstellen</button></div>';
    else if (m && t.method === "screen1" && (m.photo || m.colors > 1)) hint = '<div class="ps-texhint warn" role="note"><b>Achtung:</b> Siebdruck 1-farbig druckt nur eine Farbe – dein Design hat ' + (m.photo ? "Fotos/Verläufe" : m.colors + " Farben") + '. <button type="button" class="ps-btn small" data-act="textransfer">Auf Transferdruck (vollfarbig) umstellen</button></div>';
    var pfo = texGarm() === "other" && imgOk(S.prod.img) ? '<figure><img src="' + esc(S.prod.img) + '" alt=""><figcaption>Produktfoto</figcaption></figure>' : "";   // Caps, Mützen …: Vorschau zeigt nur die Druckfläche → Produktfoto dazu (Simon 10.12.2026)
    var pv = S.mode === "design" && S.previews && S.previews.length ? '<div class="ps-thumbs">' + pfo + S.previews.map(function (src, i) { return '<figure><img src="' + esc(src) + '" alt=""><figcaption>' + esc((pos[i] || {}).title || "") + "</figcaption></figure>"; }).join("") + '</div><p class="pd-muted ps-texpv">Nur Vorschau zur Visualisierung – Schnitt, Farbe und Lage des Drucks können am gelieferten Kleidungsstück abweichen. Gedruckt wird dein Motiv in der gezeigten Größe.</p>' : "";
    return '<div class="ps-texd"><button type="button" class="ps-btn primary" data-act="texdesign">👕 ' + (S.texDesign ? "Shirt-Design bearbeiten" : "Im Shirt-Designer gestalten") + '</button><span class="pd-muted">Text, Logo, Bilder, Formen und QR-Code direkt auf dem ' + esc(texKindName()) + ' in deiner Farbe platzieren – gratis.</span></div>' + pv + hint;
  }
  // Preis-Anzeige im Shirt-Designer (wird nach jeder Preisberechnung aktualisiert)
  function texPriceText() { if (S.priceBusy) return "Preis wird berechnet …"; if (!S.price) return S.priceErr || ""; var co = S.ctype === "company"; return eur(co ? S.price.net : S.price.gross) + (co ? " netto" : "") + " · " + totalCopies().toLocaleString(NLOC) + " Stk. inkl. Versand"; }
  function texPriceTell() { if (kind() === "textile" && window.PrintDesigner && window.PrintDesigner.price) { window.PrintDesigner.price(texPriceText()); var e = document.getElementById("pdTsPrice"); if (e) e.textContent = texPriceText(); } }
  function texKindName() { var t = (S.prod.title || "").toLowerCase(); return /hoodie|kapuz/.test(t) ? "Hoodie" : /polo/.test(t) ? "Poloshirt" : /sweat|pullover/.test(t) ? "Pullover" : /jacke|weste/.test(t) ? "Kleidungsstück" : "Shirt"; }
  function texColor() { var pr = (S.prod.props || []).filter(function (x) { return /^color/.test(x.slug); })[0], o = pr && pr.options.filter(function (x) { return x.slug === S.sel[pr.slug]; })[0]; return o ? { hex: colHex(o) || "#ffffff", name: colName(o.name), img: imgOk(o.img) ? String(o.img).replace(/^https:\/\/images\.ctfassets\.net\//, "/print/bild/").replace(/\?.*$/, "") + "?fm=png&w=1200" : "" } : { hex: "#ffffff", name: "Weiß", img: "" }; }   // Produktfoto der Farbe über unseren Bild-Proxy (gleicher Ursprung → Freistellen im Browser möglich)
  // ── Rechte Spalte im Shirt-Designer (Wunsch Simon 04.11.2026): Produkt/Marke wechseln, Farbe, Druckbereiche, Größen & Stückzahl – Preis live ──
  function texSide(el, dapi) {
    if (!el || kind() !== "textile") return; var p = S.prod, t = S.textile, m = (p.methods || []).filter(function (x) { return x.key === t.method; })[0] || p.methods[0];
    var tex = S.cat.products.filter(function (x) { return x.kind === "textile" || (x.cat && x.cat.main === "clothing-textile"); }), groups = {};
    tex.forEach(function (x) { var g = (x.cat && x.cat.subName) || "Textilien"; (groups[g] = groups[g] || []).push(x); });
    var prodSel = '<select class="pd-in" data-tsprod aria-label="Produkt">' + Object.keys(groups).map(function (g) { return '<optgroup label="' + esc(g) + '">' + groups[g].sort(function (a, b) { return String(a.title).localeCompare(b.title, "de"); }).map(function (x) { return '<option value="' + esc(x.key) + '"' + (x.key === p.key ? " selected" : "") + ">" + esc(x.title) + "</option>"; }).join("") + "</optgroup>"; }).join("") + "</select>";
    var cpr = (p.props || []).filter(function (x) { return /^color/.test(x.slug); })[0], cols = cpr ? cpr.options : [], cur = cpr ? S.sel[cpr.slug] : "";
    var colH = cols.length ? '<div class="pd-tsc">' + cols.map(function (o) { var h = colHex(o) || "#ddd"; return '<button type="button" class="pd-tsw' + (o.slug === cur ? " on" : "") + '" data-tscol="' + esc(o.slug) + '" style="background:' + esc(h) + '" title="' + esc(colName(o.name)) + '" aria-label="' + esc(colName(o.name)) + '" aria-pressed="' + (o.slug === cur) + '"></button>'; }).join("") + '</div><p class="pd-muted pd-tscn">' + esc(texColor().name) + "</p>" : "";
    var has = dapi ? dapi.has() : t.positions, posH = p.positions.filter(function (x) { return (m.positions || []).indexOf(x.slug) > -1; }).map(function (x) { var on = has.indexOf(x.slug) > -1;
      return '<label class="pd-tsp"><input type="checkbox" data-tspos="' + esc(x.slug) + '"' + (on ? " checked" : "") + (on && has.length < 2 ? " disabled" : "") + "><span>" + esc(x.title) + "</span><small>" + (x.area ? String(x.area[0] / 10).replace(".", ",") + " × " + String(x.area[1] / 10).replace(".", ",") + " cm" : "") + "</small></label>"; }).join("");
    var gOf = function (n) { var mm = String(n).match(/^(Herren|Damen|Unisexe?|Kinder|Kids|Baby)\s+(.*)$/i); return mm ? [mm[1].replace(/^unisexe$/i, "Unisex"), mm[2]] : ["", n]; }, grp = [];
    p.sizes.forEach(function (x) { var g = gOf(x.name), G = grp.filter(function (y) { return y.n === g[0]; })[0]; if (!G) { G = { n: g[0], l: [] }; grp.push(G); } G.l.push({ slug: x.slug, short: g[1] }); });
    var szH = grp.map(function (G) { return (G.n ? '<p class="pd-tsg">' + esc(G.n) + "</p>" : "") + '<div class="pd-tss">' + G.l.map(function (x) { var v = t.sizes[x.slug] || 0;
      return '<label class="pd-tsz' + (v ? " on" : "") + '"><span>' + esc(x.short) + '</span><input type="number" inputmode="numeric" min="0" max="5000" data-tssize="' + esc(x.slug) + '" value="' + (v || "") + '" placeholder="0" aria-label="' + esc((G.n ? G.n + " " : "") + x.short) + ' Stück"></label>'; }).join("") + "</div>"; }).join("");
    el.innerHTML = '<div class="pd-sec"><h4>Produkt</h4>' + prodSel + "</div>" + (colH ? '<div class="pd-sec"><h4>Farbe</h4>' + colH + "</div>" : "") +
      '<div class="pd-sec"><h4>Druckbereiche</h4>' + posH + '<p class="pd-muted">Je Druckbereich eine Seite im Designer – oben umschalten.</p></div>' +
      '<div class="pd-sec"><h4>Größen &amp; Stückzahl</h4>' + szH + '<p class="pd-muted">Gesamt: <b id="pdTsTot">' + totalCopies().toLocaleString(NLOC) + "\u00a0Stk.</b>" + (m.min > 1 ? " · ab " + m.min + " Stück" : "") + "</p></div>" +
      '<div class="pd-sec pd-tsprice"><b id="pdTsPrice">' + esc(texPriceText()) + "</b></div>";
    if (el.__ts) return; el.__ts = 1; var tm = 0;
    el.addEventListener("change", function (e) { var x = e.target;
      if (x.hasAttribute("data-tsprod") && x.value !== S.prod.key) return texSwitch(x.value);
      if (x.hasAttribute("data-tspos")) { var sl = x.getAttribute("data-tspos"); if (x.checked) dapi.add(sl); else dapi.del(sl); setTimeout(function () { texSide(el, dapi); }, 400); } });
    el.addEventListener("input", function (e) { var x = e.target; if (!x.hasAttribute("data-tssize")) return; var n = Math.max(0, Math.min(5000, parseInt(x.value, 10) || 0)), sl = x.getAttribute("data-tssize");
      if (n) S.textile.sizes[sl] = n; else delete S.textile.sizes[sl]; x.closest(".pd-tsz").classList.toggle("on", !!n); var tt = el.querySelector("#pdTsTot"); if (tt) tt.textContent = totalCopies().toLocaleString(NLOC) + "\u00a0Stk.";
      clearTimeout(tm); tm = setTimeout(function () { S.file = null; loadPrice(); }, 450); });
    el.addEventListener("click", function (e) { var b = e.target.closest("[data-tscol]"); if (!b || !cpr) return; S.sel[cpr.slug] = b.getAttribute("data-tscol"); fixSel(); S.file = null; loadPrice();
      if (window.PrintDesigner && window.PrintDesigner.texColor) window.PrintDesigner.texColor(texColor().hex, texColor().name); texSide(el, dapi); });
  }
  // Produkt im Designer wechseln: Gestaltung, passende Druckbereiche, Größen und Farbe (gleicher Name) mitnehmen
  function texSwitch(key) {
    var snap = window.PrintDesigner && window.PrintDesigner.snapshot ? window.PrintDesigner.snapshot() : null, sizes = Object.assign({}, S.textile.sizes), colN = texColor().name, keep = snap && snap.slugs ? snap.slugs.slice() : S.textile.positions.slice();
    if (window.PrintDesigner) window.PrintDesigner.close(true);
    pickProduct(key, function () {
      if (kind() !== "textile") { render(); return; }
      var p = S.prod, m = p.methods[0], ok = keep.filter(function (sl) { return (m.positions || []).indexOf(sl) > -1; }); if (!ok.length) ok = [m.positions[0]];
      S.textile.positions = ok; var sz = {}; Object.keys(sizes).forEach(function (sl) { if (p.sizes.some(function (x) { return x.slug === sl; })) sz[sl] = sizes[sl]; }); if (Object.keys(sz).length) S.textile.sizes = sz;
      var cpr = (p.props || []).filter(function (x) { return /^color/.test(x.slug); })[0], co = cpr && cpr.options.filter(function (o) { return colName(o.name) === colN; })[0]; if (co) S.sel[cpr.slug] = co.slug;
      if (snap) S.texDesign = { pages: ok.map(function (sl) { var i = snap.slugs.indexOf(sl); return i > -1 ? snap.pages[i] : { objects: [] }; }), slugs: ok, key: ok.join(",") };
      S.step = 3; S.file = null; render(); loadPrice(); setTimeout(openTexDesigner, 300); toast("Produkt gewechselt – deine Gestaltung ist übernommen");
    });
  }
  function texGarm(t) { var k = String(t != null ? t : S.prod.title || "").toLowerCase(); return /schürze|caps?\b|kappe|mütze|beanie|decke|weste|vest\b|socke|handtuch|tasche|beutel/.test(k) ? "other" /* kein Oberteil: neutrale Ansicht nur mit Druckfläche statt T-Shirt-Foto (Komplett-Check 23.11.2026) */ : /zip|reißverschluss|jacke/.test(k) ? "zip" : /hoodie|kapuz/.test(k) ? "hoodie" : /polo/.test(k) ? "polo" : /sweat|pullover/.test(k) ? "sweat" : /jacke/.test(k) ? "jacke" : "tee"; }
  /* Shirt-Vorschau für hochgeladene Logos (Profi-Datencheck, Warenkorb-Links, Logo ohne Designer): Logo-PDF je Position rendern und auf das eingefärbte
     Kleidungsstück setzen – vorher gab es nur im Designer eine Vorschau, im Warenkorb stand das Herstellerfoto in falscher Farbe (Simon 02.12.2026) */
  var TXPV = {};
  function texPvMake() {
    var f = S.file, pos = logoPositions(); if (kind() !== "textile" || !f || !f.fileId || f.noFile || f.needFile || S.previews || !pos.length) return;
    var c = texColor(), key = f.fileId + "|" + c.hex + "|" + pos.map(function (x) { return x.slug; }).join(","); if (TXPV[key] === 1) return;
    var done = function (l) { if (S.file === f && !S.previews && l && l.length) { S.previews = l; render(); } };
    if (TXPV[key]) return done(TXPV[key]);
    TXPV[key] = 1;
    Promise.all([loadDesigner(), pdfImgs(fileUrl(f), { pages: pos.length, transparent: true, px: 900 })]).then(function (r) {
      return r[0].texMock ? r[0].texMock({ pages: pos.map(function (x) { return { slug: x.slug, title: x.title, area: x.area }; }), color: c.hex, kind: texGarm() }, r[1], 480) : null;
    }).then(function (l) { TXPV[key] = l || 0; done(l); }).catch(function () { TXPV[key] = 0; });
  }
  /* Warenkorb: Shirt-Vorschau je Position und Logos für den Designer aus der Logo-PDF einer Position (Simon 02.12.2026: „sehe nirgends das Mockup
     oder einen Link zum Designer im Warenkorb“) – funktioniert auch für Warenkorb-Links, die ohne Vorschau angelegt wurden */
  var TXIT = {};
  function texItem(x) {
    var k = x.fileId + "|" + JSON.stringify(x.sel || {}) + "|" + ((x.textile && x.textile.positions) || []).join(",");
    if (!TXIT[k]) TXIT[k] = api("/print/api/product?key=" + encodeURIComponent(x.product), null, "GET").then(function (j) {
      var pp = (j && (j.product || j)) || {}, want = (x.textile && x.textile.positions) || [], pos = (pp.positions || []).filter(function (q) { return want.indexOf(q.slug) > -1; });
      var pr = (pp.props || []).filter(function (q) { return /^color/.test(q.slug); })[0], o = pr && pr.options.filter(function (q) { return q.slug === (x.sel || {})[pr.slug]; })[0];
      if (!pos.length) throw new Error("Positionen fehlen");
      return { pos: pos, tex: { pages: pos.map(function (q) { return { slug: q.slug, title: q.title, area: q.area }; }), color: (o && colHex(o)) || "#ffffff", kind: texGarm(pp.title || x.title) }, url: "/print/api/file/" + encodeURIComponent(x.fileId) + "?t=" + encodeURIComponent(x.fileToken) + "&pdf=1" };
    }).catch(function (e) { delete TXIT[k]; throw e; });
    return TXIT[k];
  }
  function texItemMock(x, px) {
    return texItem(x).then(function (t) { return Promise.all([loadDesigner(), pdfImgs(t.url, { pages: t.pos.length, transparent: true, px: px > 600 ? 1600 : 900 })]).then(function (r) {
      return r[0].texMock(t.tex, r[1], px).then(function (l) { return l.map(function (img, i) { return { img: img, label: t.pos[i].title }; }); }); }); });
  }
  /* Kleines Bild im Warenkorb immer mit Vorschau (Simon 10.12.2026: „auch im kleinen Bild immer die Vorschau einspielen“): zu große Vorschauen
     (über ~90 KB, z. B. Shirt-Mockup als PNG) werden verkleinert statt verworfen – vorher blieb dann das Herstellerfoto in falscher Farbe stehen */
  function smallThumb(u) { return new Promise(function (res) { if (!u) return res(""); if (u.length < 90000) return res(u); var im = new Image();
    im.onload = function () { try { var f = Math.min(1, 320 / (im.naturalWidth || 320)), cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(im.naturalWidth * f)); cv.height = Math.max(1, Math.round(im.naturalHeight * f));
      var g = cv.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height); var q = 0.82, o = cv.toDataURL("image/jpeg", q); while (o.length >= 90000 && q > 0.4) { q -= 0.12; o = cv.toDataURL("image/jpeg", q); } res(o.length < 90000 ? o : ""); } catch (e) { res(""); } };
    im.onerror = function () { res(""); }; im.src = u; }); }
  var THUMB_TRY = {};   // nur im Speicher (früher x.pvTry im Warenkorb gespeichert → nie wieder versucht)
  function cartThumbFix() {   // Textil ohne Vorschau (ältere Positionen, Warenkorb-Links): eingefärbtes Shirt mit Logo nachrüsten
    (S.cart || []).forEach(function (x) { delete x.pvTry; delete x.capTry; });
    (S.cart || []).forEach(function (x) { var k = "t" + x.id + "|" + JSON.stringify(x.sel || {}); if (!x.textile || !x.fileId || x.preview || THUMB_TRY[k]) return; THUMB_TRY[k] = 1;
      texItemMock(x, 360).then(function (l) { return smallThumb(l[0] && l[0].img); }).then(function (u) { if (u) { x.preview = u; cartSave(); if (S.step === 4 || S.step === 6) render(); } else delete THUMB_TRY[k]; }).catch(function () { delete THUMB_TRY[k]; }); });
    (S.cart || []).forEach(function (x) { var k = "c" + x.id + "|" + JSON.stringify(x.sel || {}); if (!x.cap || !x.fileId || x.capPv || THUMB_TRY[k]) return; THUMB_TRY[k] = 1;
      capItemMock(x, 360).then(smallThumb).then(function (u) { if (u) { x.capPv = u; cartSave(); if (S.step === 4 || S.step === 6) render(); } else delete THUMB_TRY[k]; }).catch(function () { delete THUMB_TRY[k]; }); });
  }
  /* Caps im Warenkorb (Simon 10.12.2026: „die dunkelgrau melierte Kappe als Vorschau, beim Öffnen die Kappe zeigen, nicht den Druck“):
     Produktfoto in der gewählten Farbe + Logo der Position in der Stick-/Druckfläche – gleiche Fläche wie im Cap-Designer (capTpl) */
  function colImg(u, c) { return c && /\/print\/eigen\//.test(u || "") && /[?&]f=/.test(u) ? u.replace(/([?&]f=)[^&]*/, "$1" + encodeURIComponent(c)) : u; }
  var CAPIT = {};
  function capItemMock(x, px) {
    var k = x.fileId + "|" + JSON.stringify(x.sel || {}) + "|" + px; if (CAPIT[k]) return CAPIT[k];
    return (CAPIT[k] = api("/print/api/product?key=" + encodeURIComponent(x.product), null, "GET").then(function (j) {
      var p = (j && (j.product || j)) || {}, cc = (x.sel || {}).color || (p.defaults && p.defaults.color), T = p.capTpl, base = colImg(imgOk(p.img) ? p.img : x.img, cc);
      var r = T && T.r && T.c && T.c.indexOf(cc) > -1 ? ((x.sel || {}).stick === "druck" && T.rd && T.rd.vorne) || T.r.vorne : null, bg = r ? base.replace(/([?&]f=)[^&]*/, "$1" + encodeURIComponent(cc + "-tpl-vorne")) : base;
      var ld = function (u) { return new Promise(function (res, rej) { var im = new Image(); im.crossOrigin = "anonymous"; im.onload = function () { res(im); }; im.onerror = rej; im.src = u; }); };
      return Promise.all([ld(bg), r ? pdfImgs("/print/api/file/" + encodeURIComponent(x.fileId) + "?t=" + encodeURIComponent(x.fileToken) + "&pdf=1", { pages: 1, transparent: true, px: Math.max(600, px) }).then(function (a) { return a[0] ? ld(a[0]) : null; }) : null]).then(function (q) {
        var b = q[0], lg = q[1], s = Math.min(1, px / b.naturalWidth), cv = document.createElement("canvas"); cv.width = Math.round(b.naturalWidth * s); cv.height = Math.round(b.naturalHeight * s);
        var g = cv.getContext("2d"); g.drawImage(b, 0, 0, cv.width, cv.height);
        if (lg && r) { var W = r[2] * cv.width, H = r[3] * cv.height, f = Math.min(W / lg.naturalWidth, H / lg.naturalHeight), w = lg.naturalWidth * f, h = lg.naturalHeight * f; g.drawImage(lg, r[0] * cv.width + (W - w) / 2, r[1] * cv.height + (H - h) / 2, w, h); }
        return cv.toDataURL("image/jpeg", px > 600 ? 0.9 : 0.8); });
    }).catch(function (e) { delete CAPIT[k]; throw e; }));
  }
  function cartTexDesigner(x) {   // Position im Shirt-Designer öffnen: Logos je Position (Seite der Logo-PDF in Druckflächengröße) landen 1:1 im Designer
    toast("Shirt-Designer wird geladen …");
    texItem(x).then(function (t) { return pdfImgs(t.url, { pages: t.pos.length, transparent: true, px: 2400 }).then(function (imgs) {
      cartStudio(x); var wait = 0, go = function () { if (!S.prod || S.prod.key !== x.product || !S.textile) { if (wait++ < 60) return setTimeout(go, 100); return; }
        S.textile = JSON.parse(JSON.stringify(x.textile)); S.logos = {}; render(); var im = {}; t.pos.forEach(function (q, i) { if (imgs[i]) im[q.slug] = imgs[i]; }); openTexDesigner(im); };
      setTimeout(go, 150); }); }).catch(function () { toast("Shirt-Designer konnte nicht geöffnet werden", true); });
  }
  /* Cap-Designer (Simon 07.12.2026): gleicher Designer wie für Shirts – Text, Logo, Formen, QR – auf dem echten Cap-Foto je Position, nur Printful-Garnfarben, Stickregeln im Check */
  function capWhoBox() {
    return '<div class="ps-hibox" id="psHibox" role="group" aria-label="Wie entsteht dein Stickmotiv?"><b class="ps-hibox-t">Wie entsteht dein Motiv?</b><div class="ps-hibox-o">' +
      '<button type="button" class="ps-hibox-b" data-act="upwho:self"><span class="ic" aria-hidden="true">🧢</span><b>Selbst gestalten oder Logo hochladen · gratis</b><span>Im Cap-Designer gestalten oder dein fertiges Logo hochladen – Position und Größe bestimmst du selbst, mit Vorschau auf der Cap.</span></button>' +
      '<button type="button" class="ps-hibox-b pro" data-act="upwho:graphic"><span class="ic" aria-hidden="true">✎</span><b>Datenaufbereitung durch uns · +' + eur(CAP_GRAPHIC) + '</b><span>Lade dein Logo, eine Skizze oder ein Foto hoch und schreib uns deine Wünsche. Wir machen daraus die fertige Stickdatei und schicken sie dir vor der Produktion zur Freigabe.</span></button></div></div>';
  }
  function capDesignBox(pos) {
    var pv = S.mode === "design" && S.file && S.previews && S.previews.length ? '<div class="ps-thumbs">' + S.previews.map(function (src, i) { return '<figure><img src="' + esc(src) + '" alt=""><figcaption>' + esc((pos[i] || {}).title || "") + "</figcaption></figure>"; }).join("") + '</div><p class="pd-muted ps-texpv">Stickvorschau zur Visualisierung – vor der Produktion wird dein Design fürs Sticken digitalisiert, feine Details werden vereinfacht.</p>' : "";
    return '<div class="ps-texd"><button type="button" class="ps-btn primary" data-act="capdesign">🧢 ' + (S.capDesign ? "Cap-Design bearbeiten" : "Im Cap-Designer gestalten") + '</button><span class="pd-muted">Kein fertiges Logo? Text, Logo, Formen und Symbole direkt auf der Cap ' + (S.sel && S.sel.stick === "druck" ? "in allen Farben" : "in Garnfarben") + ' gestalten – gratis' + (pos.length > 1 ? ", für alle gewählten Positionen" : "") + ".</span></div>" + pv +
      (S.mode === "design" && S.file ? '<p class="ps-help"><button type="button" class="ps-link" data-act="capupload">Stattdessen ein fertiges Logo hochladen</button></p>' : '<p class="pd-muted" style="margin:10px 0 4px">… oder dein fertiges Logo hochladen:</p>');
  }
  function openCapDesigner() {
    var pos = logoPositions(), p = S.prod; if (!pos.length) return; toast("Cap-Designer wird geladen …");
    var cc = S.sel.color || (p.defaults && p.defaults.color), cpr = (p.props || []).filter(function (x) { return x.slug === "color"; })[0], co = cpr && cpr.options.filter(function (o) { return o.slug === cc; })[0];
    var all = [{ slug: "area", title: "Vorne", area: pos[0].area }].concat(Object.keys(p.capPos || {}).map(function (k) { var x = p.capPos[k]; return { slug: k, title: x.title, area: [x.aw, x.ah] }; }));
    var photoOf = function (slug) { var c2 = S.sel.color || cc, ims = galImgs(p), views = (p.capViews || {})[c2] || [], ps = (p.capPos || {})[slug], tv = capTplView(p, c2, slug); if (tv) return tv;
      if (!ps) return { src: ims[0], cx: p.mock.cx, cy: p.mock.cy, w: p.mock.w }; if (views.indexOf(ps.view) < 0) return null; return { src: ims[0].replace(/([?&]f=)[^&]*/, "$1" + encodeURIComponent(c2 + "-" + ps.view)), cx: ps.cx, cy: ps.cy, w: ps.w }; };
    loadDesigner().then(function (D) {
      var tt = document.getElementById("psToast"); if (tt && /wird geladen/.test(tt.textContent)) tt.className = "ps-toast";
      var dz = S.capDesign && S.capDesign.pages && S.capDesign.pages.length === pos.length && S.capDesign.key === pos.map(function (x) { return x.slug; }).join(",") ? S.capDesign : null;
      return D.open({ product: p, sel: S.sel, labels: [], copies: S.copies, urgency: S.urgency, size: { w: pos[0].area[0], h: pos[0].area[1] }, bleed: 0, safe: 0, sides: pos.length, fonts: S.cat.fonts, design: dz,
        textile: { pages: pos.map(function (x) { return { slug: x.slug, title: x.title, area: x.area }; }), all: all, color: (co && co.color) || "#222222", colorName: co ? co.name : "", methodName: S.sel.stick === "druck" ? "Druck vollfarbig" : S.sel.stick === "3d" ? "3D-Stick" : "Stick", kind: "cap",
          photoOf: photoOf, threads: S.sel.stick === "druck" ? undefined : p.threads || [], rules: S.sel.stick === "druck" ? {} : p.stickRules || {}, puff: S.sel.stick === "3d" },
        texPrice: "",
        onTexPositions: function (slugs) { (p.props || []).forEach(function (pr) { var m = { hinten: "cap_back", links: "cap_left", rechts: "cap_right" }[pr.slug]; if (m) S.sel[pr.slug] = slugs.indexOf(m) > -1 ? "ja" : "nein"; }); S.logos = {}; S.file = null; S.capDesign = null; loadPrice(); },
        onDone: function (file, previews, design) { S.file = file; S.logos = {}; S.previews = previews; design.key = (design.slugs || pos.map(function (x) { return x.slug; })).join(","); S.capDesign = design; S.mode = "design"; render(); toast(file.blocked ? "Bitte die markierten Punkte prüfen." : "Stickdatei aus deinem Design erstellt ✓"); },
        onClose: function (design) { if (design) { design.key = (design.slugs || pos.map(function (x) { return x.slug; })).join(","); S.capDesign = design; } render(); } });
    }).catch(function (e) { toast(e.message || "Designer konnte nicht geladen werden", true); });
  }
  function openTexDesigner(images) {
    var pos = logoPositions(); if (!pos.length) { toast("Bitte zuerst eine Druckposition wählen", true); return; }
    toast("Shirt-Designer wird geladen …");
    var c = texColor(), m = (S.prod.methods || []).filter(function (x) { return x.key === S.textile.method; })[0] || {}, k = (S.prod.title || "").toLowerCase();
    loadDesigner().then(function (D) {
      var tt = document.getElementById("psToast"); if (tt && /wird geladen/.test(tt.textContent)) tt.className = "ps-toast";
      var dz = S.texDesign && S.texDesign.pages && S.texDesign.pages.length === pos.length && S.texDesign.key === pos.map(function (x) { return x.slug; }).join(",") ? S.texDesign : null;
      return D.open({ product: S.prod, sel: S.sel, labels: [], copies: totalCopies(), urgency: S.urgency, size: { w: pos[0].area[0], h: pos[0].area[1] }, bleed: 0, safe: 0, sides: pos.length, fonts: S.cat.fonts, design: dz, texImages: images || null,
        textile: { pages: pos.map(function (x) { return { slug: x.slug, title: x.title, area: x.area }; }), all: S.prod.positions.filter(function (x) { return texPosM(x.slug).length > 0; }).map(function (x) { return { slug: x.slug, title: x.title, area: x.area }; }), color: c.hex, colorName: c.name, methodName: texMethodText(), kind: texGarm() },
        textileSel: S.textile, texSide: texSide,
        texPrice: texPriceText(),
        onTexPositions: function (slugs) { S.textile.positions = S.prod.positions.map(function (x) { return x.slug; }).filter(function (x) { return slugs.indexOf(x) > -1; }); texFixPm(); S.logos = {}; S.file = null; S.texDesign = null; loadPrice(); },   // Positionen im Designer an-/abgewählt → neuer Preis
        onDone: function (file, previews, design, meta) { S.file = file; S.logos = {}; S.previews = previews; design.key = (design.slugs || pos.map(function (x) { return x.slug; })).join(","); S.texDesign = design; S.texMeta = meta; S.mode = "design"; render(); toast(file.blocked ? "Bitte die markierten Punkte prüfen." : "Logo-PDF aus deinem Design erstellt ✓"); },
        onClose: function (design) { if (design) { design.key = (design.slugs || pos.map(function (x) { return x.slug; })).join(","); S.texDesign = design; } render(); } });
    }).catch(function (e) { toast(e.message || "Designer konnte nicht geladen werden", true); });
  }
  /* Oben gebundener Wire-O-Wandkalender, beidseitig (Simon 12.12.2026, Print.com-Datenblatt): gerade Seiten außer der letzten müssen 180° gedreht sein.
     Kunde wählt: aufrecht angelegt → wir drehen automatisch (Standard) · schon gedreht → bleibt so. Eigene Gestaltung im Designer ist immer aufrecht. */
  function flipNeed() { return !!(S.prod && S.prod.flipEven) && !/^\s*(4\/0|einseitig)/i.test(labelOf("printtype") || ""); }
  function flipHtml(f) {
    if (!flipNeed() || !f || f.kind === "design" || f.noFile || f.needFile) return "";
    var v = f.flip === "done" ? "done" : "auto", b = function (k, t) { return '<button type="button" class="ps-btn' + (v === k ? " primary" : "") + '" data-act="flip:' + k + '" aria-pressed="' + (v === k) + '" style="margin:4px 6px 0 0">' + t + "</button>"; };
    return '<div class="ps-qual ok" style="margin-top:10px"><i aria-hidden="true"></i><div><b>Rückseiten deines Kalenders</b><span>Der Kalender wird nach oben umgeblättert. Damit die Rückseiten (gerade Seiten) beim Aufhängen nicht auf dem Kopf stehen, müssen sie in der Druckdatei um 180° gedreht sein – außer der letzten Seite. Wie hast du deine PDF angelegt?</span><div>' +
      b("auto", "Alle Seiten aufrecht – bitte für mich drehen") + b("done", "Rückseiten sind schon gedreht") + "</div></div></div>";
  }
  // Qualitäts-Ampel aus den Prüfergebnissen
  function qualHtml(f) { return qualHtml0(f) + flipHtml(f); }
  function qualHtml0(f) {
    var c = f.checks || [], e = c.filter(function (x) { return x.level === "error"; }).length, w = c.filter(function (x) { return x.level === "warn"; }).length + ((f.edgeWarn || []).length); if (f.edgeErr) e++;
    var st = e ? ["bad", "Bitte korrigieren", "Die Datei kann so nicht gedruckt werden – siehe rote Punkte."] : w ? ["warn", "Druckbar – mit Hinweisen", "Bitte die gelben Hinweise prüfen. Unsicher? Wähle beim Hochladen oder an der Kasse den Profi-Datencheck."] : ["ok", "Druckfertig", "Format, Beschnitt und Auflösung passen."];
    // Fehler in der Datei → mit einem Klick „für mich richten lassen“ (Profi-Datencheck): Simon richtet die Datei vor dem Druck (Simon 17.11.2026, Kundin am Handy gescheitert)
    if (S.upWho === "pro") return '<div class="ps-qual ok"><i aria-hidden="true"></i><div><b>Profi-Datencheck gewählt</b><span>Wir prüfen deine Datei persönlich und richten sie vor dem Druck ein – du kannst einfach weiter bestellen.' + (e || w ? " Die Hinweise unten erledigen wir für dich." : "") + '</span><div style="margin-top:8px"><button type="button" class="ps-link" data-act="upwho:self">Doch selbst einrichten</button></div></div></div>';
    if (e && f.blocked && S.fixByUs) st =["warn", "Wir richten deine Datei", "Profi-Datencheck (+" + eur(PRO_CHECK) + ") ist gewählt: Wir bringen die Datei vor dem Druck in Ordnung und melden uns, falls etwas unklar ist. Du kannst einfach weiter bestellen."];
    var fix = e && f.blocked ? (S.fixByUs ? '<button type="button" class="ps-link" data-act="fixbyus:0">Doch selbst korrigieren</button>' : '<button type="button" class="ps-btn primary ps-fixbtn" data-act="fixbyus:1">Für mich richten lassen · Profi-Datencheck +' + eur(PRO_CHECK) + "</button>") : "";
    return '<div class="ps-qual ' + st[0] + '"><i aria-hidden="true"></i><div><b>' + st[1] + "</b><span>" + st[2] + "</span>" + (fix ? '<div style="margin-top:8px">' + fix + "</div>" : "") + "</div></div>";
  }
  function blk(f) { return !!(f && f.blocked && !S.fixByUs && S.upWho !== "pro" && S.upWho !== "graphic"); }   // gesperrt, außer der Kunde lässt die Datei von uns richten
  // Vorschau der Druckdatei (pdf.js) mit Beschnitt, Endformat und Sicherheitsabstand + Randanalyse (Inhalte zu nah am Rand, fehlender Beschnitt)
  var PDFJS = null, PFV = {};
  /* Simon 23.11.2026 (Aquarena, 66-MB-Datei): Studio lud dieselbe PDF bis zu 7× parallel (Vorschau, 3D, Randmessung, Seitenbilder) – jetzt einmal laden, geteilt nutzen */
  var PDOC = {}, PDOCK = [];
  function pdfDoc(url) {
    if (PDOC[url]) return PDOC[url];
    PDOCK.push(url); if (PDOCK.length > 8) delete PDOC[PDOCK.shift()];
    PDOC[url] = pdfjs().then(function (L) { return L.getDocument({ url: url, withCredentials: true }).promise; }).catch(function (e) { delete PDOC[url]; throw e; });
    return PDOC[url];
  }
  function pdfjs() { if (PDFJS) return PDFJS; PDFJS = new Promise(function (res, rej) { var sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"; sc.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; res(window.pdfjsLib); }; sc.onerror = function () { PDFJS = null; rej(new Error("pdf.js")); }; document.head.appendChild(sc); }); return PDFJS; }
  // Tiefenprüfung je Seite: effektive Bildauflösung (Platzierung aus dem Inhaltsstrom) und nicht eingebettete Schriften
  function pdfDeep(pg) {
    var O = window.pdfjsLib.OPS; return pg.getOperatorList().then(function (ol) {
      var ctm = [1, 0, 0, 1, 0, 0], st = [], list = [], fonts = {}, byId = {};
      var mul = function (m, c) { return [m[0] * c[0] + m[1] * c[2], m[0] * c[1] + m[1] * c[3], m[2] * c[0] + m[3] * c[2], m[2] * c[1] + m[3] * c[3], m[4] * c[0] + m[5] * c[2] + c[4], m[4] * c[1] + m[5] * c[3] + c[5]]; };
      for (var i = 0; i < ol.fnArray.length; i++) { var fn = ol.fnArray[i], a = ol.argsArray[i];
        if (fn === O.save) st.push(ctm.slice()); else if (fn === O.restore) ctm = st.pop() || [1, 0, 0, 1, 0, 0]; else if (fn === O.transform) ctm = mul(a, ctm);
        else if (fn === O.paintImageXObject || fn === O.paintInlineImageXObject || fn === O.paintJpegXObject) { var im = null; try { im = typeof a[0] === "string" ? (pg.objs.has(a[0]) ? pg.objs.get(a[0]) : pg.commonObjs.has(a[0]) ? pg.commonObjs.get(a[0]) : null) : a[0]; } catch (e) {}
          var wpt = Math.hypot(ctm[0], ctm[1]), hpt = Math.hypot(ctm[2], ctm[3]); if (im && im.width && wpt > 14 && hpt > 14) { var dpi = Math.round(Math.min(im.width / (wpt / 72), im.height / (hpt / 72)));
            /* Lage auf der Seite (mm ab links oben) für „Auflösung je Bild“ (Simon 11.12.2026) */
            var xs = [ctm[4], ctm[0] + ctm[4], ctm[2] + ctm[4], ctm[0] + ctm[2] + ctm[4]], ys = [ctm[5], ctm[1] + ctm[5], ctm[3] + ctm[5], ctm[1] + ctm[3] + ctm[5]], vw = pg.view || [0, 0, 0, 0], k25 = 25.4 / 72, r1 = function (v) { return Math.round(v * 10) / 10; };
            var e = { dpi: dpi, w: im.width, h: im.height, mm: [r1(wpt * k25), r1(hpt * k25)], box: [r1((Math.min.apply(null, xs) - vw[0]) * k25), r1((vw[3] - Math.max.apply(null, ys)) * k25), r1((Math.max.apply(null, xs) - Math.min.apply(null, xs)) * k25), r1((Math.max.apply(null, ys) - Math.min.apply(null, ys)) * k25)] };
            /* dasselbe Bild mehrfach gezeichnet (z. B. vergrößert im ergänzten Beschnitt): zählt die beste Platzierung – sonst falsche „30 dpi“-Warnung */
            if (typeof a[0] === "string") { if (!byId[a[0]] || byId[a[0]].dpi < dpi) byId[a[0]] = e; } else list.push(e); } }
        else if (fn === O.setFont) { try { var f = pg.commonObjs.get(a[0]); if (f && f.missingFile) fonts[String(f.name || "").replace(/^[A-Z]{6}\+/, "")] = 1; } catch (e) {} } }
      Object.keys(byId).forEach(function (k) { list.push(byId[k]); });
      return { imgs: list.map(function (x) { return x.dpi; }), list: list, fonts: Object.keys(fonts) };
    });
  }
  /* Schnitt-/Beschnittmarken erkennen (Wunsch Simon 03.11.2026): je Ecke kurze, dünne, gerade Linie (waagrecht oder senkrecht, 2–15 mm lang,
     höchstens ~0,6 mm dick), die frei auf hellem Grund steht – Rahmenlinien und Motive laufen weiter und zählen nicht. Ergebnis: Anzahl Ecken mit Marke */
  function cropMarks(data, W, H, pxmm) {
    var lum = function (xx, yy) { var o = (yy * W + xx) * 4; return (data[o] * 3 + data[o + 1] * 6 + data[o + 2]) / 10; };
    var R = Math.max(8, Math.min(Math.round(16 * pxmm), Math.round(Math.min(W, H) * 0.3))), minL = 1.2 * pxmm, maxL = 15 * pxmm, th = Math.max(2, Math.round(0.7 * pxmm)), gap = Math.max(2, Math.round(0.8 * pxmm));
    var dark = function (v) { return v < 170; }, light = function (v) { return v > 225; };
    // Linie entlang einer Achse: lauf(i) liefert Helligkeit an Position i der Linie, quer(i, d) die Helligkeit d Pixel daneben
    // längster Lauf, der vor dem Ende des Eckbereichs aufhört (Rahmenlinien laufen weiter → zählen nicht)
    var line = function (len, at, beside) { var best = 0, run = 0; for (var i = 0; i < len; i++) { if (dark(at(i)) && light(beside(i, -gap - th)) && light(beside(i, gap + th))) run++; else { if (run > best) best = run; run = 0; } } return best; };
    var corner = function (cx, cy, sx, sy) {   // (cx,cy) = Eckpunkt, sx/sy = Richtung ins Bild
      var hits = 0, k, xx, yy;
      for (k = 0; k < R && !(hits & 1); k++) { yy = cy + sy * k; if (yy < th + gap || yy >= H - th - gap) continue;   // waagrechte Linie in Zeile yy
        var L = line(R, function (i) { return lum(cx + sx * i, yy); }, function (i, d) { var y2 = yy + d; return y2 < 0 || y2 >= H ? 255 : lum(cx + sx * i, y2); });
        if (L >= minL && L <= maxL) hits |= 1; }
      for (k = 0; k < R && !(hits & 2); k++) { xx = cx + sx * k; if (xx < th + gap || xx >= W - th - gap) continue;   // senkrechte Linie in Spalte xx
        var L2 = line(R, function (i) { return lum(xx, cy + sy * i); }, function (i, d) { var x2 = xx + d; return x2 < 0 || x2 >= W ? 255 : lum(x2, cy + sy * i); });
        if (L2 >= minL && L2 <= maxL) hits |= 2; }
      return hits; };
    var cs = [corner(0, 0, 1, 1), corner(W - 1, 0, -1, 1), corner(0, H - 1, 1, -1), corner(W - 1, H - 1, -1, -1)];
    return cs.filter(function (h) { return h === 3; }).length + (cs.filter(function (h) { return h; }).length >= 3 ? 1 : 0);
  }
  /* ── Studio (Simon 12.11.2026): nach jedem Upload bzw. jeder Gestaltung das Studio im Vollbild statt der alten Vorschau – alle Seiten groß mit
     Druckrändern, rechts Datei, Anpassen (Einpassen/Füllen/Drehen/Größe), Beschnitt, Seiten ersetzen/umsortieren, Prüfungen → „In den Warenkorb“.
     Aus dem Warenkorb öffnet „Im Studio bearbeiten“ dieselbe Position wieder (ersetzt sie beim erneuten Hinzufügen). */
  /* Umschlag als eigene Datei (Notizblock mit Deckblatt, Simon 12.11.2026) – gleiche Regel wie am Server (coverSpec): Umschlag bedruckt, keine Seitenzahl.
     Notizblock: Format = Endformat + Rücken (Blattzahl/Papier laut Datenblatt) + 15 mm Lasche hinten. Für Laien: Feld mit genauem Format + Skizze. */
  var SPINE_MM = { 80: { 100: 12, 50: 6, 25: 4, 10: 1 }, 90: { 100: 13, 50: 7, 25: 5, 10: 2 } };
  function coverNeed() {
    var hp = function (sl) { return S.prod.props.some(function (pr) { return pr.slug === sl; }); };
    if (!S.prod || isLogo() || !hp("printtype_cover") || !hp("cover_material") || pagesNeeded()) return null;
    var sl = Object.assign({}, S.prod.fixed || {}, S.sel), pt = String(sl.printtype_cover || ""); if (!pt || /^0+$/.test(pt)) return null;   // feste Werte (nur eine Option) stehen nicht in S.sel
    if (sl.cover_material && /none|self/i.test(String(sl.cover_material))) return null;
    var sz = sizeOf(), out = { sides: /^\d\d/.test(pt) && pt[1] !== "0" ? 2 : 1, size: null, spine: null, edge: null };
    if (sz && /blocknote/i.test(S.prod.key)) { var sh = parseInt(String(sl.sheets_per_block || ""), 10), g = /90gr/.test(String(sl.material || "")) ? 90 : 80, sp = (SPINE_MM[g] || {})[sh];
      if (sp != null) { out.spine = sp; out.edge = /left|links/i.test(String(sl.binding_edge || "")) ? "left" : "top"; out.size = out.edge === "top" ? { w: sz.w, h: sz.h + sp + 15 } : { w: sz.w + sp + 15, h: sz.h }; } }
    return out;
  }
  function coverCardHtml(cv) {
    if (!cv) return ""; var c = S.cover, b = S.prod.bleed || 0, fmt = cv.size ? cv.size.w + " × " + cv.size.h + " mm" + (b ? " (mit Beschnitt " + (cv.size.w + 2 * b) + " × " + (cv.size.h + 2 * b) + " mm)" : "") : "laut Vorlage";
    var how = cv.size ? (cv.edge === "top" ? "Von oben nach unten: 15 mm Lasche (wird hinten angeklebt) · " + cv.spine + " mm Rücken · darunter die Vorderseite des Deckblatts." : "Von links nach rechts: 15 mm Lasche (wird hinten angeklebt) · " + cv.spine + " mm Rücken · daneben die Vorderseite des Deckblatts.") : "Bitte die Druckvorlage unter „Druckdaten & Vorlagen“ verwenden.";
    var sk = cv.size ? '<svg class="ps-cov-sk" viewBox="0 0 120 ' + (cv.edge === "top" ? 170 : 120) + '" aria-hidden="true">' + (cv.edge === "top"
      ? '<rect x="20" y="4" width="80" height="14" fill="#e9ecf2" stroke="#8a93a6"/><text x="60" y="14" font-size="7" text-anchor="middle" fill="#5a6274">Lasche 15 mm</text><rect x="20" y="18" width="80" height="8" fill="#ffe2b8" stroke="#8a93a6"/><text x="60" y="24.5" font-size="6" text-anchor="middle" fill="#7a5a20">Rücken</text><rect x="20" y="26" width="80" height="138" fill="#fff" stroke="#8a93a6"/><text x="60" y="98" font-size="9" text-anchor="middle" fill="#2b3140">Vorderseite</text>'
      : '<rect x="4" y="4" width="14" height="112" fill="#e9ecf2" stroke="#8a93a6"/><rect x="18" y="4" width="8" height="112" fill="#ffe2b8" stroke="#8a93a6"/><rect x="26" y="4" width="90" height="112" fill="#fff" stroke="#8a93a6"/><text x="71" y="62" font-size="9" text-anchor="middle" fill="#2b3140">Vorderseite</text>') + "</svg>" : "";
    var st = c ? (c.blocked ? '<p class="ps-err">Die Umschlag-Datei hat Fehler – bitte eine andere hochladen.</p>' : (c.checks || []).some(function (x) { return x.level === "warn"; }) ? '<p class="pd-muted">Hinweise: ' + esc((c.checks || []).filter(function (x) { return x.level === "warn"; }).map(function (x) { return x.text; }).slice(0, 2).join(" ")) + "</p>" : '<p class="ps-ok-t">✓ Umschlag passt</p>') : "";
    return '<div class="ps-cov' + (c ? " ok" : "") + '"><div class="ps-cov-h"><b>Umschlag (Deckblatt)</b><small>' + (cv.sides === 2 ? "außen und innen bedruckt – PDF mit 2 Seiten" : "außen bedruckt – PDF mit 1 Seite") + "</small></div>" +
      '<div class="ps-cov-b">' + sk + '<div><p><b>Format: ' + esc(fmt) + "</b></p><p class=\"pd-muted\">" + esc(how) + "</p>" +
      (c ? '<p class="ps-cov-f">📄 ' + esc(c.name || "Umschlag") + ' · <a class="ps-link" target="_blank" rel="noopener" href="' + esc(fileUrl(c)) + '">ansehen</a> · <label class="ps-link">ersetzen<input type="file" id="psCover" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" hidden></label></p>' + st
        : '<label class="ps-drop small" data-cover="1"><input type="file" id="psCover" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"><b>Umschlag-Datei hochladen</b><small>PDF (empfohlen), JPG oder PNG · Datei hierher ziehen oder klicken</small></label>') +
      "</div></div></div>";
  }
  function uploadCover(f) {
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) { toast("Bitte PDF, JPG oder PNG hochladen.", true); return; }
    var x = upXhr(); x.open("POST", "/print/api/upload"); x.setRequestHeader("X-Print-Shop", "1"); x.setRequestHeader("Content-Type", "application/octet-stream");
    x.setRequestHeader("X-File-Name", encodeURIComponent(f.name)); x.setRequestHeader("X-Print-Config", encodeURIComponent(JSON.stringify(Object.assign(cfgOf(), { cover: true })))); upPop("up", 0, f.name);
    x.upload.onprogress = function (ev) { if (ev.lengthComputable) upPop(ev.loaded >= ev.total ? "check" : "up", Math.round(ev.loaded / ev.total * 100), f.name); };
    x.onload = function () { upPop("close"); var j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} if (!j.ok) { toast(j.error || "Upload fehlgeschlagen", true); return; }
      S.cover = j; render(); toast(j.blocked ? "Bitte die Umschlag-Datei korrigieren." : "Umschlag geprüft ✓", !!j.blocked); };
    x.onerror = function () { upPop("close"); toast("Upload fehlgeschlagen – bitte erneut versuchen.", true); };
    x.send(f);
  }
  // Warenkorb-Position im Studio geöffnet: hat sich Datei, Ausführung oder Menge geändert? (sonst „Fertig“ statt „Änderung übernehmen“)
  function cartChanged(f) { var ce = S.cartEdit && S.cart.filter(function (x) { return x.id === S.cartEdit; })[0]; if (!ce) return true;
    var sel0 = ce.sel || {}; return (f && f.fileId) !== ce.fileId || +ce.copies !== +S.copies || Object.keys(sel0).some(function (k) { return String(sel0[k]) !== String((S.sel || {})[k]); }) || (ce.custom && ce.custom.w && isCustom() && (+ce.custom.w !== +S.custom.w || +ce.custom.h !== +S.custom.h)); }
  /* Schritt zurück / vor im Studio (Simon 19.11.2026): jede neue Dateiversion (Anpassen, Farben erweitern, Seite ersetzen …) legt die vorige auf einen Stapel, max. 10.
     Die alten Versionen bleiben auf dem Server gültig (eigene fileId + token), zurück/vor tauscht nur S.file. Andere Datei / keine Datei = Stapel leer. */
  function fileTrack() {
    var h = S.fh || (S.fh = { u: [], r: [], cur: null, curF: null, skip: false }), id = S.file && S.file.fileId;
    if (!id) { h.u = []; h.r = []; h.cur = null; h.curF = null; h.skip = false; return; }
    if (h.cur && h.cur !== id && !h.skip) { h.u.push(h.curF); if (h.u.length > 10) h.u.shift(); h.r = []; }
    h.skip = false; h.cur = id; h.curF = S.file;
  }
  /* Profi-Datencheck gewählt (Simon 19.11.2026): nach dem Hochladen kein Studio – direkt weiter wie „In den Warenkorb“ (gleiche Prüfungen: Preis, Umschlag, weitere Motive) */
  function proToCart(n) {
    if (S.upWho !== "pro" || !S.file || S.step !== 3 || isLogo()) return;
    if ((!S.price || S.priceBusy || S.file.rebinding) && (n || 0) < 20) { setTimeout(function () { proToCart((n || 0) + 1); }, 500); return; }
    var bt = document.createElement("button"); bt.type = "button"; bt.hidden = true; bt.setAttribute("data-act", "next3"); root.appendChild(bt); bt.click(); if (bt.parentNode) bt.parentNode.removeChild(bt);
    if (S.step === 4) toast("Im Warenkorb ✓ – wir prüfen deine Datei persönlich vor dem Druck");
  }
  function fileStep(back) {
    var h = S.fh; if (!h || !S.file) return; var from = back ? h.u : h.r, to = back ? h.r : h.u; if (!from.length) return;
    to.push(S.file); if (to.length > 10) to.shift(); S.file = from.pop(); h.skip = true; S.previews = null; S.fileOrig = null; render(); pollPreflight();
    toast(back ? "Schritt zurück" : "Schritt vor");
  }
  function undoHtml() {
    var h = S.fh || { u: [], r: [] }; if (!h.u.length && !h.r.length) return "";   /* erst zeigen, wenn es etwas zurückzunehmen gibt */
    var sv = function (d) { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
    return '<div class="ps-undo" role="group" aria-label="Schritte"><button type="button" class="ps-btn small" data-act="fundo"' + (h.u.length ? "" : " disabled") + ' title="Schritt zurück" aria-label="Schritt zurück">' + sv('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>') + '</button><button type="button" class="ps-btn small" data-act="fredo"' + (h.r.length ? "" : " disabled") + ' title="Schritt vor" aria-label="Schritt vor">' + sv('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>') + "</button></div>";
  }
  /* Studio kundenfreundlicher (Simon 03.12.2026): oben in der Seitenleiste in 3 Schritten, was zu tun ist – mit Zustand der Prüfung */
  function stuGuide(f, go) {
    var c = f.checks || [], e = c.filter(function (x) { return x.level === "error"; }).length + (f.edgeErr ? 1 : 0), w = c.filter(function (x) { return x.level === "warn"; }).length + (f.edgeWarn || []).length;
    var fixed = S.fixByUs || S.upWho === "pro", cta = /data-act="next3"/.test(go) ? (S.mot.n > 1 && motOk() ? "„Weiter“ zum nächsten Motiv" : S.cartEdit ? "Änderung übernehmen" : "„In den Warenkorb“ klicken") : /fixbyus/.test(go) ? "Fehler korrigieren oder Profi-Datencheck buchen" : "Umschlag hochladen";
    var st = function (cls, n, t, d) { return '<li class="' + cls + '"><i>' + n + "</i><span><b>" + t + "</b>" + (d ? "<small>" + d + "</small>" : "") + "</span></li>"; };
    return '<ol class="ps-stu-guide" aria-label="So geht es weiter">' +
      st("done", "1", "Vorschau prüfen", "Die Vorschau zeigt jede Seite so, wie sie gedruckt wird.") +
      (e && !fixed ? st("bad", "2", "Rote Punkte korrigieren", "Siehe Liste unten – oder Profi-Datencheck buchen.") : w && !fixed ? st("warn", "2", "Gelbe Hinweise lesen", "Druckbar – bitte nur kurz ansehen (Liste unten).") : st("done", "2", fixed ? "Wir prüfen deine Datei" : "Keine Probleme gefunden", fixed ? "Profi-Datencheck ist gewählt." : "Format, Beschnitt und Auflösung passen.")) +
      st("next", "3", cta, "") + "</ol>";
  }
  function studioHtml(f, mtabs, sum, spec, top, shown, rest) {
    var co = S.ctype === "company", pr = S.price, mot = S.mot.n > 1 && motOk(), key = f.fileId + (S.pfvOff ? ":0" : ":1");
    var price = pr && (pr.gross || pr.net) ? '<span class="ps-stu-pr"><b>' + eur(co ? pr.net : pr.gross) + "</b><small>" + (co ? "exkl. USt" : "inkl. USt") + "</small></span>" : "";
    var cvN = coverNeed(), cvMiss = cvN && !(S.cover && !S.cover.blocked);
    var qtyChip = S.copies ? '<em class="ps-stu-qty" title="Anzahl = so viele Stück werden gedruckt">' + (U() === "m" ? "Länge " : "Anzahl ") + (+S.copies).toLocaleString(NLOC) + "\u00a0" + U() + (mot ? " · " + S.mot.n + " Motive" : "") + "</em>" : "";
    var go = cvMiss && !blk(f) ? '<span class="ps-stu-blk">Bitte noch den Umschlag hochladen</span>' : !blk(f) ? '<button type="button" class="ps-btn primary" data-act="next3">' + (mot ? "Weiter" : S.cartEdit ? (cartChanged(f) ? "Änderung übernehmen" : "Fertig") : f.edgeErr ? "Trotzdem in den Warenkorb" : "In den Warenkorb") + " →</button>" : '<button type="button" class="ps-btn primary" data-act="fixbyus:1" title="Profi-Datencheck: wir prüfen und richten die Datei vor dem Druck">Profi-Datencheck buchen (+' + eur(PRO_CHECK) + ")</button>";
    return '<div class="ps-stu" role="dialog" aria-modal="true" aria-label="Studio">' +
      '<header class="ps-stu-top"><div class="ps-stu-brand"><b>STUDIO</b>' + qtyChip + '<span>' + esc(sum) + (spec ? " · " + esc(spec) : "") + '</span></div>' +
      '<div class="ps-stu-act">' + undoHtml() + price + (S.cartEdit ? '<button type="button" class="ps-btn" data-act="stucancel">Abbrechen</button>' : "") + '<button type="button" class="ps-btn" data-go="2">← Ausführung</button>'  + go + "</div></header>" +
      '<div class="ps-stu-body"><div class="ps-stu-mid"><p class="ps-stu-help">' + (blk(f) ? "<b>Bitte die rot markierten Punkte korrigieren – oder den Profi-Datencheck buchen.</b> " : f.blocked ? "<b>Wir richten deine Datei vor dem Druck.</b> " : "<b>So sieht dein Druck aus.</b> ") + 'Texte und Logos <span class="g">innerhalb der grünen Linie</span> halten. Die <span class="r">rote Fläche</span> wird abgeschnitten – Hintergründe bis ganz an den Rand ziehen.</p>' +
      '<div class="ps-stu-view' + (S.stuView && can3d() ? " v3" : "") + '">' + (can3d() ? '<div class="ps-pfv-bg" role="group" aria-label="Ansicht"><button type="button" data-act="stuview:0" aria-pressed="' + !S.stuView + '">Druckansicht</button><button type="button" data-act="stuview:1" aria-pressed="' + !!S.stuView + '">3D-Vorschau' + (S.price && S.price.folds ? " – auf- und zuklappen" : " – drehen") + "</button></div>" : "") +
        ('<label class="ps-cb sm ps-stu-edg" title="Grüne, rote und violette Hilfslinien ein- oder ausblenden"><input type="checkbox" id="psStuEdges"' + (S.pfvOff ? "" : " checked") + '><span>Hilfslinien zeigen</span></label>' +
        '<div class="ps-pfv-bg ps-stu-bgt" role="group" aria-label="Hintergrund der Vorschau" title="Transparent zeigt freie (nicht bedruckte) Flächen kariert"><button type="button" data-act="pfvbg:0" aria-pressed="' + !S.pfvBg + '">Weiß</button><button type="button" data-act="pfvbg:1" aria-pressed="' + !!S.pfvBg + '">Transparent</button></div>') + "</div>" +
      '<main class="ps-stu-pages' + (S.pfvBg ? " tr" : "") + '" id="psStuPages" data-key="' + esc(key) + '"><div class="ps-stu-load"><span class="ps-spin"></span> Seiten werden geladen …</div></main></div>' +
      '<aside class="ps-stu-side">' + mtabs + stuGuide(f, go) +
        '<div class="ps-upv-file"><span class="ic">' + (f.kind === "design" ? "✎" : "PDF") + '</span><div><b>' + (f.kind === "design" ? "Deine Gestaltung" : esc(f.name)) + '</b><small>' + (f.pages ? f.pages + " Seite" + (f.pages === 1 ? "" : "n") : "") + (f.bytes ? (f.pages ? " · " : "") + (f.bytes / 1048576).toFixed(1).replace(".", ",") + " MB" : "") + '</small></div><div class="act">' +
        (f.kind === "design" ? '<button type="button" class="ps-link" data-act="editdesign">Bearbeiten</button>' : "") + '<a class="ps-link" target="_blank" rel="noopener" href="' + esc(fileUrl(f)) + '">PDF</a><button type="button" class="ps-link" data-act="clearfile">Andere Datei</button></div></div>' +
        qualHtml(f) +
        '<div id="psTplW"></div><div class="ps-upv-chk" id="psStuChk">' + checksHtml(shown) + (rest.length ? '<details><summary>Alle Prüfungen anzeigen (' + top.length + ")</summary>" + checksHtml(rest) + "</details>" : "") + '<div id="psPfvW"></div></div>' +
        coverCardHtml(cvN) + bleedFixHtml(f) + backHtml(f) + adjHtml(f) +
        (f.preflight && f.preflight.status === "PROCESSING" ? '<p class="pd-muted"><span class="ps-spin"></span> Die Datei wird zusätzlich geprüft …</p>' : "") + reqHtml(false) +
        '<ul class="ps-pfv-l"><li><i class="b"></i>Beschnitt – wird abgeschnitten</li><li><i class="t"></i>Endformat – hier wird geschnitten</li><li><i class="s"></i>Sicherheitsabstand – Texte &amp; Logos innerhalb halten</li>' + (S.price && S.price.folds ? '<li><i class="f"></i>Falzlinie</li>' : "") + (cassetteMm(f.size || sizeOf()) ? '<li><i class="k"></i>Kassette unten – ca. ' + cassetteMm(f.size || sizeOf()) + " mm nicht sichtbar, nur Hintergrund</li>" : "") + "</ul>" +
        '<div hidden><div class="ps-pfv" id="psPfv" data-fid="' + esc(f.fileId) + '"><div class="ps-pfv-c"></div></div></div>' +
      "</aside></div></div>";
  }
  var STU = {};
  /* Seitenbeschriftung (Simon 12.11.2026): Sets/Kartensets ohne Bindung = je Seite ein Motiv → „Motiv 1 vorne / hinten“ statt „Seite 1 / 2“;
     Broschüren, Bücher, Kalender (mit Bindung) bleiben bei Seitenzahlen; beidseitige Einzelprodukte Vorder-/Rückseite */
  /* Broschüren geheftet/Klebebindung/Wire-O, Magazine, Bücher, Kalender, Blöcke: immer Seitenzahlen – Print.com liefert bei geheftet keine „Bindung“-Option,
     dort stand fälschlich „Motiv 1 vorne / hinten“ (Simon 26.11.2026) → zusätzlich an Produkt (Schlüssel/Titel) bzw. eigenem Umschlag erkennen */
  function setLike() { if (!pagesNeeded()) return false; var p = S.prod;
    if (/magazin|brosch|booklet|book|buch|kalender|calendar|stapled|bound|wire|notebook|notizbuch|block|heft|katalog|catalog|zeitung|newspaper/i.test((p.key || "") + " " + (p.title || ""))) return false;
    return !p.props.some(function (pr) { return (/bind|wire|staple|heft|cover_material|loop_stitch|squarefold/i.test(pr.slug)) && !/binder-filler/i.test(pr.slug); }); }
  function pgLabel(i, n) {
    if (n === 2 && sides() === 2 && !pagesNeeded()) return sideNames()[i];
    if (setLike()) return sides() === 2 ? "Motiv " + (Math.floor(i / 2) + 1) + (i % 2 ? " hinten" : " vorne") : "Motiv " + (i + 1);
    return "Seite " + (i + 1);
  }
  function stuLabel(i, n) { return pgLabel(i, n); }
  /* Offizielle Druckvorlage im Studio (22.12.2026): Baustein print/template-overlay.js, derselbe wie im Cockpit */
  var tplLib = null;
  function tplLoad() { var p = S.prod; if (!p || isLogo()) return Promise.resolve([]);
    if (!tplLib) tplLib = window.PSTPL ? Promise.resolve() : new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "/print/template-overlay.js?v=" + (window.PRINT_V || "1"); s.onload = res; s.onerror = function () { tplLib = null; rej(new Error("Vorlage")); }; document.head.appendChild(s); });
    var c = { sel: S.sel, copies: S.copies }; if (isCustom()) c.custom = S.custom;
    return tplLib.then(function () { return window.PSTPL.load({ product: p.key, c: c, pdfjs: pdfjs }); }).catch(function () { return []; }); }
  function tplHtml(l, strict) { l = l.filter(Boolean); if (!l.length) return ""; var ORD = { error: 0, warn: 1, ok: 2 }, r = l.slice().sort(function (a, b) { return ORD[a.lv] - ORD[b.lv]; })[0], ok = l.some(function (x) { return x.lv === "ok"; });
    var dbl = S.file && (S.file.checks || []).some(function (c) { return /offiziellen Druckvorlage/.test(c.text || ""); });   /* steht schon in der Prüfung vom Hochladen */
    if (r.lv === "error" && !strict) return "";   /* bekanntes Format: das prüft der Shop selbst – Abweichungen zur Vorlage sieht nur das Cockpit */
    if (r.lv === "warn" && !strict) dbl = true;
    return (dbl ? "" : '<ul class="ps-checks"><li class="' + r.lv + '"><span>' + esc(r.t) + "</span> <span>" + esc(r.mm) + "</span></li></ul>") + (ok || r.lv === "warn" ? '<ul class="ps-pfv-l"><li><i class="vp"></i>Schnitt laut Vorlage</li><li><i class="vo"></i>Falz laut Vorlage</li><li><i class="vg"></i>Sicherheitsbereich laut Vorlage</li></ul>' : ""); }
  function tplShow(h) { var el = document.getElementById("psTplW"); if (el) el.innerHTML = h || ""; }
  function studioPaint() {
    var box = document.getElementById("psStuPages"); if (!box || !S.file) return; var f = S.file, key = box.getAttribute("data-key");
    if (S.stuView && can3d()) { studio3d(box, f); return; }
    if (STU[key] && STU[key].html) { box.innerHTML = STU[key].html; tplShow(STU[key].tpl); return; }
    if (STU[key]) { if (STU[key].figs.length) box.innerHTML = STU[key].figs.join(""); return; }   // läuft schon – fertige Seiten zeigen, der Rest folgt
    var trim = f.size || sizeOf(), bleed = f.bleed != null ? f.bleed : (S.prod.bleed || 0), safe = safeOf(), off = !!S.pfvOff, job = STU[key] = { figs: [] };
    /* 22.12.2026: Produkte ohne festes Rechteck-Format (Sitzwürfel, Boxen …) blieben hier leer – jetzt mit den Linien der offiziellen Druckvorlage */
    var noTrim = !trim; if (noTrim) trim = { w: 0, h: 0 };
    var tplP = Promise.race([tplLoad(), new Promise(function (r) { setTimeout(function () { r([]); }, 9000); })]), tplRes = [];
    var rnd = shapeNow(), fo = S.price && S.price.folds;
    var show = function () { var b = document.getElementById("psStuPages"); if (b && S.stuView && b.querySelector(".ps-stu-3d")) return; /* 3D-Vorschau offen: nicht überschreiben */ if (b && b.getAttribute("data-key") === key) b.innerHTML = job.figs.join("") + (job.html ? "" : '<div class="ps-stu-load"><span class="ps-spin"></span> weitere Seiten werden geladen …</div>'); };
    var q3 = can3d() ? { fid: f.fileId, pv: [], b: [], mmW: [], asp: 0, doc: null } : null;   /* saubere Seitenbilder (ohne Linien) für die 3D-Vorschau – ohne zweites Laden der Datei */
    /* Simon 23.11.2026: Druckansicht einmal zeichnen und als Seitenbilder am Server merken – danach sofort (große Canva-PDFs brauchten pro Seite bis 20 s) */
    var pgUrl = "/print/api/file/" + encodeURIComponent(f.fileId) + "/pages?t=" + encodeURIComponent(f.token), saveImgs = [];
    var srcP = fetch(pgUrl, { credentials: "same-origin", headers: { "X-Print-Shop": "1" } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (pj) {
      if (pj && pj.ok && Array.isArray(pj.pages) && pj.pages.length) return { n: pj.pages.length, cached: true, page: function (idx) { var p = pj.pages[idx]; return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { var cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext("2d").drawImage(im, 0, 0); res({ wmm: +p.wmm, hmm: +p.hmm, cv: cv }); }; im.onerror = rej; im.src = p.img; }); } };
      return pvWait(f).then(function () { return pdfDoc(pvUrl(f)); }).then(function (doc) { if (q3) q3.doc = doc; return { n: Math.min(doc.numPages, 60), page: function (idx) { return doc.getPage(idx + 1).then(function (pg) {
        var v0 = pg.getViewport({ scale: 1 }), sc = Math.min(3, 900 / v0.width), vp = pg.getViewport({ scale: sc }), cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp, background: "rgba(0,0,0,0)" }).promise.then(function () { var wmm = v0.width / 72 * 25.4, hmm = v0.height / 72 * 25.4;
          try { var cw = document.createElement("canvas"); cw.width = cv.width; cw.height = cv.height; var xw = cw.getContext("2d"); xw.fillStyle = "#fff"; xw.fillRect(0, 0, cw.width, cw.height); xw.drawImage(cv, 0, 0); saveImgs[idx] = { wmm: wmm, hmm: hmm, img: cw.toDataURL("image/jpeg", 0.85) }; } catch (e) {}
          return { wmm: wmm, hmm: hmm, cv: cv }; }); }); } }; });
    });
    job.p = srcP.then(function (src) {
      var n = src.n, i = 0;
      var step = function () { if (i >= n) return Promise.resolve(); var idx = i++; return src.page(idx).then(function (pg) {
        var wmm = pg.wmm, hmm = pg.hmm, b = Math.abs(wmm - (trim.w + 2 * bleed)) < 2 || Math.abs(wmm - (trim.h + 2 * bleed)) < 2 ? bleed : 0;
        // Seite größer/kleiner, aber gleiches Seitenverhältnis wie Endformat + Beschnitt → der Server skaliert sie passend: Linien im Druckmaß einzeichnen
        var tw = trim.w + 2 * bleed, th = trim.h + 2 * bleed, mmW = wmm;
        if (noTrim) b = 0; else if (!b && bleed) { if (Math.abs(wmm / hmm - tw / th) < 0.012) { b = bleed; mmW = tw; } else if (Math.abs(wmm / hmm - th / tw) < 0.012) { b = bleed; mmW = th; } }
        var cv = pg.cv;
        return tplP.then(function (tpls) {
          var hit = tpls.length ? window.PSTPL.choose(tpls, idx, n, wmm, hmm) : null; if (tpls.length && !(hit && hit.back)) tplRes.push(window.PSTPL.info(tpls, hit, wmm, hmm));
          var x = cv.getContext("2d"), W = cv.width, H = cv.height, pxmm = W / mmW, bp = b * pxmm, sp = (b + safe) * pxmm;
          if (q3 && idx < 2) { try { var c3 = Math.round(bp), cc = document.createElement("canvas"); cc.width = Math.max(1, W - 2 * c3); cc.height = Math.max(1, H - 2 * c3); var x3 = cc.getContext("2d"); x3.fillStyle = "#fff"; x3.fillRect(0, 0, cc.width, cc.height); x3.drawImage(cv, -c3, -c3);
            q3.pv[idx] = cc.toDataURL("image/jpeg", 0.86); q3.b[idx] = b; q3.mmW[idx] = mmW; if (!idx) q3.asp = cc.width / cc.height; if (q3.pv[0]) S3Q = q3; } catch (e3) {} }
          if (!off && rnd) shapeEdges(x, W, H, bp, sp, rnd, 2, [8, 5]);
          else if (!off && !noTrim) { x.save(); x.fillStyle = "rgba(255,59,48,.28)"; if (bp > 0) { x.fillRect(0, 0, W, bp); x.fillRect(0, H - bp, W, bp); x.fillRect(0, bp, bp, H - 2 * bp); x.fillRect(W - bp, bp, bp, H - 2 * bp); }
            x.lineWidth = 2; x.strokeStyle = "#ff3b30"; if (bp > 0) x.strokeRect(bp, bp, W - 2 * bp, H - 2 * bp); else x.strokeRect(1, 1, W - 2, H - 2);
            x.strokeStyle = "#30d158"; x.setLineDash([8, 5]); x.strokeRect(sp, sp, W - 2 * sp, H - 2 * sp);
            /* Roll-up: Kassette unten als eigene Zone (Simon 11.12.2026: fehlte in der Druckansicht – nur die versteckte Randanalyse hatte sie) */
            var casS = cassetteMm(trim); if (casS && H > W) hiddenZone(x, W, H, bp, pxmm, casS);
            if (fo && trim.w === (S.price.size || {}).w) { x.strokeStyle = "#bf5af2"; x.lineWidth = 2; x.setLineDash([10, 6]);
              fo.x.forEach(function (fx) { var X = bp + (idx % 2 ? trim.w - fx : fx) * pxmm; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); });
              fo.y.forEach(function (fy) { var Y = bp + fy * pxmm; x.beginPath(); x.moveTo(0, Y); x.lineTo(W, Y); x.stroke(); });
              foldTags(x, fo, trim, idx % 2, pxmm, bp, Math.max(12, Math.round(W / 62))); }
            x.restore(); }
          if (!off && hit && hit.page) window.PSTPL.draw(x, W, wmm, hit);   /* offizielle Druckvorlage darüber – gleicher Baustein wie im Cockpit-Studio */
          job.figs.push('<figure class="ps-stu-pg" id="psStuPg' + (idx + 1) + '"><img src="' + cv.toDataURL("image/png") + '" alt="' + esc(stuLabel(idx, n)) + '"><figcaption><b>' + esc(stuLabel(idx, n)) + "</b></figcaption></figure>");
          show(); }); }).then(step); };
      return step().then(function () { if (!src.cached && n && saveImgs.filter(Boolean).length === n) api(pgUrl, { pages: saveImgs }).catch(function () {}); });
    }).then(function () { job.html = job.figs.join(""); job.tpl = tplHtml(tplRes, noTrim); tplShow(job.tpl); show(); if (q3) setTimeout(need3d, 900); })
      .catch(function () { delete STU[key]; var b3 = document.getElementById("psStuPages"); if (b3 && !(S.stuView && b3.querySelector(".ps-stu-3d"))) b3.innerHTML = '<p class="pd-muted">Vorschau gerade nicht möglich – <a class="ps-link" target="_blank" rel="noopener" href="' + esc(fileUrl(f)) + '">PDF ansehen</a>.</p>'; });
  }
  var rbSeq = 0;
  function fileRebind() { var f = S.file, my = ++rbSeq; if (!f) return; S.file = Object.assign({}, f, { rebinding: true });
    clearTimeout(fileRebind.t); fileRebind.t = setTimeout(function () {
      api("/print/api/file/rebind", { fileId: f.fileId, token: f.token, config: cfgOf() }).then(function (j) { if (my !== rbSeq) return;
        if (!j || !j.ok) { S.file = null; S.previews = null; toast((j && j.error) || "Ausführung geändert – bitte die Datei erneut hochladen.", true); render(); return; }
        STU = {}; S.file = j; S.previews = null; S.fh = null; render(); toast(j.blocked ? "Ausführung geändert – deine Datei passt so nicht mehr, bitte prüfen" : "Ausführung geändert – deine Datei wurde neu geprüft ✓", !!j.blocked); pollPreflight(); })
        .catch(function () { if (my !== rbSeq) return; S.file = null; render(); toast("Ausführung geändert – bitte die Datei erneut hochladen.", true); }); }, 600); }
  // Warenkorb → Studio: Position mit Ausführung und Datei wieder öffnen; erneut „Änderung übernehmen“ ersetzt sie (cartAdd, S.cartEdit)
  function cartStudio(x, step) {
    pickProduct(x.product, function () {
      S.prod.props.forEach(function (pr) { if (x.sel && pr.options.some(function (o) { return o.slug === x.sel[pr.slug]; })) S.sel[pr.slug] = x.sel[pr.slug]; });
      if (+x.copies > 0) S.copies = +x.copies; if (x.urgency) { S.urgency = x.urgency; S.dday = x.wish || ""; } if (x.custom && x.custom.w) S.custom = { w: x.custom.w, h: x.custom.h }; if (x.pm) S.pm = x.pm;
      fixSel(); loadPrice();
      S.file = x.noFile ? noFileObj() : x.needFile ? null : Object.assign({ kind: "upload", name: x.fileName || "Druckdatei", checks: x.checks || [] }, x.fm || {}, { fileId: x.fileId, token: x.fileToken });
      // mehrere Motive (Simon 17.11.2026: Position mit Motiven ließ sich nicht öffnen): Motive samt Dateien und Aufteilung wiederherstellen, Datei-Infos vom Server nachladen
      if (x.motifs && x.motifs.length > 1) {
        S.mot = { n: x.motifs.length, split: x.motifs.map(function (m) { return +m.copies || 0; }), i: 0, files: x.motifs.map(function (m) { return { file: { kind: "upload", name: m.fileName || "Druckdatei", fileId: m.fileId, token: m.fileToken, checks: [] }, previews: null, design: null, mode: "upload" }; }) };
        S.file = S.mot.files[0].file;
        x.motifs.forEach(function (m, i) { if (/^f[a-f0-9]{24}$/.test(m.fileId || "")) api("/print/api/file/" + m.fileId + "?t=" + encodeURIComponent(m.fileToken || ""), null, "GET").then(function (j) {
          var mf = S.mot.files[i]; if (j && j.ok && mf && mf.file && mf.file.fileId === m.fileId) { mf.file = j; if (S.mot.i === i) { S.file = j; S.previews = null; } render(); } }).catch(function () {}); });
      }
      S.cover = x.coverId ? { fileId: x.coverId, token: x.coverToken, name: x.coverName || "Umschlag", kind: "upload", cover: true, checks: [] } : null;
      S.previews = null; S.design = null; S.fileFront = null; S.mode = x.needFile ? "" : "upload"; S.cartEdit = x.id; S.step = step || 3; render(); if (!x.noFile && !x.needFile) pollPreflight();
      // Position ohne gespeicherte Datei-Infos (ältere Warenkörbe, Warenkorb-Links): Seiten, Prüfungen, „Anpassen“ vom Server nachladen
      if (!x.noFile && !x.fm && /^f[a-f0-9]{24}$/.test(x.fileId || "")) api("/print/api/file/" + x.fileId + "?t=" + encodeURIComponent(x.fileToken || ""), null, "GET").then(function (j) {
        if (j && j.ok && S.file && S.file.fileId === x.fileId) { S.file = j; S.previews = null; render(); } }).catch(function () {});
      if (step === 2) toast("Ausführung ändern – danach „Weiter“ und „Änderung übernehmen“, die Position wird ersetzt.");
      try { history.replaceState(null, "", "/print"); } catch (e) {}
    });
  }
  function pfvRender() {
    var box = document.getElementById("psPfv"); if (!box || !S.file) return; var f = S.file, key = f.fileId + (S.pfvOff ? ":0" : ":1"), c = box.querySelector(".ps-pfv-c");
    if (PFV[key]) { c.innerHTML = PFV[key].html; document.getElementById("psPfvW").innerHTML = PFV[key].warn; return; }
    var trim = f.size || sizeOf(), bleed = f.bleed != null ? f.bleed : (S.prod.bleed || 0), safe = safeOf();
    if (!trim) { c.textContent = ""; return; }
    pvWait(f).then(function () { return pdfDoc(pvUrl(f)); }).then(function (doc) {
      var n = Math.min(doc.numPages, 2), jobs = []; for (var i = 1; i <= n; i++) jobs.push(doc.getPage(i));
      return Promise.all(jobs).then(function (pages) { return Promise.all(pages.map(function (pg) {
        var v0 = pg.getViewport({ scale: 1 }), wmm = v0.width / 72 * 25.4, b = Math.abs(wmm - (trim.w + 2 * bleed)) < 2 || Math.abs(wmm - (trim.h + 2 * bleed)) < 2 ? bleed : 0;
        var sc = Math.min(2, 560 / v0.width), vp = pg.getViewport({ scale: sc }), cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp, background: "rgba(0,0,0,0)" }).promise.then(function () { return f.pvk ? {} : pdfDeep(pg).catch(function () { return {}; }); }).then(function (deep) { return { cv: cv, b: b, mmW: wmm, deep: deep }; }); })); });
    }).then(function (res) {
      var warns = [], okNotes = [], edgeFree = [], imgRows = [], out = res.map(function (r, idx) {
        var cv = r.cv, x = cv.getContext("2d"), pxmm = cv.width / r.mmW, bp = r.b * pxmm, sp = (r.b + safe) * pxmm, W = cv.width, H = cv.height;
        // Randanalyse: Pixel zwischen Endformat und Sicherheitslinie, die deutlich vom typischen Randton abweichen
        if (!shapeNow()) try { var wc = document.createElement("canvas"); wc.width = W; wc.height = H; var wx = wc.getContext("2d"); wx.fillStyle = "#fff"; wx.fillRect(0, 0, W, H); wx.drawImage(cv, 0, 0); var data = wx.getImageData(0, 0, W, H).data, lab = res.length > 1 ? pgLabel(idx, res.length) + ": " : "";
          var px = function (xx, yy) { var o = (yy * W + xx) * 4; return [data[o], data[o + 1], data[o + 2]]; };
          var dist = function (a, b2) { return Math.abs(a[0] - b2[0]) + Math.abs(a[1] - b2[1]) + Math.abs(a[2] - b2[2]); };
          var b0 = Math.ceil(bp) + 1, s0 = Math.floor(sp) - 1, hit = 0, sideNames = [];
          // je Seite: Hintergrundton = Pixel direkt an der Endformatlinie (Median), dann jede Zeile/Spalte im Sicherheitsstreifen nach abweichenden Pixeln scannen
          [["links", function (k, d) { return [b0 + d, k]; }, H], ["rechts", function (k, d) { return [W - 1 - b0 - d, k]; }, H], ["oben", function (k, d) { return [k, b0 + d]; }, W], ["unten", function (k, d) { return [k, H - 1 - b0 - d]; }, W]].forEach(function (sd) {
            if (s0 <= b0) return; var ref = [], k, d; for (k = 0; k < sd[2]; k += 7) ref.push(px.apply(null, sd[1](k, 0)));
            var med = [0, 1, 2].map(function (c2) { var a = ref.map(function (p2) { return p2[c2]; }).sort(function (m, n2) { return m - n2; }); return a[a.length >> 1]; });
            // Foto/Verlauf/Muster bis an den Rand (Flammen, Landschaft …): kein einheitlicher Randton → das ist Hintergrund, kein Text am Rand – Seite nicht werten (Simon 17.11.2026: Warnung irreführend)
            var spread = ref.map(function (p2) { return dist(p2, med); }).sort(function (m, n2) { return m - n2; }); if (spread.length && spread[Math.floor(spread.length * 0.6)] > 45) return;
            var rows = 0; for (k = Math.round(sp); k < sd[2] - Math.round(sp); k++) { for (d = 0; d <= s0 - b0; d++) { var q = sd[1](k, d); if (dist(px(q[0], q[1]), med) > 120) { rows++; break; } } }
            if (rows / pxmm > 1.2) { hit++; sideNames.push(sd[0]); } });
          /* Roll-up: unterer Streifen verschwindet in der Kassette – erkennbare Texte/Logos dort melden (Simon 19.11.2026) */
          var cas = cassetteMm(trim); if (cas && H > W) { var zy0 = Math.round(H - bp - cas * pxmm), zy1 = Math.round(H - bp) - 1, xa0 = Math.round(bp + 2), xa1 = Math.round(W - bp - 2), stp = Math.max(1, Math.round(0.3 * pxmm)), rowsT = 0;
            var lum = function (xx, yy) { var o = (yy * W + xx) * 4; return 0.3 * data[o] + 0.59 * data[o + 1] + 0.11 * data[o + 2]; };
            for (var zy = Math.max(0, zy0); zy <= zy1; zy++) { var ed = 0; for (var zx = xa0; zx + stp <= xa1; zx += stp) if (Math.abs(lum(zx, zy) - lum(zx + stp, zy)) > 90) ed++; if (ed >= 6) rowsT++; }
            if (rowsT >= 2) warns.push(lab + "Im unteren Bereich (ca. " + cas + " mm über der Unterkante) sind Texte oder Logos erkennbar – dieser Streifen verschwindet beim Roll-up in der Kassette. Bitte nur Hintergrund dort platzieren und Inhalte weiter nach oben rücken."); }
          var cmk = cropMarks(data, W, H, pxmm);
          if (cmk >= 2) warns.push(lab + "Möglicherweise Schnittmarken an den Ecken – bitte in der Vorschau prüfen. Falls ja: PDF ohne Schnittmarken exportieren (nur mit " + (r.b || S.prod.bleed || 2) + " mm Beschnitt), sonst werden sie mitgedruckt. Falls nein: einfach weitermachen.");
          else if (hit) warns.push(lab + "Inhalte liegen sehr nah am Rand (" + sideNames.join(", ") + ", im Sicherheitsabstand von " + safe + " mm) – Texte und Logos bitte weiter nach innen rücken, sonst können sie angeschnitten werden.");
          /* Hintergrund endet vor dem Ende des Beschnitts (Simon 24.11.2026, Aquarena Spare Ribs: oben/rechts fehlte der Beschnitt) – alle 4 Seiten, zwei Tiefen im Beschnitt.
             Nicht melden, wenn der Kunde die Datei selbst kleiner gemacht hat (Anpassen: eingepasst/verkleinert) – dann gewollt. */
          var selfSmall = f.place && !f.place.orig && (f.place.mode === "fit" || f.place.mode === "auto" || (+f.place.scale || 1) < 0.999);   // „Alle Seiten einpassen“: weißer Rand gewollt
          if (r.b > 0 && !selfSmall) { var wsd = [], whp = function (p2) { return p2[0] > 245 && p2[1] > 245 && p2[2] > 245; }, ib = Math.round(bp) + 2;
            [["links", function (k, dd2) { return [dd2, k]; }, H], ["rechts", function (k, dd2) { return [W - 1 - dd2, k]; }, H], ["oben", function (k, dd2) { return [k, dd2]; }, W], ["unten", function (k, dd2) { return [k, H - 1 - dd2]; }, W]].forEach(function (sd) {
              var wo2 = 0, tot2 = 0; for (var kk = Math.round(sp); kk < sd[2] - sp; kk += 5) { tot2++; var inn = sd[1](kk, ib), iP = px(inn[0], inn[1]); if (whp(iP)) continue;
                var gap = [0.15, 0.6].some(function (fr) { var q = sd[1](kk, Math.max(0, Math.round(bp * fr))); return whp(px(q[0], q[1])); }); if (gap) wo2++; }
              if (tot2 && wo2 / tot2 > 0.3) wsd.push(sd[0]); });
            if (wsd.length) warns.push(lab + "Der Hintergrund reicht nicht bis zum Ende des Beschnitts (" + wsd.join(", ") + ") – nach dem Schneiden kann dort ein weißer Rand bleiben. Hintergrund bitte bis ganz an den Rand der Datei ziehen oder unter „Anpassen“ das Format füllen."); }
          // Weißer Rand im Endformat (Wunsch Simon 06.11.2026: nur bei farbigem Hintergrund mit erkennbarem weißem Rahmen, ganz weiße Seiten sind egal): je Seite Abstand von der Schnittlinie bis zum ersten nicht-weißen Pixel – ist er auf fast allen Zeilen
          // gleich (ein Streifen statt verstreuter Texte auf weißem Grund), ist das ein weißer Rahmen bzw. ein zu klein platziertes Motiv → Hinweis (kein Fehler, kann gewollt sein)
          var wht = function (p2) { return p2[0] > 238 && p2[1] > 238 && p2[2] > 238; }, maxD = Math.round(Math.min(20 * pxmm, Math.min(W, H) / 4)), frm = [], fmm = [];
          [["links", function (k, d) { return [Math.round(bp) + 1 + d, k]; }, H], ["rechts", function (k, d) { return [W - 2 - Math.round(bp) - d, k]; }, H], ["oben", function (k, d) { return [k, Math.round(bp) + 1 + d]; }, W], ["unten", function (k, d) { return [k, H - 2 - Math.round(bp) - d]; }, W]].forEach(function (sd) {
            var ds = [], n0 = 0, k, d; for (k = Math.round(sp + 2 * pxmm); k < sd[2] - Math.round(sp + 2 * pxmm); k += 3) { n0++; for (d = 0; d < maxD; d++) { var q = sd[1](k, d); if (!wht(px(q[0], q[1]))) { var q2 = sd[1](k, Math.min(d + Math.round(2 * pxmm), maxD + Math.round(2 * pxmm))), q3 = sd[1](k, Math.min(d + Math.round(4 * pxmm), maxD + Math.round(4 * pxmm)));
              if (!wht(px(q2[0], q2[1])) && !wht(px(q3[0], q3[1]))) ds.push(d / pxmm); break; } } }   // nur zählen, wenn dahinter eine Fläche beginnt (kein Text, keine Linie) – ganz weiße Seiten lösen nichts aus
            if (!n0 || ds.length / n0 < 0.7) return; ds.sort(function (m, n2) { return m - n2; }); var md = ds[ds.length >> 1], iqr = ds[Math.floor(ds.length * 0.8)] - ds[Math.floor(ds.length * 0.2)];
            if (md >= 0.8 && iqr <= 0.8) { frm.push(sd[0]); fmm.push(md); } });
          if (selfSmall) {}   // selbst eingepasst/verkleinert: weißer Rand ist gewollt (z. B. „Alle Seiten einpassen“, US-Letter → A4)
          else if (frm.length >= 3) warns.push(lab + "Rundum ist ein weißer Rand von ca. " + (Math.round(fmm.reduce(function (a2, v) { return a2 + v; }, 0) / fmm.length * 10) / 10).toString().replace(".", ",") + " mm im Endformat – wird so mitgedruckt. Soll randlos gedruckt werden, Hintergrund bzw. Bild bis in den Beschnitt ziehen" + (r.b ? "." : " (" + (S.prod.bleed || 2) + " mm über den Rand)."));
          else if (frm.length) warns.push(lab + "Weißer Streifen am Rand (" + frm.join(", ") + ", ca. " + (Math.round(Math.max.apply(null, fmm) * 10) / 10).toString().replace(".", ",") + " mm) – das Motiv ist vermutlich verschoben oder zu klein. Bitte prüfen, ob das so gewollt ist.");
          // Ohne Beschnitt, aber das Motiv endet vor dem Rand (Simon 09.11.2026, Julia Schwärzler): äußerster Streifen (~0,6 mm) rundum weiß → kein Beschnitt nötig, keine Warnung
          if (!(r.b > 0)) { var ring = Math.max(2, Math.round(0.6 * pxmm)), nw = 0, tt = 0, ii, dd;
            for (ii = 0; ii < W; ii += 3) for (dd = 0; dd < ring; dd++) { tt += 2; if (!wht(px(ii, dd))) nw++; if (!wht(px(ii, H - 1 - dd))) nw++; }
            for (ii = 0; ii < H; ii += 3) for (dd = 0; dd < ring; dd++) { tt += 2; if (!wht(px(dd, ii))) nw++; if (!wht(px(W - 1 - dd, ii))) nw++; }
            if (tt && nw / tt < 0.005) edgeFree.push(idx); }
        } catch (e) {}
        var dp = r.deep || {}, lab2 = res.length > 1 ? pgLabel(idx, res.length) + ": " : "";   // mehrseitig: „Seite 3“ statt „Rückseite“ (Simon 26.11.2026)
        if (f.original === "jpg" || f.original === "png" || (f.checks || []).some(function (c) { return /Auflösung|dpi/.test(c.text || ""); })) dp.imgs = null;   // Auflösung steht schon in der Server-Prüfung – nicht doppelt/widersprüchlich
        if (dp.imgs && dp.imgs.length) { var lo = Math.min.apply(null, dp.imgs), D0 = +S.prod.dpi || 300, fq = D0 / 300;   // gleiche Grenzen wie die Prüfung am Server: Großformat (Banner, D0 100 dpi) braucht weniger Auflösung – wird aus der Ferne betrachtet
          if (lo < Math.round(150 * fq)) warns.push("!" + lab2 + "Ein Bild hat nur ca. " + lo + " dpi in Druckgröße – wird sichtbar unscharf. Bitte ein größeres Bild verwenden (empfohlen " + D0 + " dpi).");
          else if (lo < Math.round(250 * fq)) warns.push(lab2 + "Ein Bild hat nur ca. " + lo + " dpi in Druckgröße (empfohlen " + D0 + " dpi) – kann leicht unscharf wirken."); else okNotes.push(lab2 + dp.imgs.length + " Bild(er) mit ausreichender Auflösung (ab " + lo + " dpi)."); }
        /* Auflösung je Bild (Simon 11.12.2026): welches Bild ist zu klein? Seite, Größe + Lage (mm ab links oben), Pixel, dpi, Ampel – gleiche Grenzen wie oben;
           auch wenn die Server-Prüfung die niedrigste Auflösung schon nennt (dann fehlt sonst die Zuordnung). Bild-Uploads (JPG/PNG) haben nur ein Bild. */
        if (f.original !== "jpg" && f.original !== "png") { var fqL = (+S.prod.dpi || 300) / 300;
          (dp.list || []).slice().sort(function (a, b3) { return (a.box[1] - b3.box[1]) || (a.box[0] - b3.box[0]); }).forEach(function (im, k) { imgRows.push({ pg: res.length > 1 ? pgLabel(idx, res.length) : "", n: k + 1, im: im, lv: im.dpi < Math.round(150 * fqL) ? "error" : im.dpi < Math.round(250 * fqL) ? "warn" : "ok" }); }); }
        // Standardschriften (Helvetica, Times, Courier, Arial …) hat jede Druckerei – kein Hinweis; Bild-Uploads (JPG/PNG): Auflösung prüft schon der Server
        if (dp.fonts) dp.fonts = dp.fonts.filter(function (fn) { return !/^(Helvetica|Times|Courier|Symbol|ZapfDingbats|Arial|TimesNewRoman|CourierNew)([-,].*)?$/i.test(String(fn).replace(/\s+/g, "")); });
        if (dp.fonts && dp.fonts.length) warns.push(lab2 + "Schrift nicht eingebettet: " + dp.fonts.slice(0, 3).join(", ") + " – beim Export „Schriften einbetten“ aktivieren oder Text in Pfade umwandeln.");
        var rnd = shapeNow();   // runde Aufkleber/Buttons: Schnittlinie als Kreis
        if (!S.pfvOff && rnd) shapeEdges(x, W, H, bp, sp, rnd, 1.5, [6, 4]);
        else if (!S.pfvOff) { x.save(); x.fillStyle = "rgba(255,59,48,.28)"; if (bp > 0) { x.fillRect(0, 0, W, bp); x.fillRect(0, H - bp, W, bp); x.fillRect(0, bp, bp, H - 2 * bp); x.fillRect(W - bp, bp, bp, H - 2 * bp); }
          x.lineWidth = 1.5; x.strokeStyle = "#ff3b30"; x.setLineDash([]); if (bp > 0) x.strokeRect(bp, bp, W - 2 * bp, H - 2 * bp); else x.strokeRect(1, 1, W - 2, H - 2);
          x.strokeStyle = "#30d158"; x.setLineDash([6, 4]); x.strokeRect(sp, sp, W - 2 * sp, H - 2 * sp);
          var cas2 = cassetteMm(trim); if (cas2 && H > W) hiddenZone(x, W, H, bp, pxmm, cas2);   /* jede Seite (beidseitige Roll-ups: auch Rückseite) */
          var fo = S.price && S.price.folds; if (fo && trim.w === (S.price.size || {}).w) { x.strokeStyle = "#bf5af2"; x.lineWidth = 2; x.setLineDash([8, 5]);
            fo.x.forEach(function (fx) { var X = bp + (idx % 2 ? trim.w - fx : fx) * pxmm; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); });
            fo.y.forEach(function (fy) { var Y = bp + fy * pxmm; x.beginPath(); x.moveTo(0, Y); x.lineTo(W, Y); x.stroke(); });
            foldTags(x, fo, trim, idx % 2, pxmm, bp, Math.max(11, Math.round(W / 70))); }
          x.restore(); }
        var sn = res.length > 2 || pagesNeeded() ? pgLabel(idx, res.length) : S.price && S.price.folds ? (idx ? "Innenseite" : "Außenseite") : (idx ? "Rückseite" : "Vorderseite");
        return '<figure><img src="' + cv.toDataURL("image/png") + '" alt="Vorschau ' + sn + '"><figcaption>' + (res.length > 1 ? sn : "Seite 1") + (r.b ? "" : " · ohne Beschnitt") + "</figcaption></figure>"; });
      var html = '<div class="ps-pfv-g">' + out.join("") + "</div>", wh = warns.length ? '<ul class="ps-checks">' + warns.map(function (w) { return '<li class="' + (w[0] === "!" ? "error" : "warn") + '">' + esc(w.replace(/^!/, "")) + "</li>"; }).join("") + "</ul>" : '<ul class="ps-checks"><li class="ok">Randanalyse: keine Inhalte zu nah am Rand gefunden.</li></ul>';
      if (res.length && edgeFree.length === res.length && res.every(function (r) { return !(r.b > 0); }) && (f.checks || []).some(function (c) { return /keinen Beschnitt|ohne Beschnitt/.test(c.text || ""); })) {
        f.bleedOk = true; f.checks = (f.checks || []).filter(function (c) { return !/keinen Beschnitt|ohne Beschnitt/.test(c.text || ""); }).concat([{ level: "ok", text: "Kein Beschnitt nötig – dein Motiv hat rundum einen weißen Rand." }]);
        setTimeout(function () { if (S.file === f) render(); }, 0); }
      if (okNotes.length) wh += '<ul class="ps-checks">' + okNotes.map(function (w) { return '<li class="ok">' + esc(w) + "</li>"; }).join("") + "</ul>";
      if (imgRows.length > 1 || imgRows.some(function (q) { return q.lv !== "ok"; })) { var fm1 = function (v) { return String(v).replace(".", ","); };
        wh += '<details class="ps-imgl"' + (imgRows.some(function (q) { return q.lv !== "ok"; }) ? " open" : "") + '><summary>Auflösung je Bild (' + imgRows.length + ")</summary><ul class=\"ps-checks\">" + imgRows.map(function (q) { var im = q.im;
          return '<li class="' + q.lv + '"><b>' + esc((q.pg ? q.pg + " · " : "") + "Bild " + q.n) + ": " + im.dpi + " dpi</b> – " + fm1(im.mm[0]) + " × " + fm1(im.mm[1]) + " mm groß, " + fm1(im.box[0]) + " mm von links / " + fm1(im.box[1]) + " mm von oben · " + im.w + " × " + im.h + " Pixel</li>"; }).join("") + "</ul></details>"; }
      PFV[key] = { html: html, warn: wh }; var b2 = document.getElementById("psPfv"); if (b2 && b2.getAttribute("data-fid") === f.fileId) { b2.querySelector(".ps-pfv-c").innerHTML = html; document.getElementById("psPfvW").innerHTML = wh; }
      if (warns.length && S.file === f) { f.edgeWarn = warns; f.edgeErr = warns.some(function (w) { return w[0] === "!"; }); var qb = document.querySelector(".ps-qual"); if (qb && !/bad/.test(qb.className)) { qb.className = "ps-qual " + (f.edgeErr ? "bad" : "warn"); qb.innerHTML = '<i aria-hidden="true"></i><div><b>' + (f.edgeErr ? "Bitte korrigieren" : "Druckbar – mit Hinweisen") + "</b><span>Die automatische Prüfung hat etwas gefunden – siehe Hinweise unten." + (f.edgeErr ? " So würde der Druck sichtbar schlechter aussehen." : "") + " Unsicher? Wähle beim Hochladen oder an der Kasse den Profi-Datencheck.</span></div>"; }
        if (f.edgeErr && !S.cartEdit && !(S.mot.n > 1)) document.querySelectorAll('.ps-stu [data-act="next3"]').forEach(function (bt) { if (!/Trotzdem/.test(bt.textContent)) bt.textContent = "Trotzdem in den Warenkorb →"; }); }
    }).catch(function () { var b3 = document.getElementById("psPfv"); if (b3) b3.querySelector(".ps-pfv-c").innerHTML = '<p class="pd-muted">Vorschau gerade nicht möglich – bitte „PDF ansehen“ nutzen.</p>'; });
  }
  // Kein Beschnitt in der PDF → automatisch ergänzen lassen (Ränder spiegeln oder Motiv minimal vergrößern), jederzeit rückgängig
  /* Roll-up: Höhe des Streifens, der in der Kassette verschwindet (Druckhöhe minus sichtbare Höhe aus der Print.com-Größe, z. B. banner_85_x_200 bei 850 × 2060 mm = 60 mm; sonst ca. 60 mm)
     – gleiche Regel wie am Server (print-shop.js hiddenZoneOf: Vorlage, Cockpit-Studio, Profi-Datencheck); auch allgemeine Print.com-Roll-ups, sobald die Größe eine Differenz zeigt (Simon 11.12.2026) */
  function cassetteMm(trim) { var p = S.prod; if (!p || p.imprint || !trim || !(trim.h > 0)) return 0; var cur = p.key === "rollups"; if (!cur && !/roll.?ups?|roller.?banners?/i.test(String(p.sku || "") + " " + String(p.key || ""))) return 0;
    var m = /(\d+)_x_(\d+)/.exec(String((S.sel || {}).size || "")), vis = m ? +m[2] * 10 : 0, hid = vis ? Math.round(trim.h - vis) : 0; return hid > 0 && hid < 300 ? hid : cur ? 60 : 0; }
  /* Kassette als eigene Zone: grau schraffiert über die Endformat-Breite + Beschriftung – gleich wie im Cockpit-Studio (zprint.js prdHidden) */
  function hiddenZone(x, W, H, bp, pxmm, mm) { if (!(mm > 0)) return; var hz = mm * pxmm, x0 = bp > 0 ? bp : 0, y1 = H - x0, y0 = y1 - hz, w = W - 2 * x0; if (hz < 2 || w < 4) return;
    x.save(); x.setLineDash([]); x.beginPath(); x.rect(x0, y0, w, hz); x.clip(); x.fillStyle = "rgba(60,60,67,.30)"; x.fillRect(x0, y0, w, hz);
    x.strokeStyle = "rgba(60,60,67,.55)"; x.lineWidth = Math.max(1, W / 500); var st = Math.max(6, W / 60); x.beginPath(); for (var s = -hz; s < w + hz; s += st) { x.moveTo(x0 + s, y1); x.lineTo(x0 + s + hz, y0); } x.stroke();
    var fz = Math.max(10, Math.min(hz * 0.42, W / 26)); x.font = "600 " + fz + "px -apple-system,Segoe UI,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; var t = "Kassette – nicht sichtbar (ca. " + String(mm).replace(".", ",") + " mm)";
    if (x.measureText(t).width > w - 8) t = "nicht sichtbar · " + String(mm).replace(".", ",") + " mm"; var tw = x.measureText(t).width + fz; x.fillStyle = "rgba(28,28,30,.78)"; x.fillRect(W / 2 - tw / 2, y0 + hz / 2 - fz * 0.75, tw, fz * 1.5); x.fillStyle = "#fff"; x.fillText(t, W / 2, y0 + hz / 2); x.restore();
    x.save(); x.strokeStyle = "rgba(60,60,67,.9)"; x.lineWidth = Math.max(1.5, W / 400); x.setLineDash([Math.max(5, W / 100), Math.max(3, W / 160)]); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x0 + w, y0); x.stroke(); x.restore(); }
  function bleedFixHtml(f) {
    if (S.fileOrig && S.fileOrig.next === f.fileId) return '<div class="ps-bfix ok"><b>✓ Beschnitt ergänzt</b><span>' + (f.bleedMode === "zoom" ? "Motiv minimal vergrößert." : "Randfarben nach außen erweitert – dein Motiv bleibt unverändert.") + ' Kontrolliere die Vorschau unten.</span><button type="button" class="ps-link" data-act="bleedundo">Rückgängig</button></div>';
    // beim Hochladen automatisch gespiegelt → jederzeit wieder ausschaltbar (Simon 18.11.2026)
    if (f.kind === "upload" && f.bleedFix) return '<div class="ps-bfix ok"><b>✓ Beschnitt ergänzt</b><span>' + (f.bleedFix === "zoom" ? "Motiv minimal vergrößert." : "Randfarben " + (f.bleed ? String(f.bleed).replace(".", ",") + " mm " : "") + "nach außen erweitert – dein Motiv bleibt unverändert.") + ' Kontrolliere die Vorschau unten.</span><button type="button" class="ps-link" data-act="nobleed">' + (f.bleedFix === "zoom" ? "Rückgängig" : "Farben erweitern rückgängig") + '</button></div>';
    if (f.kind !== "upload" || !(f.checks || []).some(function (c) { return c.level !== "ok" && /keinen Beschnitt/.test(c.text || ""); })) return "";   // „hatte keinen Beschnitt – automatisch ergänzt“ (ok) zählt nicht
    return '<div class="ps-bfix"><b>Kein Beschnitt in deiner Datei?</b><span>Wir können ihn automatisch ergänzen – so bleibt nach dem Schneiden kein weißer Rand stehen. Du siehst danach sofort die Vorschau und kannst es rückgängig machen.</span><ul class="ps-bfix-i"><li><b>Farben erweitern:</b> die Farben am Rand werden nach außen verlängert – dein Motiv bleibt gleich groß und unverändert.</li><li><b>Motiv leicht vergrößern:</b> das Motiv wird minimal größer gezogen, bis es den Beschnitt füllt – Inhalte ganz am Rand werden etwas angeschnitten.</li></ul><div class="btns"><button type="button" class="ps-btn small primary" data-act="bleedfix:mirror">Farben erweitern (empfohlen)</button><button type="button" class="ps-btn small" data-act="bleedfix:zoom">Motiv leicht vergrößern</button></div></div>';
  }
  // ── Anpassen: Upload ganz einpassen / Format füllen, drehen, Größe – der Server setzt die Datei vom Original aus neu (exakte Größe inkl. Beschnitt) ──
  /* Umbau Simon 17.11.2026 („Anpassen muss logischer werden“): zwei klare Arten (Randlos füllen / Ganz zeigen), der angezeigte Zustand entspricht der Datei
     (unveränderte Datei = keine Art gedrückt), „Zurücksetzen“ führt zum Stand vor dem ersten Anpassen zurück (auch Drehung), freie Flächen weiß/gespiegelt
     immer wählbar, wenn es welche gibt; wo Anpassen nicht geht, steht warum */
  // Anpassen je Seite (Simon 17.11.2026: „Seite 2 verschieben hat Seite 1 mitverschoben“): 0 = alle Seiten, 1, 2 … = nur diese Seite
  function adjPg(f) { var n = +(f && f.pages) || 1; return n > 1 ? Math.min(n, Math.max(0, S.adjPg == null ? 0 : +S.adjPg)) : 0; }
  function pagePl(pl, n) { var b = Object.assign({}, pl || {}), own = n && b.pages ? b.pages[String(n)] : null; delete b.pages; return own ? Object.assign(b, own) : b; }
  function adjHtml(f) {
    if (!f) return "";
    var hot = (f.checks || []).some(function (c) { return c.level === "error" && /passt nicht zum gewählten Format/.test(c.text || ""); });
    if (!f.adj) return hot && f.kind === "upload" ? '<div class="ps-adj hot" id="psAdj"><b>Format passt nicht</b><p class="pd-muted small">' + ((+f.pages || 1) > 2 ? "Bei mehrseitigen Dateien kann das Format hier nicht automatisch angepasst werden. Bitte die PDF im oben angegebenen Format neu exportieren – oder an der Kasse den Profi-Datencheck wählen, dann melden wir uns." : "Diese Datei kann hier nicht automatisch angepasst werden. Bitte im angegebenen Format neu exportieren oder die Datei erneut hochladen.") + "</p></div>" : "";
    var np = +f.pages || 1, pg = adjPg(f), pl = f.place ? pagePl(f.place, pg) : null, mode = pl ? pl.mode : "", rot = pl ? (((+pl.rotate || 0) % 360) + 360) % 360 : 0, sc = Math.round(((pl && pl.scale) || 1) * 100), gaps = !!pl && (mode === "fit" || sc < 100);
    var canReset = S.adjOrig && S.adjOrig.src === f.src && S.adjOrig.file.fileId !== f.fileId;
    var b = function (act, lab, on, tip) { return '<button type="button" class="ps-btn small' + (on ? " on" : "") + '" data-act="adj:' + act + '"' + (tip ? ' title="' + tip + '"' : "") + (on != null ? ' aria-pressed="' + !!on + '"' : "") + ">" + lab + "</button>"; };
    var now = !pl ? "deine Datei, unverändert" : (mode === "auto" ? "alle Seiten eingepasst" : mode === "fit" ? "ganz sichtbar" : "randlos gefüllt") + (sc !== 100 ? " · " + sc + " %" : "") + (rot ? " · " + rot + "° gedreht" : "") + (gaps ? (pl.bg === "white" ? " · freie Flächen weiß" : " · freie Flächen mit Randfarben gefüllt") : "");
    // Am Handy zugeklappt (Simon 17.11.2026: zu viele Knöpfe für Laien) – ein Tipp öffnet „Anpassen“
    var narrow = false; try { narrow = window.matchMedia("(max-width: 760px)").matches; } catch (e) {}
    var calm = !hot && !f.edgeErr && !(f.edgeWarn || []).length && !(f.checks || []).some(function (c) { return c.level !== "ok" && /Rand|Format|Beschnitt|abgeschnitten/i.test(c.text || ""); });
    if (!narrow && calm && !S.adjOpen && !S.fixByUs) return '<div class="ps-adj" id="psAdj"><button type="button" class="ps-btn small" data-act="adjopen" style="width:100%;justify-content:space-between;display:flex"><span><b>Bild anpassen</b> · Größe, Ausschnitt, Drehen</span><span aria-hidden="true">▾</span></button></div>';
    if (narrow && !S.adjOpen && !S.fixByUs) return '<div class="ps-adj' + (hot ? " hot" : "") + '" id="psAdj"><button type="button" class="ps-btn small" data-act="adjopen" style="width:100%;justify-content:space-between;display:flex"><span><b>' + (hot ? "Format selbst anpassen" : "Anpassen") + "</b> · " + esc(now) + "</span><span aria-hidden=\"true\">▾</span></button></div>";
    if (narrow && S.fixByUs && !S.adjOpen) return "";
    /* Mehrseitige Dateien (Broschüren, Kalender, Blöcke …): ein Klick passt alle Seiten ans Format an (Simon 26.11.2026) – je Seite: fast gleiches
       Seitenverhältnis → aufs Format inkl. Beschnitt füllen, sonst ganz einpassen mit weißem Rand. Seitenwahl ab 9 Seiten als Auswahlliste statt Knopfreihe. */
    var multi = np > 2 || (np > 1 && !!pagesNeeded()), auto = '';
    if (multi) auto = '<div class="ps-adj-all' + (hot ? " hot" : "") + '"><button type="button" class="ps-btn' + (mode === "auto" ? " on" : " primary") + '" data-act="adj:auto" aria-pressed="' + (mode === "auto") + '">' + (mode === "auto" ? "✓ Alle " + np + " Seiten eingepasst" : "Alle " + np + " Seiten einpassen") + '</button>' +
      '<p class="pd-muted small">Für Dateien, die etwas größer oder kleiner sind als das Format (z. B. A5, US-Letter oder 230 × 320 mm statt A4): Jede Seite wird proportional angepasst – passt das Seitenverhältnis fast, füllt sie das Format bis in den Beschnitt (am Rand werden ca. ' + String(S.prod.bleed || 3).replace(".", ",") + ' mm abgeschnitten), sonst wird sie ganz eingepasst und der Rest bleibt weiß. Texte am Rand bitte in der Vorschau kontrollieren.' + (canReset ? " Mit „Zurücksetzen“ kommst du zu deiner Datei 1:1 zurück." : "") + "</p></div>";
    var pgSel = np > 1 ? '<div class="row" role="group" aria-label="Gilt für"><span class="pd-muted small">Gilt für:</span>' + (np > 8 ? '<select class="ps-adj-pg" data-adjpg aria-label="Seite wählen">' + [0].concat(Array.from({ length: np }, function (_, k) { return k + 1; })).map(function (n) { return '<option value="' + n + '"' + (pg === n ? " selected" : "") + ">" + (n ? "Seite " + n : "Alle Seiten") + "</option>"; }).join("") + "</select>"
      : [0].concat(Array.from({ length: np }, function (_, k) { return k + 1; })).map(function (n) { return '<button type="button" class="ps-btn small' + (pg === n ? " on" : "") + '" data-act="adjpg:' + n + '" aria-pressed="' + (pg === n) + '">' + (n ? "Seite " + n : "Alle Seiten") + "</button>"; }).join("")) + "</div>" : "";
    return '<div class="ps-adj' + (hot ? " hot" : "") + '" id="psAdj"><b>' + (hot ? "Format passt nicht – so passt du es an:" : "Anpassen") + '</b>' + auto + pgSel + '<p class="pd-muted small">Jetzt' + (np > 1 ? (pg ? " (Seite " + pg + ")" : " (alle Seiten)") : "") + ': ' + esc(now) + '</p><div class="row">' +
      b("fill", "Randlos füllen", mode === "fill", "Füllt das ganze Format bis in den Beschnitt – was übersteht, wird abgeschnitten") + b("fit", "Ganz zeigen", mode === "fit", "Das ganze Motiv bleibt sichtbar – freie Flächen werden mit den Randfarben gefüllt (oder weiß)") + '<span class="sep" aria-hidden="true"></span>' +
      b("rl", "↺ Drehen", null, "Um 90° nach links drehen") + b("rr", "↻", null, "Um 90° nach rechts drehen") + "</div>" +
      '<div class="row"><label class="ps-adj-s"><span>Größe</span><input type="range" id="psAdjS" min="50" max="200" step="5" value="' + sc + '" aria-label="Größe in Prozent"><output id="psAdjO">' + sc + " %</output></label>" + (canReset ? b("reset", '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-right:4px"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>Zurücksetzen', null, "Zurück zu deiner Datei vor dem Anpassen") : "") + "</div>" +
      (gaps ? '<div class="row"><label class="ps-adj-s"><input type="checkbox" id="psAdjW"' + (pl.bg === "white" ? " checked" : "") + '> <span>Freie Flächen weiß lassen</span></label><span class="pd-muted small">' + (pl.bg === "white" ? "Der weiße Rand wird so mitgedruckt." : "Sonst füllen wir sie mit den Randfarben deines Motivs – kein weißer Rand.") + "</span></div>" : "") +
      '<p class="pd-muted small"><b>Randlos füllen:</b> nichts bleibt weiß, die Ränder werden etwas angeschnitten. <b>Ganz zeigen:</b> alles bleibt sichtbar, Lücken werden aufgefüllt.</p></div>';
  }
  function adjApply(ch) {
    var f = S.file; if (!f || !f.adj || S.adjBusy) return; var pg = adjPg(f), pl = Object.assign({ mode: "fill", rotate: 0, scale: 1 }, pagePl(f.place, pg), ch);
    if (!S.adjOrig || S.adjOrig.src !== f.src) S.adjOrig = { src: f.src, file: f };   // Stand vor dem ersten Anpassen – für „Zurücksetzen“
    S.adjBusy = true; var box = document.getElementById("psAdj"); if (box) box.classList.add("busy");
    api("/print/api/file/fit", { fileId: f.fileId, token: f.token, mode: pl.mode, rotate: ((pl.rotate % 360) + 360) % 360, scale: pl.scale, bg: pl.bg === "white" ? "white" : "mirror", page: ch.fresh ? undefined : pg || undefined, fresh: ch.fresh || undefined }).then(function (j) { S.adjBusy = false; if (!j.ok) { toast(j.error || "Nicht möglich", true); render(); return; }
      S.file = j; S.previews = null; S.fileOrig = null; render(); pollPreflight(); toast(j.blocked ? "Angepasst – bitte die Hinweise prüfen" : ch.fresh ? "Alle " + (+j.pages || "") + " Seiten eingepasst ✓ – bitte die Vorschau kontrollieren" : "Angepasst ✓"); }).catch(function () { S.adjBusy = false; toast("Keine Verbindung", true); render(); });
  }
  // ── Druck auf dem Produkt: Produktfoto mit Motiv/Logo in der Druckfläche (Textil, Werbeartikel, Taschen) bzw. Blatt-Vorschau (Papier) ──
  var PMK = {};
  function onPhoto() { var k = kind(); return (k === "textile" || k === "promo" || (!!S.prod.dimsArea && !S.prod.generic)) && galImgs(S.prod).length > 0; }   // allgemeine Produkte: Lage auf dem Foto unbekannt → keine Montage (Simon 04.11.2026: Vorschauen falsch)
  function pmkSides() { return !isLogo() && sides() === 2 && !(S.price && S.price.folds) && S.file && (S.file.pages || 0) >= 2 && !S.file.needBack; }
  function pmkHtml() { var sd = pmkSides() ? '<div class="ps-pmk-sd" role="group" aria-label="Seite">' + sideNames().map(function (n, i) { return '<button type="button" data-pmkside="' + i + '" aria-pressed="' + ((S.pmkSide || 0) === i) + '">' + n + "</button>"; }).join("") + "</div>" : "";
    return '<section class="ps-pmk" id="psPmk"><div class="ps-pmk-h"><b>So sieht dein Druck aus</b><span class="pd-muted">Vorschau – Farben &amp; Platzierung ungefähr</span></div>' + sd + '<div class="ps-pmk-c"><span class="ps-spin"></span> Vorschau wird erstellt …</div></section>'; }
  function fileUrl(f) { return "/print/api/file/" + encodeURIComponent(f.fileId) + "?t=" + encodeURIComponent(f.token) + "&pdf=1"; }
  /* Beschnitt „Farben erweitern“ – Randanalyse im Browser (Simon 19.11.2026). Identisch im Cockpit (zprint.js) und im Shop (app.js).
     d = RGBA-Pixel der gerenderten Seite (weißer Hintergrund), W/H = Pixelmaße, R = Endformat-Rechteck in Pixeln {x0,y0,x1,y1}, pxmm = Pixel je mm.
     Ergebnis: weiße Randstreifen je Kante in mm (l/r/t/b) + Lücken g je Kante [von, bis, Quelle davor, Quelle danach] in mm entlang der Kante – dort liegt
     Text/feines Detail direkt an der Kante, der Server füllt diese Stellen mit der sauberen Fläche daneben statt den Text nach außen zu ziehen.
     Kantenrichtung wie im PDF: l/r von unten nach oben, t/b von links nach rechts – gemessen ab der Motivkante (nach den weißen Streifen). */
  function bleedScan(d, W, H, R, pxmm) {
    var x0 = R.x0, y0 = R.y0, x1 = R.x1, y1 = R.y1;
    var mmr = function (c) { var v = c / pxmm; return v >= 0.2 ? Math.round((v + 0.15) * 10) / 10 : 0; };
    var wsh = function (a, b2, horiz, fixed) { var nW = 0, tot = 0; for (var k = a; k < b2; k += 2) { var px = horiz ? k : fixed, py = horiz ? fixed : k, o = (py * W + px) * 4; tot++; if (d[o] >= 244 && d[o + 1] >= 244 && d[o + 2] >= 244) nW++; } return tot ? nW / tot : 0; };
    var maxX = Math.round(Math.min(6 * pxmm, (x1 - x0) * 0.1)), maxY = Math.round(Math.min(6 * pxmm, (y1 - y0) * 0.1));
    /* weißer Randstreifen nur, wenn danach wirklich das Motiv beginnt (Spalte/Zeile überwiegend farbig) – endet das Weiß nur an etwas Text, ist es eine weiße Fläche im Design */
    var run = function (start, step, lim, horiz) { var c = 0, sh = function (pos) { return horiz ? wsh(x0, x1, true, pos) : wsh(y0, y1, false, pos); };
      for (var k = 0; k < lim; k++) { if (sh(start + step * k) < 0.985) break; c++; }
      if (c >= lim || !c) return 0; var k2 = Math.min(lim - 1, c + Math.max(1, Math.round(0.3 * pxmm))); return sh(start + step * c) < 0.6 && sh(start + step * k2) < 0.6 ? c : 0; };
    /* Haarfeiner weißer Streifen (unter ca. 0,3 mm, Simon 22.12.2026, Magazin Rückseite S. 48): nur die äußerste Pixelreihe ist ganz weiß, 0,6 mm weiter innen ist Motiv → 0,5 mm überdecken */
    var edge = function (start, step, lim, horiz) { var c = mmr(run(start, step, lim, horiz)); if (c) return c;
      var sh = function (pos) { return horiz ? wsh(x0, x1, true, pos) : wsh(y0, y1, false, pos); }, k6 = Math.max(3, Math.round(0.6 * pxmm)); return k6 < lim && sh(start - step) >= 0.985 && sh(start + step * k6) < 0.6 ? 0.5 : 0; };
    var L = edge(x0 + 1, 1, maxX, false), Rr = edge(x1 - 2, -1, maxX, false), T = edge(y0 + 1, 1, maxY, true), B = edge(y1 - 2, -1, maxY, true);
    var mx0 = x0 + Math.round(L * pxmm), mx1 = x1 - Math.round(Rr * pxmm), my0 = y0 + Math.round(T * pxmm), my1 = y1 - Math.round(B * pxmm);
    var px = function (x, y) { return (y * W + x) * 4; };
    var near = function (o, q, tol) { return Math.abs(d[o] - d[q]) <= tol && Math.abs(d[o + 1] - d[q + 1]) <= tol && Math.abs(d[o + 2] - d[q + 2]) <= tol; };
    var detect = function (n, at, depth, fromEnd) {
      if (n < 4) return [];
      /* Fläche = Farbe läuft von der Kante aus mind. 70 % von 5 mm gerade nach innen (Hintergrund, Balken, Linie). Text/Detail = keine Fläche und
         deutlich anders als die nächste breite Fläche daneben (max. 3 mm entfernt). Fotos/Verläufe haben keine Flächen → werden nie als Lücke markiert. */
      var qs = Math.max(1, Math.round(0.25 * pxmm)), dS = Math.max(1, Math.round(0.25 * pxmm)), lim = Math.min(Math.round(5 * pxmm), Math.round(depth * 0.3));
      var solid = new Uint8Array(n), reach = Math.round(3 * pxmm);
      /* Streifen, der nach außen gezogen wird: 0,1–0,6 mm innerhalb der Kante – alle Tiefen prüfen (Buchstaben beginnen oft erst knapp unter der Kante); Streifen muss wirklich einfarbig sein */
      var sq = []; for (var z0 = Math.max(1, Math.round(0.1 * pxmm)); z0 <= Math.max(2, Math.round(0.6 * pxmm)); z0 += Math.max(1, Math.round(0.1 * pxmm))) sq.push(z0);
      for (var k = 0; k < n; k++) { var o = at(k, qs), ok = true, same = 0, tot = 0; for (var j = 0; ok && j < sq.length; j++) if (!near(o, at(k, sq[j]), 14)) ok = false;
        if (ok) for (var q = qs + dS; q <= lim; q += dS) { tot++; if (near(o, at(k, q), 30)) same++; } solid[k] = ok && tot >= 4 && same / tot >= 0.7 ? 1 : 0; }
      /* nur breite Flächen (ab 0,4 mm) dienen als Hintergrund-Bezug/Quelle – dünne Linien laufen zwar weiter, sind aber kein Hintergrund */
      var wide = new Uint8Array(n), minW = Math.max(2, Math.round(0.4 * pxmm)); for (var r0 = 0; r0 < n;) { if (!solid[r0]) { r0++; continue; } var r1 = r0; while (r1 < n && solid[r1] && near(at(r0, qs), at(r1, qs), 30)) r1++; if (r1 - r0 >= minW) for (var r2 = r0; r2 < r1; r2++) wide[r2] = 1; r0 = r1; }
      var prev = new Int32Array(n), next = new Int32Array(n), last = -1; for (var k1 = 0; k1 < n; k1++) { if (wide[k1]) last = k1; prev[k1] = last; } last = -1; for (var k3 = n - 1; k3 >= 0; k3--) { if (wide[k3]) last = k3; next[k3] = last; }
      var fl = new Uint8Array(n);
      for (var k2 = 0; k2 < n; k2++) { if (solid[k2]) continue; var pv = prev[k2], nx = next[k2], dp = pv < 0 ? 1e9 : k2 - pv, dn = nx < 0 ? 1e9 : nx - k2, ref = dp <= dn ? pv : nx;
        if (ref < 0 || Math.min(dp, dn) > reach) continue; var o3 = at(ref, qs);
        for (var j2 = 0; j2 < sq.length; j2++) { var o2 = at(k2, sq[j2]); if (Math.max(Math.abs(d[o2] - d[o3]), Math.abs(d[o2 + 1] - d[o3 + 1]), Math.abs(d[o2 + 2] - d[o3 + 2])) > 50) { fl[k2] = 1; break; } } }
      /* Lücken nie über Flächen/Linien hinweg (die laufen exakt weiter) – Zusammenfassen und Rand nur über nicht-flächige Stellen */
      var iv = [], join = Math.max(1, Math.round(0.3 * pxmm)), pad = Math.max(1, Math.round(0.15 * pxmm)), i = 0;
      while (i < n) { if (!fl[i]) { i++; continue; } var a2 = i, z2 = i, gap = 0; i++;
        while (i < n && gap <= join && !solid[i]) { if (fl[i]) { z2 = i; gap = 0; } else gap++; i++; }
        for (var p1 = 0; p1 < pad && a2 > 0 && !solid[a2 - 1]; p1++) a2--; z2++; for (var p2 = 0; p2 < pad && z2 < n && !solid[z2]; p2++) z2++; var l0 = iv[iv.length - 1];
        if (l0 && a2 <= l0[1]) l0[1] = Math.max(l0[1], z2); else iv.push([a2, z2]); }
      /* je Lücke die nächste saubere Fläche davor/danach (Quelle für die Füllung), sonst -1 */
      var src = function (k, dir) { var s2 = dir < 0 ? prev[Math.max(0, k)] : next[Math.min(n - 1, k)]; if (s2 < 0 || Math.abs(s2 - k) > reach) return -1; var s3 = s2 + 2 * dir; return s3 >= 0 && s3 < n && wide[s3] ? s3 : s2; };
      var mm = function (k) { return Math.round((fromEnd ? n - k : k) / pxmm * 100) / 100; };
      return iv.slice(0, 300).map(function (g) { var sL = g[0] > 0 ? src(g[0] - 1, -1) : -1, sR = g[1] < n ? src(g[1], 1) : -1, A = mm(fromEnd ? g[1] : g[0]), Z = mm(fromEnd ? g[0] : g[1]);
        var pa = fromEnd ? sR : sL, pz = fromEnd ? sL : sR; return [A, Z, pa < 0 ? -1 : Math.round((fromEnd ? n - pa - 0.5 : pa + 0.5) / pxmm * 100) / 100, pz < 0 ? -1 : Math.round((fromEnd ? n - pz - 0.5 : pz + 0.5) / pxmm * 100) / 100]; })
        .sort(function (p, q3) { return p[0] - q3[0]; });
    };
    var w = mx1 - mx0, h2 = my1 - my0;
    /* Vorhandener Beschnitt (Simon 01.12.2026, OONA-Karte): je Kante prüfen, ob der Bereich außerhalb des Endformats schon echtes Motiv ist (keine weiße Spalte/Zeile) –
       dann behält der Server ihn, statt ihn wegzuschneiden und den Rand neu zu strecken (bei Fotos sonst sichtbare Spiegelung) */
    var colW = function (x) { return wsh(0, H, false, x); }, rowW = function (y) { return wsh(0, W, true, y); };
    var band = function (a, b2, f) { if (b2 - a < 2) return false; for (var k = a; k < b2; k++) if (f(k) >= 0.9) return false; return true; };
    var kb = { l: !L && band(0, x0, colW), r: !Rr && band(x1, W, colW), t: !T && band(0, y0, rowW), b: !B && band(y1, H, rowW) };
    return { l: L, r: Rr, t: T, b: B, kb: kb, g: {
      l: detect(h2, function (k, q) { return px(mx0 + q, my0 + k); }, w, true),
      r: detect(h2, function (k, q) { return px(mx1 - 1 - q, my0 + k); }, w, true),
      t: detect(w, function (k, q) { return px(mx0 + k, my0 + q); }, h2, false),
      b: detect(w, function (k, q) { return px(mx0 + k, my1 - 1 - q); }, h2, false) } };
  }
  /* Beschnitt wurde beim Hochladen automatisch ergänzt (ohne Randanalyse): im Hintergrund messen und – falls Text/weiße Ränder an der Kante – sauber neu aufbauen lassen */
  function refineBleed(j) {
    edgeInsets(j).then(function (ins) { if (!ins || !ins.some(function (x) { return x && (x.l || x.r || x.t || x.b || (x.g && ["l", "r", "t", "b"].some(function (k) { return x.g[k] && x.g[k].length; }))); })) return;
      return api("/print/api/file/bleed", { fileId: j.fileId, token: j.token, mode: "mirror", refine: true, insets: ins }).then(function (r) { if (r && r.ok && S.file && S.file.fileId === j.fileId) { S.file = r; S.previews = null; S.fh = null; render(); pollPreflight(); } }); }).catch(function () {});
  }
  function edgeInsets(f) {
    /* alle Seiten messen, Umschlagseiten zuerst (vorher nur 8 – die Rückseite eines Magazins blieb ungeprüft, Simon 22.12.2026); dauert es zu lange, zählt das bis dahin Gemessene */
    var out = [], work = pdfDoc(fileUrl(f)).then(function (doc) { var n = Math.min(doc.numPages, 400), ord = [1, 2, n, n - 1]; for (var z = 3; z < n - 1; z++) ord.push(z); ord = ord.filter(function (x, k) { return x >= 1 && x <= n && ord.indexOf(x) === k; });
      var one = function (q) { if (q >= ord.length) return out; var i = ord[q]; return doc.getPage(i).then(function (pg) { var v0 = pg.getViewport({ scale: 1 }), sc = Math.min(5, 1200 / v0.width), vp = pg.getViewport({ scale: sc }), cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        var x = cv.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height);
        return pg.render({ canvasContext: x, viewport: vp }).promise.then(function () {
          /* Seite hat schon Beschnitt (z. B. beim Hochladen automatisch ergänzt): Endformat mittig messen – genau wie der Server */
          var W = cv.width, H = cv.height, wmm = v0.width / 72 * 25.4, hmm = v0.height / 72 * 25.4, pxmm = W / wmm, sz = f.size, bl = +f.bleed || 0, R = { x0: 0, y0: 0, x1: W, y1: H };
          if (sz && bl) { var tw = Math.abs(wmm - (sz.w + 2 * bl)) < 2 && Math.abs(hmm - (sz.h + 2 * bl)) < 2 ? [sz.w, sz.h] : Math.abs(wmm - (sz.h + 2 * bl)) < 2 && Math.abs(hmm - (sz.w + 2 * bl)) < 2 ? [sz.h, sz.w] : null;
            if (tw) { R.x0 = Math.max(0, Math.round((wmm - tw[0]) / 2 * pxmm)); R.y0 = Math.max(0, Math.round((hmm - tw[1]) / 2 * pxmm)); R.x1 = Math.min(W, R.x0 + Math.round(tw[0] * pxmm)); R.y1 = Math.min(H, R.y0 + Math.round(tw[1] * pxmm)); } }
          out[i - 1] = bleedScan(x.getImageData(0, 0, W, H).data, W, H, R, pxmm); cv.width = cv.height = 0; return one(q + 1); }); }); };
      return one(0); });
    return Promise.race([work, new Promise(function (r) { setTimeout(function () { r(out.length ? out.slice() : null); }, 25000); })]).catch(function () { return null; });
  }
  /* Schnelle Vorschau (Simon 10.11.2026): bei Bild-Uploads schickt der Browser eine verkleinerte Kopie (max. 2000 px, ohne EXIF-Drehung – wie der Server),
     der Server baut daraus mit derselben Platzierung eine kleine Vorschau-PDF (&pv=1). Ohne Kopie liefert der Server die volle Datei. */
  var PX = {};
  function pvUrl(f) { return fileUrl(f) + "&pv=1"; }   /* immer: Server liefert die Vorschau-PDF, wenn es eine gibt, sonst die volle Datei (auch für Dateien aus Warenkorb-Links ohne pvk) */
  /* Ansicht (Seitenbilder, Vorschaufenster): leichte Vorschau-PDF verlangen – der Server liefert sie nur, wenn es eine gibt, sonst die volle Datei (Simon 23.11.2026) */
  function pvize(url) { return /\/print\/api\/file\/f[a-f0-9]{24}\?/.test(url || "") && /[?&]pdf=1/.test(url) && !/[?&]pv=1/.test(url) ? url + "&pv=1" : url; }
  function pvWait(f) { var p = f && f.pvk && PX[f.pvk]; return p ? Promise.race([p, new Promise(function (r) { setTimeout(r, 12000); })]) : Promise.resolve(); }
  function pxMake(file, j) {
    if (!j || !j.pvk || PX[j.pvk] || !/^image\/(jpeg|png)$/.test(file.type || "") || !window.createImageBitmap) return;
    PX[j.pvk] = createImageBitmap(file, { imageOrientation: "none" }).then(function (bm) {
      var f = Math.min(1, 2000 / Math.max(bm.width, bm.height)), cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(bm.width * f)); cv.height = Math.max(1, Math.round(bm.height * f));
      var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bm, 0, 0, cv.width, cv.height); if (bm.close) bm.close();
      return api("/print/api/file/proxy", { fileId: j.fileId, token: j.token, img: cv.toDataURL("image/jpeg", 0.85) });
    }).then(function (r) { return !!(r && r.ok); }).catch(function () { return false; });
  }
  // PDF-Seiten als Bild (Beschnitt abgeschnitten); transparent für Logos
  /* Seitenansicht im Warenkorb (Simon 09.11.2026): alle Seiten der Druckdatei groß zum Durchklicken – Pfeile, Wischen, Tastatur, Miniaturen; mehrere Motive nacheinander */
  /* Warenkorb: „3D-Ansicht“ statt „Alle Seiten ansehen“ + „PDF“ für Flyer und Visitenkarten (Simon 14.12.2026) – Karte drehen, Licht je Veredelung */
  /* Simon 16.12.2026: 3D-Ansicht im Warenkorb auch für Karten/Gutscheine (mit Relieffolie), jedes Motiv einzeln */
  function is3dItem(x) { return !!(x && x.fileId && !x.textile && !x.cap && !x.needFile && /^(flyer|visitenkarten|folder|postcards|luxurious-postcards|consumption-vouchers)$/.test(String(x.product || "")) && window.WebGLRenderingContext); }
  function cartLook(x) { var s = x.sel || {}, fin = String(s.finish || ""), mat = String(s.material || ""), g = /(\d{2,3})gr/.exec(mat), rc = /^(\d+(?:[.,]\d+)?)_?mm/.exec(String(s.rounded_corners || ""));
    return { finish: /soft_?touch/.test(fin) ? "soft" : /gloss/.test(fin) ? "gloss" : /matt|scratch/.test(fin) ? "matt" : /gesatineerd|gloss/.test(mat) ? "coated" : /silk/.test(mat) ? "matt" : "none", gsm: g ? +g[1] : 0, radius: rc ? parseFloat(rc[1].replace(",", ".")) : 0 }; }
  function cart3d(id, mi) {
    var x = S.cart.filter(function (c) { return c.id === id; })[0]; if (!x || !x.fileId) return;
    var nm = x.motifs && x.motifs.length ? x.motifs.length : 1; mi = Math.max(0, Math.min(nm - 1, +mi || 0));
    var m0 = nm > 1 ? x.motifs[mi] : x, url ="/print/api/file/" + encodeURIComponent(m0.fileId) + "?t=" + encodeURIComponent(m0.fileToken) + "&pdf=1&pv=1";
    var mm = /(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*mm/.exec([x.size].concat((x.labels || []).map(function (l) { return l && l[1]; })).filter(Boolean).join(" ")), sz = mm ? { w: parseFloat(mm[1].replace(",", ".")), h: parseFloat(mm[2].replace(",", ".")) } : null;
    var back = document.activeElement, ov = document.createElement("div"); ov.className = "ps-pv ps-pv3d"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "3D-Ansicht " + x.title);
    ov.innerHTML = '<div class="ps-pv-top"><div><b>' + esc(x.title) + ' · 3D-Ansicht</b><small>' + esc(itemLine(x)) + '</small></div><button type="button" class="ps-pv-x" aria-label="Schließen">✕</button></div><div class="ps-pv-st"><span class="ps-spin"></span> 3D-Ansicht wird geladen …</div>';
    document.body.appendChild(ov); document.documentElement.classList.add("ps-noscroll");
    var inst = null, close = function () { document.removeEventListener("keydown", key); if (inst && inst.destroy) inst.destroy(); ov.remove(); document.documentElement.classList.remove("ps-noscroll"); if (back && back.focus) back.focus(); };
    var key = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", key);
    ov.addEventListener("click", function (e) { var mb = e.target.closest("[data-c3dm]"); if (e.target === ov || e.target.closest(".ps-pv-x")) close(); else if (mb) { close(); cart3d(id, +mb.getAttribute("data-c3dm")); } else if (e.target.closest("[data-c3dpages]")) { close(); pagesView(id); } });
    var fail = function () { if (!ov.isConnected) return; close(); pagesView(id); };
    /* Folder: Falzgeometrie und offenes Format wie im Shop vom Server (Preis-Abfrage liefert folds/size) – dann klappt die 3D-Ansicht auf und zu */
    var prP = x.product === "folder" ? api("/print/api/price", { product: x.product, sel: x.sel, copies: x.copies, urgency: x.urgency, pm: x.pm, custom: x.custom }).catch(function () { return null; }) : Promise.resolve(null);
    prP.then(function (pr) { var fo = pr && pr.folds && ((pr.folds.x && pr.folds.x.length) || (pr.folds.y && pr.folds.y.length)) ? pr.folds : null; if (fo && pr.size) sz = pr.size;
      return Promise.all([pdfImgsSel(url, { pages: 2, px: fo ? 1800 : 1400, trim: sz, bleed: 3 }, x.sel), need3d(), fo]); }).then(function (r) {
      var pv = r[0], P3 = r[1], fo = r[2]; if (!ov.isConnected) return; if (!pv || !pv[0] || !P3 || !sz) return fail();
      var im = new Image(); im.onload = function () { if (!ov.isConnected) return;
        var land = im.naturalWidth > im.naturalHeight, s2 = fo || (sz.w > sz.h) === land ? sz : { w: sz.h, h: sz.w }, lk = cartLook(x);   /* Datei quer/hoch wie das Format */
        var st = ov.querySelector(".ps-pv-st"); st.outerHTML = '<div class="ps-pv3d-b">' + (nm > 1 ? '<div class="ps-pv3d-m" role="group" aria-label="Motiv">' + x.motifs.map(function (m, i) { return '<button type="button" class="ps-btn small' + (i === mi ? " primary" : "") + '" data-c3dm="' + i + '" aria-pressed="' + (i === mi) + '">' + esc(String(m.fileName || "Motiv " + (i + 1)).replace(/\s*[–-]\s*Relieffolie.*$/i, "")) + "</button>"; }).join("") + "</div>" : "") + '<div class="ps-3dhost"></div><p class="ps-pv-note">Ziehen zum Drehen und Kippen' + (fo ? "" : " · Doppelklick wendet die Karte") + (nm > 1 ? " · Motiv " + (mi + 1) + " von " + nm : "") + ' · <button type="button" class="ps-link" data-c3dpages="1">Alle Seiten flach ansehen</button></p></div>';
        var host = ov.querySelector(".ps-3dhost");
        inst = P3.mount(host, { pages: pv.slice(0, 2), mm: s2, folds: fo, shape: "", radius: lk.radius, finish: lk.finish, gsm: lk.gsm, height: Math.max(300, Math.round((window.innerHeight || 800) - (nm > 1 ? 240 : 190))), caption: "Vorschau – Farben am Bildschirm können vom Druck abweichen" });
        if (!inst) return fail();
        if (inst.setFoil) foilMasks({ fileId: m0.fileId, token: m0.fileToken, size: s2, bleed: 3 }, fo ? 1800 : 1400, x.sel).then(function (fm) { if (fm && ov.isConnected) inst.setFoil(fm); }); };
      im.onerror = fail; im.src = pv[0];
    }).catch(fail);
  }
  /* Kalender: Seitenansicht mit halbtransparenter Wire-O-Bindung (Ringe, Lochung) wie im Editor des Druckpartners (Simon 14.12.2026) */
  function isCalItem(x) { return !!(x && /calendar/.test(String(x.product || "")) && !x.textile); }
  function bindImg(src, x, n, of) {
    return new Promise(function (res) { var im = new Image(); im.onload = function () { try {
      var mm = /(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*mm/.exec([x.size].concat((x.labels || []).map(function (l) { return l && l[1]; })).filter(Boolean).join(" ")), W = im.naturalWidth, H = im.naturalHeight;
      var a = mm ? parseFloat(mm[1].replace(",", ".")) : 0, b = mm ? parseFloat(mm[2].replace(",", ".")) : 0, land = W > H, fw = land ? Math.max(a, b) : Math.min(a, b), fh = land ? Math.min(a, b) : Math.max(a, b);
      if (!fw) fw = land ? 297 : 210, fh = fw * H / W;
      var bl = Math.abs(W / H - (fw + 6) / (fh + 6)) < Math.abs(W / H - fw / fh) ? 3 : 0, px = W / (fw + 2 * bl);   /* Pixel je mm, Beschnitt aus dem Seitenverhältnis */
      var left = /left|links/i.test(String((x.sel || {}).binding_edge || "")), flip = x.flip === "done" && !left && n % 2 === 0 && n < of;   /* schon gedrehte Rückseiten: Bindung unten */
      var cv = document.createElement("canvas"); cv.width = W; cv.height = H; var g = cv.getContext("2d"); g.drawImage(im, 0, 0);
      g.save(); if (flip) { g.translate(W, H); g.rotate(Math.PI); } if (left) { g.translate(0, H); g.rotate(-Math.PI / 2); }
      var L = left ? H : W, band = (bl + 12) * px, hole = (bl + 6) * px, r = 2 * px, pitch = 8.47 * px, cnt = Math.floor((L - 2 * bl * px - 10 * px) / pitch), x0 = (L - (cnt - 1) * pitch) / 2;
      g.fillStyle = "rgba(255,255,255,.42)"; g.fillRect(0, 0, L, band);
      g.strokeStyle = "rgba(210,160,40,.9)"; g.setLineDash([4 * px / 3, 3 * px / 3]); g.lineWidth = Math.max(1, px * 0.3); g.beginPath(); g.moveTo(0, band); g.lineTo(L, band); g.stroke(); g.setLineDash([]);
      for (var i = 0; i < cnt; i++) { var cx = x0 + i * pitch;
        g.fillStyle = "rgba(20,20,24,.85)"; g.beginPath(); g.ellipse(cx, hole, r, r * 0.9, 0, 0, 2 * Math.PI); g.fill();   /* Lochung */
        var lg = g.createLinearGradient(cx - r, 0, cx + r, 0); lg.addColorStop(0, "#3a3d44"); lg.addColorStop(0.5, "#9aa0aa"); lg.addColorStop(1, "#2a2c31");
        g.strokeStyle = lg; g.lineWidth = Math.max(2, px * 1.1); g.lineCap = "round"; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, hole); g.stroke(); }   /* Drahtschlaufe */
      g.restore(); res(cv.toDataURL("image/jpeg", 0.88)); } catch (e) { res(src); } }; im.onerror = function () { res(src); }; im.src = src; });
  }
  function pagesView(id) {
    var x = S.cart.filter(function (c) { return c.id === id; })[0]; if (!x || !x.fileId) return;
    var src = (x.motifs && x.motifs.length ? x.motifs : [x]).map(function (m, i, a) { return { url: "/print/api/file/" + encodeURIComponent(m.fileId) + "?t=" + encodeURIComponent(m.fileToken) + "&pdf=1&pv=1", label: a.length > 1 ? "Motiv " + (i + 1) + " (" + (+m.copies || 0).toLocaleString(NLOC) + " Stk.)" : "" }; });
    // eigene Umschlag-Datei (Notizblock-Deckblatt, Broschüren-Umschlag …) gehört mit in die Seitenansicht (Simon 13.11.2026) – vorne als „Umschlag“
    if (x.coverId && x.coverToken) { src.forEach(function (s0) { if (!s0.label) s0.label = "Innenteil"; }); src.unshift({ url: "/print/api/file/" + encodeURIComponent(x.coverId) + "?t=" + encodeURIComponent(x.coverToken) + "&pdf=1&pv=1", label: "Umschlag" }); }
    var back = document.activeElement, ov = document.createElement("div"); ov.className = "ps-pv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Seitenansicht " + x.title);
    ov.innerHTML = '<div class="ps-pv-top"><div><b>' + esc(x.title) + '</b><small>' + esc(itemLine(x)) + '</small></div><button type="button" class="ps-pv-x" aria-label="Schließen">✕</button></div><div class="ps-pv-st"><span class="ps-spin"></span> Seiten werden geladen …</div>';
    document.body.appendChild(ov); document.documentElement.classList.add("ps-noscroll");
    var pages = [], cur = 0, close = function () { document.removeEventListener("keydown", key); ov.remove(); document.documentElement.classList.remove("ps-noscroll"); if (back && back.focus) back.focus(); };
    var show = function (n) { if (!pages.length) return; cur = (n + pages.length) % pages.length; var p = pages[cur];
      ov.querySelector(".ps-pv-img").src = p.img; ov.querySelector(".ps-pv-c").textContent = (p.label ? p.label + (x.textile ? "" : " · ") : "") + (x.textile ? "" : "Seite " + p.n + " von " + p.of) + (src.length > 1 ? "" : "");
      [].forEach.call(ov.querySelectorAll(".ps-pv-th button"), function (b, i) { b.setAttribute("aria-current", String(i === cur)); if (i === cur && b.scrollIntoView) b.scrollIntoView({ block: "nearest", inline: "center" }); });
      ov.querySelector(".ps-pv-prev").disabled = ov.querySelector(".ps-pv-next").disabled = pages.length < 2; };
    var key = function (e) { if (e.key === "Escape") close(); else if (e.key === "ArrowRight") show(cur + 1); else if (e.key === "ArrowLeft") show(cur - 1); };
    document.addEventListener("keydown", key);
    ov.addEventListener("click", function (e) { if (e.target === ov || e.target.closest(".ps-pv-x")) return close(); if (e.target.closest(".ps-pv-prev")) return show(cur - 1); if (e.target.closest(".ps-pv-next")) return show(cur + 1); var t = e.target.closest("[data-pvn]"); if (t) show(+t.getAttribute("data-pvn")); });
    var sx = null; ov.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true }); ov.addEventListener("touchend", function (e) { if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1)); });
    (x.cap ? capItemMock(x, Math.min(1100, Math.round(window.innerWidth * (window.devicePixelRatio || 1)))).then(function (u) { return [[{ img: u, n: 1, of: 1, label: "Vorschau" }]]; })
      : x.textile ? texItemMock(x, Math.min(1100, Math.round(window.innerWidth * (window.devicePixelRatio || 1)))).then(function (l) { return [l.map(function (p, i) { return { img: p.img, n: i + 1, of: l.length, label: p.label }; })]; })
      : Promise.all(src.map(function (s2) { return pdfImgs(pvize(s2.url), { pages: 60, px: Math.min(1400, Math.round(window.innerWidth * (window.devicePixelRatio || 1))) }).then(function (l) { return l.map(function (img, i) { return { img: img, n: i + 1, of: l.length, label: s2.label }; }); }); })))
      .then(function (ll) { var all = [].concat.apply([], ll); return isCalItem(x) ? Promise.all(all.map(function (p) { return bindImg(p.img, x, p.n, p.of).then(function (u) { p.img = u; return p; }); })) : all; })
      .then(function (ll) { pages = ll; if (!ov.isConnected) return;
        ov.querySelector(".ps-pv-st").outerHTML = '<div class="ps-pv-main"><button type="button" class="ps-pv-nav ps-pv-prev" aria-label="Vorherige Seite">‹</button><figure><img class="ps-pv-img" alt=""><figcaption class="ps-pv-c"></figcaption></figure><button type="button" class="ps-pv-nav ps-pv-next" aria-label="Nächste Seite">›</button></div>' +
          (pages.length > 1 ? '<div class="ps-pv-th">' + pages.map(function (p, i) { return '<button type="button" data-pvn="' + i + '" aria-label="Seite ' + (i + 1) + '"><img src="' + p.img + '" alt=""><span>' + (i + 1) + "</span></button>"; }).join("") + "</div>" : "") +
          '<p class="ps-pv-note">' + (isCalItem(x) ? "Halbtransparent: Bereich der Wire-O-Bindung mit Ringen und Lochung – Inhalte dort werden verdeckt bzw. gelocht. " : "") + (x.textile ? "Nur Vorschau zur Visualisierung – Schnitt, Farbe und Lage des Drucks können am gelieferten Kleidungsstück abweichen. Gedruckt wird dein Logo in der gezeigten Größe." : "Gedruckt wird genau so – Rand mit Beschnitt kann in der Vorschau sichtbar sein.") + "</p>";
        show(0); })
      .catch(function () { var st = ov.querySelector(".ps-pv-st"); if (st) st.innerHTML = 'Vorschau nicht verfügbar. <a class="ps-link" target="_blank" rel="noopener" href="' + esc(src[0].url) + '">Druck-PDF öffnen</a>'; });
    setTimeout(function () { var b = ov.querySelector(".ps-pv-x"); if (b) b.focus(); }, 0);
  }
  /* Klarer Lack (partieller UV-Lack …): Grundbild ohne die weiße Lack-Ersatzfarbe – sonst deckt der Lack in der Vorschau den Druck (pdf.js kennt kein Überdrucken) */
  function isClearSel(sel) { return ["spot_finish", "spot_finish_back"].some(function (k) { var c = foilOf(k, sel || {}); return c && c[0] < 0; }); }
  function pdfImgsSel(url, o, sel) { return isClearSel(sel) ? pdfImgs(url + "&foil=0", o).catch(function () { return pdfImgs(url, o); }) : pdfImgs(url, o); }
  function pdfImgs(url, o) {
    return pdfDoc(url).then(function (doc) {
      var jobs = []; for (var i = 1; i <= Math.min(o.pages || 1, doc.numPages); i++) jobs.push(doc.getPage(i));
      return Promise.all(jobs.map(function (pp) { return pp.then(function (pg) {
        var v0 = pg.getViewport({ scale: 1 }), sc = Math.min(3, (o.px || 700) / v0.width), vp = pg.getViewport({ scale: sc }), cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp, background: o.transparent ? "rgba(0,0,0,0)" : "#ffffff" }).promise.then(function () {
          var wmm = v0.width / 72 * 25.4, t = o.trim, b = o.bleed || 0, cut = t && b && (Math.abs(wmm - (t.w + 2 * b)) < 2 || Math.abs(wmm - (t.h + 2 * b)) < 2) ? b * cv.width / wmm : 0;
          var out = cv; if (cut > 0) { out = document.createElement("canvas"); out.width = Math.max(1, Math.round(cv.width - 2 * cut)); out.height = Math.max(1, Math.round(cv.height - 2 * cut)); out.getContext("2d").drawImage(cv, -cut, -cut); }
          return o.transparent ? out.toDataURL("image/png") : out.toDataURL("image/jpeg", 0.86); }); }); }));
    });
  }
  function logoImg(l) { var url = fileUrl(l); return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(url); }; im.onerror = rej; im.src = url; }).catch(function () { return pdfImgs(url, { transparent: true, px: 600 }).then(function (a) { return a[0]; }); }); }
  function pmkSrc(f, logo) {
    var k = f.fileId + (logo ? ":l" : ""); if (PMK[k]) return PMK[k];
    PMK[k] = (logo ? logoImg(f).then(function (u) { return [u]; }) : pvWait(f).then(function () { return pdfImgsSel(pvUrl(f), { trim: f.size || sizeOf(), bleed: f.bleed != null ? f.bleed : S.prod.bleed, pages: 2, px: S.price && S.price.folds ? 1800 : 1100 }, S.sel); })).catch(function () { delete PMK[k]; return null; });
    return PMK[k];
  }
  function pmkPaint() {
    var box = document.getElementById("psPmk"); if (!box) return; var c = box.querySelector(".ps-pmk-c"), p = S.prod, fid = S.file ? S.file.fileId : "", jobs;
    if (isLogo()) jobs = logoPositions().filter(function (x) { return S.logos[x.slug] && !S.logos[x.slug].blocked; }).map(function (x) { return pmkSrc(S.logos[x.slug], true).then(function (a) { return a && { slug: x.slug, title: x.title, area: x.area, src: a[0] }; }); });
    else if (S.file) { var sz = S.file.size || sizeOf(); jobs = sz ? [pmkSrc(S.file, false).then(function (a) { var i = pmkSides() && a && a[S.pmkSide || 0] ? S.pmkSide || 0 : 0; return a && { slug: "area", title: "Dein Druck", area: [sz.w, sz.h], src: a[i], pages: i ? [a[i], a[0]] : a, all: a, full: true }; })] : []; }
    if (!jobs || !jobs.length) { box.hidden = true; return; }
    Promise.all(jobs).then(function (L) { L = L.filter(Boolean); var b2 = document.getElementById("psPmk"); if (!b2 || (S.file ? S.file.fileId : "") !== fid) return; S.pmkL = L;   // auch für die 3D-Ansicht (own3dPop)
      if (!L.length) { b2.hidden = true; return; }
      if (isLogo()) pmkContrast(L);
      if (!isLogo() && S.file && S.file.kind === "upload" && !S.previews && L[0].pages) S.previews = (L[0].all || L[0].pages).map(function (u) { return thumbOf(u); }).filter(Boolean);   // Warenkorb-Vorschau für hochgeladene Dateien
      if (kind() === "textile" && isLogo() && !S.prod.mock) { texPmk(b2.querySelector(".ps-pmk-c"), L); return; }
      if (S.prod.cap && isLogo()) { var cseq = (S.pmkTx = (S.pmkTx || 0) + 1), dtf = S.sel && S.sel.stick === "druck"; Promise.all(L.map(function (l) { if (dtf) { return new Promise(function (res) { var im = new Image(); im.onload = function () { l.stick = { w: im.naturalWidth || 1, h: im.naturalHeight || 1, src: l.src, colors: [], dtf: true }; res(l); }; im.onerror = function () { l.stick = null; res(l); }; im.src = l.src; }); } return stickify(l.src, S.prod.threads || [], S.sel && S.sel.stick === "3d").then(function (r) { l.stick = r; return l; }); }))
        .then(function () { var b3 = document.getElementById("psPmk"); if (cseq !== S.pmkTx || !b3) return; b3.querySelector(".ps-pmk-c").innerHTML = capMock(L); pmkLayout(); }); return; }
      if (S.prod.bicView && isLogo()) { b2.querySelector(".ps-pmk-c").innerHTML = bicMock(L); return; }   // BIC: je bedruckbarer Seite das Foto mit Druckfläche (ohne 3D)
      b2.querySelector(".ps-pmk-c").innerHTML = onPhoto() ? photoMock(L) : sheetMock(L[0].pages || [L[0].src]); if (onPhoto()) pmkLayout(); else mount3d(b2.querySelector(".ps-pmk-c"), L[0].all || L[0].pages || [L[0].src]); });
  }
  /* Prüfbefund 18.12.2026: Logo-Hauptfarbe zu ähnlich der Produktfarbe → nur Hinweis unter der Vorschau (nichts wird gesperrt oder geändert).
     Hauptfarbe = häufigste Farbe der deckenden Logo-Pixel (ohne Hintergrund: transparent bzw. Farbe der Ecken), Vergleich im Lab-Farbraum (ΔE). */
  function hexRgb(h) { var m = /^#?([0-9a-f]{6})$/i.exec(String(h || "").trim()); if (!m) return null; var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgbLab(c) { var f = function (v) { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; }, r = f(c[0]), g = f(c[1]), b = f(c[2]);
    var x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883, t = function (v) { return v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116; };
    return [116 * t(y) - 16, 500 * (t(x) - t(y)), 200 * (t(y) - t(z))]; }
  function logoMain(src) { return new Promise(function (res) { var im = new Image(); im.onload = function () { try {
      var W = 64, H = Math.max(1, Math.round(64 * (im.naturalHeight || 1) / (im.naturalWidth || 1))), cv = document.createElement("canvas"); cv.width = W; cv.height = H; var cx = cv.getContext("2d"); cx.drawImage(im, 0, 0, W, H);
      var d = cx.getImageData(0, 0, W, H).data, bg = d[3] > 200 ? [d[0], d[1], d[2]] : null, cnt = {}, best = null;
      for (var i = 0; i < d.length; i += 4) { if (d[i + 3] < 160) continue; if (bg && Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 40) continue;
        var k = (d[i] >> 4) + "," + (d[i + 1] >> 4) + "," + (d[i + 2] >> 4), e = cnt[k] || (cnt[k] = { n: 0, r: 0, g: 0, b: 0 }); e.n++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]; if (!best || e.n > best.n) best = e; }
      res(best && best.n >= 12 ? [best.r / best.n, best.g / best.n, best.b / best.n] : null); } catch (e) { res(null); } }; im.onerror = function () { res(null); }; im.src = src; }); }
  function pmkContrast(L) {
    var p = S.prod, seq = (S.pmkCt = (S.pmkCt || 0) + 1), old = document.getElementById("psPmkCt"); if (old) old.remove();
    if (!p || p.cap) return;   // Caps: Garnfarben werden eigens gewählt
    var pr = (p.props || []).filter(function (x) { return x.slug === "color"; })[0], cs = S.sel && S.sel.color, o = pr && (pr.options || []).filter(function (x) { return x.slug === cs; })[0], pc = o && hexRgb(o.color);
    if (!pc) return; var pl = rgbLab(pc);
    Promise.all((L || []).map(function (l) { return l && l.src ? logoMain(l.src) : null; })).then(function (cols) {
      var b = document.getElementById("psPmk"); if (seq !== S.pmkCt || !b) return;
      var lum = function (c) { var f = function (v) { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      var bad = cols.some(function (c) { if (!c) return false; var a = rgbLab(c), l1 = lum(c), l2 = lum(pc), cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        return Math.sqrt(Math.pow(a[0] - pl[0], 2) + Math.pow(a[1] - pl[1], 2) + Math.pow(a[2] - pl[2], 2)) < 20 || (cr < 1.25 && Math.abs(a[0] - pl[0]) < 12); });
      if (!bad || document.getElementById("psPmkCt")) return;
      var n = document.createElement("p"); n.id = "psPmkCt"; n.className = "ps-musttpl"; n.setAttribute("role", "note"); n.textContent = "Dein Logo hebt sich kaum von der Produktfarbe ab – wähle eine andere Druckfarbe oder Produktfarbe."; b.appendChild(n); });
  }
  /* BIC-Designer ohne 3D (Simon 17.12.2026): je Ansicht (Vorder-/Rückseite …) das Foto der gewählten Farbe, darauf jede Druckfläche als Rahmen in echter Lage
     (Lage vom Server: mk = Anteile des Ansichtsbildes, aus dem Foto ermittelt) und das Logo mittig eingepasst – so wird gedruckt. Nur Vorschau. */
  function bicMock(L) {
    var p = S.prod, cc = (S.sel && S.sel.color) || (p.defaults && p.defaults.color), pos = logoPositions().filter(function (x) { return x.mk; }), by = {}, order = [];
    pos.forEach(function (x) { var v = x.mk.v; if (!by[v]) { by[v] = []; order.push(v); } by[v].push(x); });
    var srcOf = function (slug) { var l = (L || []).filter(function (y) { return y.slug === slug; })[0]; return l ? l.src : ""; }, cm = function (v) { return String(Math.round(v * 10) / 100).replace(".", ","); };
    return '<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start">' + order.map(function (v) {
      var u = (by[v][0].mk.u || p.bicView).replace("{c}", encodeURIComponent(cc)).replace("{v}", v);   // Familie: Fotos der gewählten Ausführung (mk.u vom Server)
      return '<figure style="margin:0;flex:1 1 220px;max-width:420px"><div style="position:relative;background:#f3f3f5;border-radius:12px;overflow:hidden"><img src="' + esc(u) + '" alt="' + esc(p.title) + '" style="display:block;width:100%;height:auto" draggable="false">' +
        by[v].map(function (x) { var m = x.mk, s = srcOf(x.slug);
          return '<div title="' + esc(x.title) + '" style="position:absolute;left:' + ((m.cx - m.w / 2) * 100).toFixed(2) + "%;top:" + ((m.cy - m.h / 2) * 100).toFixed(2) + "%;width:" + (m.w * 100).toFixed(2) + "%;height:" + (m.h * 100).toFixed(2) + '%;border:1.5px dashed rgba(0,0,0,.45);box-shadow:0 0 0 1px rgba(255,255,255,.6);box-sizing:border-box;display:flex;align-items:center;justify-content:center">' +
            (s ? '<img src="' + s + '" alt="' + esc(x.title) + '" style="max-width:100%;max-height:100%;object-fit:contain">' : "") + "</div>"; }).join("") + "</div>" +
        '<figcaption class="pd-muted" style="font-size:13px;margin-top:6px">' + by[v].map(function (x) { return esc(x.title) + " · Druckfläche " + cm(x.area[0]) + " × " + cm(x.area[1]) + " cm"; }).join("<br>") + "</figcaption></figure>"; }).join("") + "</div>" +
      '<p class="pd-muted ps-pmk-n">Vorschau – dient nur zur Visualisierung. Gedruckt wird dein Logo mittig in der gestrichelten Druckfläche; vor der Produktion wird jedes Logo mit einem Korrekturabzug geprüft.</p>';
  }
  function thumbOf(u) { try { var im = new Image(); im.src = u; if (!im.complete || !im.naturalWidth) return u.length < 90000 ? u : ""; var f = Math.min(1, 320 / im.naturalWidth), cv = document.createElement("canvas"); cv.width = Math.round(im.naturalWidth * f); cv.height = Math.round(im.naturalHeight * f); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); return cv.toDataURL("image/jpeg", 0.8); } catch (e) { return ""; } }
  // Gefalzte Vorschau: offenes Blatt in Felder geteilt, im Zickzack angewinkelt – so sieht der Folder halb geöffnet aus
  function foldMock(src, xs, wmm, hmm, back) {
    var e = [0].concat(xs.slice().sort(function (a, b) { return a - b; })).concat([wmm]), H = 230, k = H / hmm, W = wmm * k;
    return '<div class="ps-fold" role="img" aria-label="Vorschau gefalzt">' + e.slice(0, -1).map(function (x0, i) { var w = (e[i + 1] - x0) * k;
      return '<i style="width:' + w.toFixed(1) + "px;height:" + H + "px;background-image:url(" + src + ");background-size:" + W.toFixed(1) + "px " + H + "px;background-position:" + (-x0 * k).toFixed(1) + "px 0;transform:rotateY(" + (i % 2 ? -20 : 20) + "deg)" + (i ? ";margin-left:" + (-w * 0.06).toFixed(1) + "px" : "") + '"></i>'; }).join("") + "</div>" + (back ? '<div class="ps-fold-in"><img src="' + back + '" alt=""><span>Innenseite</span></div>' : "");
  }
  /* Felder des gefalzten Bogens (Titel, Rückseite, Innen, Seitenzahl, Drehung) – gleiche Angaben wie im Designer und in der Druckvorlage (folds.cells vom Server) */
  function foldCellsOf(fo, sz, inner) {
    var xs = [0].concat((fo.x || []).map(function (v) { return inner ? sz.w - v : v; }).sort(function (a, b) { return a - b; })).concat([sz.w]), ys = [0].concat((fo.y || []).slice().sort(function (a, b) { return a - b; })).concat([sz.h]);
    var info = fo.cells ? (inner ? fo.cells["in"] : fo.cells.out) : null, txt = inner ? fo["in"] : fo.out, out = [], i = 0, r, c;
    for (r = 0; r < ys.length - 1; r++) for (c = 0; c < xs.length - 1; c++, i++) { var ci = (info && info[i]) || {}; out.push({ x0: xs[c], x1: xs[c + 1], y0: ys[r], y1: ys[r + 1], t: ci.t || String((txt && txt[i]) || "").replace(/\s*·.*$/, ""), p: ci.p || 0, r: ci.r || 0 }); }
    return out;
  }
  /* kleine Marke je Feld (oben; bei auf dem Kopf stehenden Feldern unten und gedreht) */
  function foldTags(x, fo, sz, inner, pxmm, bp, fz) {
    x.save(); x.setLineDash([]); x.font = "600 " + fz + "px -apple-system,Segoe UI,Inter,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    foldCellsOf(fo, sz, inner).forEach(function (cl) { if (!cl.t && !cl.p) return; var cw = (cl.x1 - cl.x0) * pxmm - 10, full = cl.t + (cl.p ? " · S. " + cl.p : "") + (cl.r ? " · auf dem Kopf (180°)" : ""), mid = (cl.p ? "S. " + cl.p + " " : "") + cl.t + (cl.r ? " ↻" : ""), sh = cl.p ? "S. " + cl.p + (cl.r ? " ↻" : "") : cl.t.slice(0, 6);
      var kt = cl.t.replace(/^Einklappseite/, "Klappe").replace(/^Titel – linke Tür$/, "Tür links").replace(/^Titel – rechte Tür$/, "Tür rechts").replace(/^Plakatseite$/, "Plakat"), kurz = kt + (cl.p ? " · S. " + cl.p : "") + (cl.r ? " ↻" : "");   /* schmale Felder: kürzere Bezeichnung statt nur der Seitenzahl */
      var lab = x.measureText(full).width <= cw - 14 ? full : x.measureText(mid).width <= cw - 14 ? mid : x.measureText(kurz).width <= cw - 14 ? kurz : sh, tw = x.measureText(lab).width + fz * 1.3, hh = fz * 1.7, rr = hh / 2;
      var cx = bp + (cl.x0 + cl.x1) / 2 * pxmm, cy = cl.r ? bp + cl.y1 * pxmm - fz * 0.7 - hh / 2 : bp + cl.y0 * pxmm + fz * 0.7 + hh / 2;
      x.save(); x.translate(cx, cy); if (cl.r) x.rotate(Math.PI); x.fillStyle = /^Titel/.test(cl.t) ? "rgba(10,132,255,.92)" : /^Rückseite/.test(cl.t) ? "rgba(88,86,214,.9)" : "rgba(28,28,30,.72)";
      x.beginPath(); x.moveTo(-tw / 2 + rr, -hh / 2); x.arcTo(tw / 2, -hh / 2, tw / 2, hh / 2, rr); x.arcTo(tw / 2, hh / 2, -tw / 2, hh / 2, rr); x.arcTo(-tw / 2, hh / 2, -tw / 2, -hh / 2, rr); x.arcTo(-tw / 2, -hh / 2, tw / 2, -hh / 2, rr); x.closePath(); x.fill();
      x.fillStyle = "#fff"; x.fillText(lab, 0, 1); x.restore(); });
    x.restore();
  }
  /* 3D-Vorschau (print/view3d.js, erst bei Bedarf geladen – Simon 20.11.2026): Folder je Falzart auf- und zuklappen, flache Drucksachen drehen, Lichtreflexe je
     Veredelung, Schatten. Ohne WebGL bzw. bei Roll-ups, Plakaten und Großformat bleibt die flache Vorschau stehen. */
  var p3dLoad = null;
  function need3d() { if (window.PS3D) return Promise.resolve(window.PS3D); if (!p3dLoad) p3dLoad = new Promise(function (res) { var s = document.createElement("script"); s.src = "/print/view3d.js?v=" + (window.PRINT_V || "1"); s.onload = function () { res(window.PS3D || null); }; s.onerror = function () { p3dLoad = null; res(null); }; document.head.appendChild(s); }); return p3dLoad; }
  function look3d() { var s = S.sel || {}, fin = String(s.finish || ""), mat = String(s.material || ""), g = /(\d{2,3})gr/.exec(mat), rc = /^(\d+(?:[.,]\d+)?)_?mm/.exec(String(s.rounded_corners || ""));
    return { finish: /soft_?touch/.test(fin) ? "soft" : /gloss/.test(fin) ? "gloss" : /matt|scratch/.test(fin) ? "matt" : /gesatineerd|gloss/.test(mat) ? "coated" : /silk/.test(mat) ? "matt" : "none", gsm: g ? +g[1] : 0, radius: rc ? parseFloat(rc[1].replace(",", ".")) : 0 }; }
  /* Relieffolie in der 3D-Vorschau (Simon 16.12.2026: „dass man auch das Spiegeln der Folie sieht“): der Server liefert die Datei zweimal mit der
     Folien-Sonderfarbe in Grün bzw. Magenta – wo sich die beiden Bilder unterscheiden, liegt Folie. Ergibt je Seite eine Maske für PS3D (Metall-Glanz). */
  var FOILRGB = { gold: [0.86, 0.69, 0.33], silver: [0.82, 0.84, 0.87], rose: [0.89, 0.64, 0.58], copper: [0.80, 0.47, 0.28], red: [0.80, 0.07, 0.10], green: [0.10, 0.58, 0.30],
    ocean_blue: [0.10, 0.52, 0.70], blue: [0.13, 0.30, 0.78], black: [0.10, 0.10, 0.11], glitter: [0.84, 0.84, 0.86], rainbow: [0.80, 0.80, 0.86] };
  /* Partieller UV-Lack / 3D-Lack: Farbe [-1,…] = klarer Lack (PS3D zeigt den Druck darunter, nur glänzend) */
  function foilOf(k, sel) { var v = String((sel || S.sel || {})[k] || ""), m = /^foil_(.+)$/.exec(v); if (!m && /partial_gloss|spot_?uv|varnish|sense|3d/.test(v)) return [-1, -1, -1]; return m ? FOILRGB[m[1]] || FOILRGB.gold : null; }
  var FMK = {};
  function foilMasks(f, px, sel) {
    var c0 = foilOf("spot_finish", sel), c1 = foilOf("spot_finish_back", sel); if (!f || !f.fileId || !f.token || (!c0 && !c1)) return Promise.resolve(null);
    var key = f.fileId + ":" + px; if (FMK[key]) return FMK[key];
    var o = { trim: f.size || sizeOf(), bleed: f.bleed != null ? f.bleed : S.prod.bleed, pages: 2, px: px };
    var load = function (u) { return new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = u; }); };
    FMK[key] = Promise.all([pdfImgs(pvUrl(f) + "&foil=g", o), pdfImgs(pvUrl(f) + "&foil=m", o)]).then(function (r) {
      return Promise.all(r[0].map(function (u, i) { return Promise.all([load(u), load(r[1][i])]).then(function (ab) { var a = ab[0], b = ab[1]; if (!a || !b) return null;
        var w = a.naturalWidth, h = a.naturalHeight, cv = document.createElement("canvas"); cv.width = w; cv.height = h; var x = cv.getContext("2d");
        x.drawImage(a, 0, 0); var da = x.getImageData(0, 0, w, h); x.clearRect(0, 0, w, h); x.drawImage(b, 0, 0, w, h); var db = x.getImageData(0, 0, w, h), A = da.data, B = db.data, n = 0;
        for (var j = 0; j < A.length; j += 4) { var v = Math.max(0, Math.min(255, (A[j + 1] - B[j + 1] - 40) * 1.3)); if (v > 8) n++; B[j] = B[j + 1] = B[j + 2] = v; B[j + 3] = 255; }
        x.putImageData(db, 0, 0); return n > 20 ? cv : null; }); }));
    }).then(function (m) { return m && (m[0] || m[1]) ? { masks: m, rgb: [c0 || c1, c1 || c0], noBleed: true } : null; }).catch(function () { return null; });
    FMK[key].then(function (r) { if (!r) delete FMK[key]; });
    return FMK[key];
  }
  function mount3d(box, pv) {
    var host = box && box.querySelector(".ps-3dhost"); if (!host || !pv || !pv[0]) return;
    var fo = S.price && S.price.folds, sz = (fo && S.price.size) || sizeOf(), fid = S.file ? S.file.fileId : ""; if (!sz) return;
    need3d().then(function (P3) { if (!P3 || !host.isConnected || (S.file ? S.file.fileId : "") !== fid) return; var lk = look3d(), shp = shapeNow();
      var inst = P3.mount(host, { pages: pv, mm: sz, folds: fo || null, shape: shp === "round" || S.prod.key === "buttons" ? "round" : shp === "hex" ? "hex" : "", radius: lk.radius, finish: lk.finish, gsm: lk.gsm, caption: "Vorschau – Farben am Bildschirm können vom Druck abweichen" });
      if (inst && inst.setFoil && S.file) foilMasks(S.file, fo ? 1800 : 1100).then(function (fm) { if (fm && document.documentElement.contains(inst.el)) inst.setFoil(fm); }); });
  }
  /* Studio: „3D-Vorschau“ neben der Druckansicht – nur wo es stimmt (gefalzte Drucksachen und flache bis 2 Seiten; nicht Großformat, Textil, Werbeartikel, Broschüren) */
  function can3d() {
    if (!S.prod || !S.file || S.file.noFile || isLogo() || onPhoto()) return false; var fo = S.price && S.price.folds, sz = S.file.size || sizeOf(), k = S.prod.key; if (!sz) return false;
    if (fo && ((fo.x && fo.x.length) || (fo.y && fo.y.length))) return true;
    return k !== "plakate" && k !== "rollups" && Math.max(sz.w, sz.h) < 590 && kind() === "flat" && !(pagesNeeded() > 2);
  }
  /* Schnell laden (Simon 20.11.2026): die 3D-Vorschau startet mit den Seitenbildern, die das Studio ohnehin schon gerendert hat (S3Q, kein zweiter Download),
     und bekommt danach aus demselben geöffneten Dokument eine schärfere Fassung nachgereicht. Nur ohne diese Bilder wird die (Vorschau-)Datei einmal gelesen. */
  var S3Q = null;
  function sharp3d(q, px) {
    if (q.hi) return Promise.resolve(q.hi); if (q.hiP) return q.hiP; if (!q.doc) return Promise.resolve(null);
    q.hiP = Promise.all(q.pv.map(function (u, i) { return q.doc.getPage(i + 1).then(function (pg) {
      var v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(4, px / v0.width) }), cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp, background: "#ffffff" }).promise.then(function () {
        var cut = Math.round((q.b[i] || 0) * cv.width / (q.mmW[i] || 1)), out = cv; if (cut > 0) { out = document.createElement("canvas"); out.width = Math.max(1, cv.width - 2 * cut); out.height = Math.max(1, cv.height - 2 * cut); out.getContext("2d").drawImage(cv, -cut, -cut); }
        return out; }); }); })).then(function (a) { q.hi = a; return a; }).catch(function () { q.hiP = null; return null; });
    return q.hiP;
  }
  function studio3d(box, f) {
    var fid = f.fileId; if (box.getAttribute("data-3d") === fid && box.querySelector(".ps3d")) return;
    box.setAttribute("data-3d", fid); box.innerHTML = '<div class="ps-3dhost ps-stu-3d"><div class="ps-stu-load"><span class="ps-spin"></span> 3D-Vorschau wird erstellt …</div></div>';
    var fo = S.price && S.price.folds, sz = (fo && S.price.size) || f.size || sizeOf(), q = null, jb = STU[box.getAttribute("data-key")], run = jb && !jb.html && jb.p;   /* Seiten werden gerade gerendert → kurz darauf warten statt die Datei ein zweites Mal zu laden */
    var alive = function () { var b = document.getElementById("psStuPages"), h = b && b.querySelector(".ps-stu-3d"); return h && S.file && S.file.fileId === fid && S.stuView ? h : null; };
    var got = function () { return S3Q && S3Q.fid === fid && S3Q.pv[0] ? S3Q : null; }, firstPg = new Promise(function (res) { var n = 0, tick = function () { if (!run || got() || jb.html || n++ > 50) return res(); setTimeout(tick, 100); }; tick(); });   /* startet, sobald Seite 1 da ist (höchstens 5 s warten) */
    firstPg.then(function () { q = got(); return Promise.all([q ? Promise.resolve(q.pv.slice()) : pmkSrc(f, false), need3d()]); }).then(function (r) { var host = alive(); if (!host) return;
      var pv = r[0], P3 = r[1], lk = look3d(), shp = shapeNow(), mm = sz;
      if (q && !fo && sz && Math.abs(q.asp - 1) > 0.05 && (q.asp > 1) !== (sz.w / sz.h > 1)) mm = { w: sz.h, h: sz.w };   /* Datei liegt quer zum gewählten Format */
      var inst = pv && pv[0] && P3 && sz ? P3.mount(host, { pages: pv, mm: mm, folds: fo || null, shape: shp === "round" || S.prod.key === "buttons" ? "round" : shp === "hex" ? "hex" : "", radius: lk.radius, finish: lk.finish, gsm: lk.gsm, height: Math.max(340, Math.min(640, Math.round((window.innerHeight || 800) * 0.62))), caption: "Vorschau – Farben am Bildschirm können vom Druck abweichen" }) : null;
      if (!inst) { var b0 = document.getElementById("psStuPages"); S.stuView = 0; if (b0) b0.removeAttribute("data-3d"); [].forEach.call(document.querySelectorAll(".ps-stu [data-act^=stuview]"), function (bt) { bt.setAttribute("aria-pressed", String(bt.getAttribute("data-act") === "stuview:0")); }); studioPaint(); toast("3D-Vorschau ist auf diesem Gerät nicht möglich – hier die Druckansicht."); return; }
      if (inst.setFoil) foilMasks(f, fo ? 1800 : 1200).then(function (fm) { if (fm && document.documentElement.contains(inst.el)) inst.setFoil(fm); });
      if (q && inst.setPages) Promise.resolve(run).catch(function () {}).then(function () { return sharp3d(q, fo ? 1800 : 1200); }).then(function (hi) { if (hi && hi[0] && alive() && document.documentElement.contains(inst.el)) inst.setPages(hi); }); });
  }
  function sheetMock(pv) {
    var fo = S.price && S.price.folds, fsz = S.price && S.price.size;
    if (fo && fsz && ((fo.x && fo.x.length) || (fo.y && fo.y.length))) return '<div class="ps-3dhost"><div class="ps-mock ps-mock-fold">' + (fo.x && fo.x.length ? foldMock(pv[0], fo.x, fsz.w, fsz.h, pv[1]) : '<div class="sheet" style="width:40%"><img src="' + pv[0] + '" alt=""></div>') + '<span class="cap">Vorschau gefalzt – Farben am Bildschirm können vom Druck abweichen</span></div></div>';
    var k = S.prod.key, sz = sizeOf() || { w: 1, h: 1 }, wall = k === "plakate" || k === "rollups" || Math.max(sz.w, sz.h) >= 590, shp = shapeNow(), round = shp === "round" || k === "buttons", hexm = shp === "hex";
    var wpct = k === "visitenkarten" ? 46 : k === "aufkleber" ? 38 : k === "rollups" ? 22 : 40;
    var sheet = function (src, cls) { return '<div class="sheet ' + (cls || "") + (round ? " round" : hexm ? " hex" : "") + '" style="width:' + (sz.w >= sz.h ? wpct * 1.25 : wpct) + '%"><img src="' + src + '" alt=""></div>'; };
    var flat = '<div class="ps-mock' + (wall ? " wall" : "") + '" role="img" aria-label="Vorschau deiner Drucksache">' + (pv[1] && !wall ? sheet(pv[1], "back") : "") + sheet(pv[0]) + (k === "rollups" ? '<div class="stand" style="width:' + (wpct + 6) + '%"></div>' : "") + '<span class="cap">Vorschau – Farben am Bildschirm können vom Druck abweichen</span></div>';
    return !wall && kind() === "flat" && !(pagesNeeded() > 2) ? '<div class="ps-3dhost">' + flat + "</div>" : flat;   /* flache Drucksachen (Visitenkarten, Flyer, Karten, Aufkleber …) in 3D drehbar */
  }
  /* Textil (Simon 07.12.2026: „Bitte nochmal alles durchchecken wo alles positioniert ist“): Logo auf dem eingefärbten Kleidungsstück – genau wie Warenkorb-Vorschau
     und Shirt-Designer. Die Print.com-Fotos zeigen Models in wechselnden Posen (seitlich gedreht, Arme vor dem Körper), die Lage der Druckfläche war dort nie verlässlich. */
  function texPmk(c, L) {
    var fit = function (l) { return new Promise(function (res) { var im = new Image(); im.onload = function () { var W = 1000, H = Math.max(1, Math.round(W * l.area[1] / l.area[0])), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      var k = Math.min(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; cv.getContext("2d").drawImage(im, (W - w) / 2, (H - h) / 2, w, h); res(cv.toDataURL("image/png")); };
      im.onerror = function () { res(null); }; im.src = l.src; }); };   // gedruckt wird das Logo mittig in der Druckfläche – Seitenverhältnis bleibt
    var seq = (S.pmkTx = (S.pmkTx || 0) + 1);
    c.innerHTML = '<p class="pd-muted">Vorschau wird erstellt …</p>';
    Promise.all([loadDesigner(), Promise.all(L.map(fit))]).then(function (r) {
      return r[0].texMock({ pages: L.map(function (l) { return { slug: l.slug, title: l.title, area: l.area }; }), color: texColor().hex, kind: texGarm() }, r[1], 900); })
      .then(function (imgs) { if (seq !== S.pmkTx || !c.isConnected) return;
        c.innerHTML = '<div class="ps-pmk-tx">' + imgs.map(function (u, i) { return '<figure><img src="' + u + '" alt="' + esc(L[i].title) + '"><figcaption>' + esc(L[i].title) + "</figcaption></figure>"; }).join("") + "</div>" +
          '<p class="pd-muted ps-pmk-n">Nur Vorschau zur Visualisierung – gedruckt wird dein Logo mittig in der Druckfläche. Schnitt, Farbe und Lage können am gelieferten Kleidungsstück leicht abweichen.</p>'; })
      .catch(function () { if (seq !== S.pmkTx || !c.isConnected) return; c.innerHTML = photoMock(L); pmkLayout(); });
  }
  /* Stickvorschau für Caps (Printful-Vorgaben, Simon 07.12.2026): Logo auf die 15 Printful-Garnfarben reduziert, harte Kanten wie Garn, feine Stichstruktur;
     zählt die Garnfarben (Standard max. 6), erkennt weißen Hintergrund und Farbverläufe */
  function stickify(src, threads, puff) { return new Promise(function (res) { var im = new Image(); if (!/^data:/.test(src)) im.crossOrigin = "anonymous";
    im.onload = function () { try {
      var M = 640, f = Math.min(1, M / Math.max(im.naturalWidth, im.naturalHeight)), W = Math.max(1, Math.round(im.naturalWidth * f)), H = Math.max(1, Math.round(im.naturalHeight * f)), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      var x = cv.getContext("2d"); x.drawImage(im, 0, 0, W, H); var D = x.getImageData(0, 0, W, H), d = D.data, n = W * H;
      var T = threads.map(function (t) { var h = t[0].replace("#", ""); return { hex: t[0], name: t[1], nr: t[2], r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), n: 0 }; });
      // weißer Hintergrund (keine Transparenz): vom Rand her zusammenhängendes Weiß gilt als Hintergrund
      var opaqueBg = d[3] > 250 && d[(W - 1) * 4 + 3] > 250 && d[(n - 1) * 4 + 3] > 250, bg = new Uint8Array(n);
      if (opaqueBg) { var st = [0, W - 1, n - W, n - 1], white = function (i) { return d[i * 4] > 235 && d[i * 4 + 1] > 235 && d[i * 4 + 2] > 235; };
        while (st.length) { var i0 = st.pop(); if (i0 < 0 || i0 >= n || bg[i0] || !white(i0)) continue; bg[i0] = 1; var cx = i0 % W; if (cx > 0) st.push(i0 - 1); if (cx < W - 1) st.push(i0 + 1); st.push(i0 - W); st.push(i0 + W); }
        for (var pass = 0; pass < 2; pass++) { var add = []; for (var j = 0; j < n; j++) { if (bg[j]) continue; var q = j * 4; if (Math.min(d[q], d[q + 1], d[q + 2]) < 170) continue; var jx = j % W;   // heller Kantensaum am Hintergrund
            if ((jx > 0 && bg[j - 1]) || (jx < W - 1 && bg[j + 1]) || (j >= W && bg[j - W]) || (j + W < n && bg[j + W])) add.push(j); } add.forEach(function (j2) { bg[j2] = 1; }); } }
      // Farbverlauf: viele Nachbarpixel mit kleinem, aber vorhandenem Farbunterschied (harte Logo-Kanten zählen nicht)
      var smooth = 0, opq = 0; for (var y0 = 0; y0 < H; y0 += 2) for (var x0 = 0; x0 < W - 2; x0 += 2) { var a0 = (y0 * W + x0), b0 = a0 + 2; if (d[a0 * 4 + 3] < 200 || d[b0 * 4 + 3] < 200 || bg[a0] || bg[b0]) continue; opq++;
        var df = Math.abs(d[a0 * 4] - d[b0 * 4]) + Math.abs(d[a0 * 4 + 1] - d[b0 * 4 + 1]) + Math.abs(d[a0 * 4 + 2] - d[b0 * 4 + 2]); if (df >= 2 && df <= 24) smooth++; }
      var Q = new Int8Array(n).fill(-1), used = 0;
      for (var i = 0; i < n; i++) { var o = i * 4; if (d[o + 3] < 110 || bg[i]) continue;
        var r = d[o], g = d[o + 1], b = d[o + 2], bi = 0, bd = 1e9;
        for (var k = 0; k < T.length; k++) { var t = T[k], dr = r - t.r, dg = g - t.g, db = b - t.b, rm = (r + t.r) / 2, dd = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; if (dd < bd) { bd = dd; bi = k; } }
        Q[i] = bi; }
      // Glätten: Kantenpixel (Anti-Aliasing) übernehmen die häufigste Garnfarbe der Umgebung
      var Q2 = new Int8Array(Q); for (var i2 = 0; i2 < n; i2++) { if (Q[i2] < 0) continue; var cx2 = i2 % W, cy2 = (i2 / W) | 0, cnt = {}, same = 0, bk = Q[i2], bc = 0;
        for (var yy = -1; yy <= 1; yy++) for (var xx = -1; xx <= 1; xx++) { var nx = cx2 + xx, ny = cy2 + yy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; var v = Q[ny * W + nx]; if (v < 0) continue; cnt[v] = (cnt[v] || 0) + 1; if (v === Q[i2]) same++; }
        if (same <= 2) for (var kk in cnt) if (cnt[kk] > bc) { bc = cnt[kk]; bk = +kk; } Q2[i2] = bk; }
      for (var i3 = 0; i3 < n; i3++) { var o3 = i3 * 4; if (Q2[i3] < 0) { d[o3 + 3] = 0; continue; } var t3 = T[Q2[i3]]; t3.n++; used++;
        var sh = ((i3 % W) + Math.floor(i3 / W)) % 6 < 2 ? 0.9 : 1.04;   // Stichstruktur (schräge Linien)
        d[o3] = Math.min(255, t3.r * sh); d[o3 + 1] = Math.min(255, t3.g * sh); d[o3 + 2] = Math.min(255, t3.b * sh); d[o3 + 3] = 255; }
      x.putImageData(D, 0, 0);
      var cols = T.filter(function (t) { return used && t.n / used > 0.015; }).sort(function (a, b) { return b.n - a.n; });
      res({ w: W, h: H, src: cv.toDataURL("image/png"), colors: cols.map(function (t) { return { hex: t.hex, name: t.name, nr: t.nr }; }), bg: opaqueBg && bg.some ? Array.prototype.some.call(bg, function (v) { return v; }) : false, grad: opq > 50 && smooth / opq > 0.12, puff: !!puff });
    } catch (e) { res(null); } };
    im.onerror = function () { res(null); }; im.src = src; }); }
  // Printful-Mockup-Vorlage der Ansicht (Stickfläche pixelgenau wie bei Printful): Bild + Lage der Fläche (Mitte, Breite als Anteil)
  function capTplView(p, color, slug) { var v = slug === "area" ? "vorne" : ((p.capPos || {})[slug] || {}).view, T = p.capTpl; if (!v || !T || !T.r[v] || T.c.indexOf(color) < 0) return null;
    var r = (S.sel && S.sel.stick === "druck" && T.rd && T.rd[v]) || T.r[v], ims = galImgs(p); return { src: ims[0].replace(/([?&]f=)[^&]*/, "$1" + encodeURIComponent(color + "-tpl-" + v)), cx: r[0] + r[2] / 2, cy: r[1] + r[3] / 2, w: r[2] }; }
  function capMock(L) {
    var p = S.prod, ims = galImgs(p), cc = (S.sel && S.sel.color) || (p.defaults && p.defaults.color), views = (p.capViews || {})[cc] || [], R = p.stickRules || {};
    S.capPl = S.capPl || {};
    var stage = function (l) { var pos = l.slug === "area" ? null : (p.capPos || {})[l.slug], v = pos && pos.view, tv = capTplView(p, cc, l.slug), u = tv ? tv.src : !pos ? ims[0] : views.indexOf(v) > -1 ? ims[0].replace(/([?&]f=)[^&]*/, "$1" + encodeURIComponent(cc + "-" + v)) : "", src = l.stick ? l.stick.src : l.src;
      var pl = S.capPl[l.slug] || (S.capPl[l.slug] = { x: 0.5, y: 0.5, s: 1 }), lg = capLg(l, pl), cm = function (v2) { return String(Math.round(v2) / 10).replace(".", ","); };
      var lgH = '<img class="ps-cap-lg" data-capslug="' + esc(l.slug) + '" data-r="' + lg.r + '" src="' + src + '" alt="' + esc(l.title) + '" draggable="false" style="' + lg.css + '">';
      return '<figure class="ps-cap-st">' + (u ? '<div class="ps-pmk-ph"><div class="st" data-capslug="' + esc(l.slug) + '"' + (tv ? ' data-mk="' + [tv.cx, tv.cy, tv.w].join(",") + '"' : "") + '><img class="bg" src="' + esc(u) + '" crossorigin="anonymous" alt="' + esc(p.title + " – " + l.title) + '"><div class="ov capbox" data-pmkey="' + esc(p.key + ":" + l.slug) + '" data-aw="' + l.area[0] + '" data-ah="' + l.area[1] + '" style="aspect-ratio:' + l.area[0] + " / " + l.area[1] + '" title="Stickfläche ' + esc(l.title) + '">' + lgH + "</div></div></div>" : '<div class="ps-pmk-ph ps-cap-na"><div class="ov capbox" style="position:relative;visibility:visible;transform:none;width:80%;aspect-ratio:' + l.area[0] + " / " + l.area[1] + '">' + lgH + "</div></div>") +
        '<figcaption>' + esc(l.title) + (S.sel && S.sel.stick === "druck" ? " · Druckfläche " : " · Stickfläche ") + cm(l.area[0]) + " × " + cm(l.area[1]) + ' cm</figcaption><label class="ps-cap-sz">Größe <input type="range" min="20" max="100" step="1" value="' + Math.round(pl.s * 100) + '" data-capsz="' + esc(l.slug) + '" aria-label="Logogröße ' + esc(l.title) + '"><span>' + Math.round(pl.s * 100) + ' %</span></label>' +
        '<button type="button" class="ps-btn small ps-cap-c" data-capctr="' + esc(l.slug) + '">Zentrieren</button></figure>'; };
    var all = {}, warn = []; L.forEach(function (l) { var k = l.stick; if (!k) return; k.colors.forEach(function (c) { all[c.hex] = c; }); if (k.colors.length > (R.maxColors || 6)) warn.push(l.title + ": " + k.colors.length + " Garnfarben erkannt – beim Standardstick sind höchstens " + (R.maxColors || 6) + " möglich. Bitte das Logo vereinfachen; ähnliche Farben fassen wir sonst zusammen.");
      if (k.grad) warn.push(l.title + ": Das Logo enthält Farbverläufe oder Schatten – die lassen sich nicht sticken und werden zu Flächen in Garnfarben (siehe Vorschau)."); if (k.bg) warn.push(l.title + ": Der weiße Hintergrund wird nicht mitgestickt – für die Vorschau haben wir ihn entfernt. Am besten ein PNG mit transparentem Hintergrund hochladen."); });
    if (S.sel && S.sel.stick === "druck") { warn = []; all = {}; }
    var chips = Object.keys(all).map(function (h) { var c = all[h]; return '<span class="ps-thr"><i style="background:' + esc(h) + '"></i>' + esc(c.name) + " <small>" + esc(c.nr) + "</small></span>"; }).join("");
    return '<div class="ps-cap-grid">' + L.map(stage).join("") + "</div>" +
      (chips ? '<div class="ps-thr-l"><b>Garnfarben laut Vorschau:</b> ' + chips + "</div>" : "") + (warn.length ? '<ul class="ps-checks">' + warn.map(function (w) { return '<li class="warn">' + esc(w) + "</li>"; }).join("") + "</ul>" : "") +
      (S.sel && S.sel.stick === "druck" ? '<p class="pd-muted ps-pmk-n">Vorschau des vollfarbigen Drucks – zur Visualisierung. Logo in der gestrichelten Druckfläche ziehen und mit „Größe“ anpassen – <b>genau so wird gedruckt</b>.</p>' : "") + (S.sel && S.sel.stick === "druck" ? "" : '<p class="pd-muted ps-pmk-n">Stickvorschau in den echten Garnfarben – zur Visualisierung. Vor der Produktion wird dein Logo von Hand fürs Sticken digitalisiert: Schrift ab ' + String(R.minText || 6.35).replace(".", ",") + " mm Höhe, Linien ab " + String(R.minLine || 1.27).replace(".", ",") + " mm" + (S.sel && S.sel.stick === "3d" ? ", beim 3D-Stick Linien " + (R.puffLine || [5, 12.7]).join("–").replace(".", ",") + " mm breit" : "") + "; kleinere Details werden vereinfacht. Logo in der gestrichelten Stickfläche ziehen und mit „Größe“ anpassen – <b>genau so wird gestickt</b>.</p>");
  }
  // Lage des Logos in der Stickfläche: Breite/Höhe aus Seitenverhältnis (eingepasst × Größe), Mitte x/y – gleich wie mergeLogos am Server
  function capLg(l, pl) { var A = l.area[0] / l.area[1], r = l.stick && l.stick.w ? l.stick.w / l.stick.h : A, fw = r >= A ? 1 : r / A, fh = r >= A ? A / r : 1, w = fw * pl.s, h = fh * pl.s;
    var x = Math.max(w / 2, Math.min(1 - w / 2, pl.x)), y = Math.max(h / 2, Math.min(1 - h / 2, pl.y)); pl.x = x; pl.y = y;
    return { r: r.toFixed(4), w: w, h: h, css: "left:" + (x * 100).toFixed(2) + "%;top:" + (y * 100).toFixed(2) + "%;width:" + (w * 100).toFixed(2) + "%;height:" + (h * 100).toFixed(2) + "%" }; }
  function capLgApply(slug) { var pl = S.capPl[slug]; if (!pl) return; [].forEach.call(document.querySelectorAll('.ps-cap-lg[data-capslug="' + slug + '"]'), function (im) {
      var l = { area: [+im.parentNode.getAttribute("data-aw") || 3, +im.parentNode.getAttribute("data-ah") || 1], stick: { w: +im.getAttribute("data-r") || 1, h: 1 } }, g = capLg(l, pl); im.setAttribute("style", g.css); }); }
  root.addEventListener("input", function (e) { var t = e.target; if (t && t.hasAttribute && t.hasAttribute("data-capbrief")) S.capBrief = String(t.value || "").slice(0, 2000); });
  root.addEventListener("input", function (e) { var t = e.target; if (!t || !t.getAttribute || !t.getAttribute("data-capsz")) return; var sl = t.getAttribute("data-capsz"); S.capPl = S.capPl || {}; var pl = S.capPl[sl] || (S.capPl[sl] = { x: .5, y: .5, s: 1 });
    pl.s = Math.max(.2, Math.min(1, +t.value / 100)); var sp = t.parentNode.querySelector("span"); if (sp) sp.textContent = Math.round(pl.s * 100) + " %"; capLgApply(sl); capRemerge(); });
  root.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-capctr]"); if (!b) return; var sl = b.getAttribute("data-capctr"), pl = (S.capPl || {})[sl]; if (!pl) return; pl.x = .5; pl.y = .5; capLgApply(sl); capRemerge(); });
  root.addEventListener("pointerdown", function (e) {
    var im = e.target.closest && e.target.closest(".ps-cap-lg"); if (!im) return; e.preventDefault(); e.stopPropagation();
    var box = im.parentNode.getBoundingClientRect(), sl = im.getAttribute("data-capslug"), pl = S.capPl[sl], x0 = e.clientX, y0 = e.clientY, px = pl.x, py = pl.y;
    try { im.setPointerCapture(e.pointerId); } catch (er) {} im.classList.add("drag");
    var mv = function (ev) { pl.x = px + (ev.clientX - x0) / box.width; pl.y = py + (ev.clientY - y0) / box.height; capLgApply(sl); };
    var up = function () { im.removeEventListener("pointermove", mv); im.removeEventListener("pointerup", up); im.removeEventListener("pointercancel", up); im.classList.remove("drag"); capRemerge(); };
    im.addEventListener("pointermove", mv); im.addEventListener("pointerup", up); im.addEventListener("pointercancel", up);
  }, true);
  function photoMock(L) {
    var p = S.prod, ims = galImgs(p), i = Math.min(S.pmkImg || 0, ims.length - 1), hasFront = L.some(function (x) { return x.slug === "positions_front"; }), back = null;
    if (p.mock) { ims = ims.slice(0, 1); i = 0; }   // eigenes Produkt: nur das Bild mit eingezeichneter Druckfläche
    var ov = L.map(function (x) {
      if ((x.slug === "positions_back" && hasFront) || (p.mock && x.slug === "area2")) { back = x; return ""; }
      return '<div class="ov' + (x.full ? " full" : "") + '" data-pmkey="' + esc(p.key + ":" + x.slug) + '" data-aw="' + x.area[0] + '" data-ah="' + x.area[1] + '" style="aspect-ratio:' + x.area[0] + " / " + x.area[1] + '" title="' + esc(x.title) + ' – zum Verschieben ziehen"><img src="' + x.src + '" alt="' + esc(x.title) + '" draggable="false"></div>'; }).join("");
    return '<div class="ps-pmk-ph"><div class="st"><img class="bg" src="' + esc(ims[i]) + '" crossorigin="anonymous" alt="' + esc(p.title) + '">' + ov + "</div></div>" +
      (ims.length > 1 ? '<div class="ps-pmk-th">' + ims.slice(0, 6).map(function (u, n) { return '<button type="button" data-pmkimg="' + n + '" aria-pressed="' + (n === i) + '" aria-label="Foto ' + (n + 1) + '"><img src="' + esc(u) + '" alt=""></button>'; }).join("") + "</div>" : "") +
      (p.glb ? '<button type="button" class="ps-btn small ps-3dlogo" data-own3d="1">↻ In 3D drehen – mit deinem Logo' + (back ? " vorne und hinten" : "") + "</button>" : "") +
      '<p class="pd-muted ps-pmk-n">' + (back ? (p.mock ? "Rückseite: dein Logo wird auch auf der Rückseite gedruckt (" + (p.glb ? "in der 3D-Ansicht zu sehen" : "auf dem Bild nicht sichtbar") + "). " : "Rücken: dein Logo „" + esc(back.title) + "“ wird hinten gedruckt (auf dem Foto nicht sichtbar). ") : "") + "Motiv ziehen, um die Wirkung zu sehen – gedruckt wird " + (isLogo() ? "mittig in der Druckfläche" : "genau wie in deiner Datei") + "." + (p.own ? " Die Abbildung dient nur zur Visualisierung." : "") + "</p>";
  }
  // Produkt im Foto finden: Textil = zusammenhängende Shirtfarbe um die Bildmitte, sonst alles, was sich vom Hintergrund (Ecken) abhebt
  function prodBox(img, tex) {
    try { var n = 120, h = Math.max(1, Math.round(n * img.naturalHeight / img.naturalWidth)), cv = document.createElement("canvas"); cv.width = n; cv.height = h; var x = cv.getContext("2d"); x.drawImage(img, 0, 0, n, h);
      var d = x.getImageData(0, 0, n, h).data, px = function (a, b) { var o = (b * n + a) * 4; return [d[o], d[o + 1], d[o + 2]]; }, dist = function (u, v) { return Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]) + Math.abs(u[2] - v[2]); };
      var bgc = [px(1, 1), px(n - 2, 1), px(1, h - 2), px(n - 2, h - 2)], isBg = function (c) { return bgc.some(function (b) { return dist(c, b) < 40; }); };
      if (tex) {   // Shirtfarbe: Median im Bereich um die Mitte, dann Zeile/Spalte entlang wachsen
        var cs = []; for (var yy = Math.round(h * .38); yy <= Math.round(h * .52); yy += 2) for (var xx = Math.round(n * .45); xx <= Math.round(n * .55); xx += 2) cs.push(px(xx, yy));
        var med = [0, 1, 2].map(function (k) { var a = cs.map(function (c) { return c[k]; }).sort(function (u, v) { return u - v; }); return a[a.length >> 1]; }); if (isBg(med)) return null;
        var hsv = function (c) { var r0 = c[0] / 255, g0 = c[1] / 255, b0 = c[2] / 255, mx = Math.max(r0, g0, b0), mn = Math.min(r0, g0, b0), dd = mx - mn, hu = 0; if (dd) hu = mx === r0 ? ((g0 - b0) / dd) % 6 : mx === g0 ? (b0 - r0) / dd + 2 : (r0 - g0) / dd + 4; return [(hu * 60 + 360) % 360, mx ? dd / mx : 0, mx]; }, hm = hsv(med);
        var same = function (a, b) { var c = px(a, b), q = hsv(c); if (hm[1] < .22 || q[1] < .22) return dist(c, med) < 110 && Math.abs(q[1] - hm[1]) < .25; var dh = Math.abs(q[0] - hm[0]); return Math.min(dh, 360 - dh) < 20 && Math.abs(q[1] - hm[1]) < .4 && q[2] > .12; };   // Farbton statt Helligkeit – Falten/Schatten zählen mit
        var cnt = [], ext = []; for (var y3 = 0; y3 < h; y3++) { var c3 = 0, mn3 = n, mx3 = -1; for (var x3 = 0; x3 < n; x3++) if (same(x3, y3)) { c3++; if (x3 < mn3) mn3 = x3; if (x3 > mx3) mx3 = x3; } cnt.push(c3); ext.push([mn3, mx3]); }   // Maske der Shirtfarbe, Logos/Falten im Shirt stören nicht
        var t = 0, bt = h - 1; while (t < h && cnt[t] < n * .1) t++; while (bt > t && cnt[bt] < n * .1) bt--;
        var ys = Math.round(t + (bt - t) * .6), xs = []; for (var y4 = ys - 2; y4 <= ys + 2; y4++) if (ext[y4] && ext[y4][1] > ext[y4][0]) xs.push(ext[y4]);
        if (!xs.length) return null; var l = Math.min.apply(null, xs.map(function (e2) { return e2[0]; })), r = Math.max.apply(null, xs.map(function (e2) { return e2[1]; }));   // Rumpfbreite unterhalb der Ärmel
        if (r - l < n * .15 || bt - t < h * .15) return null;
        return { l: l / n, t: t / h, w: (r - l) / n, h: (bt - t) / h };
      }
      var L0 = n, R0 = 0, T0 = h, B0 = 0; for (var y2 = 0; y2 < h; y2 += 2) for (var x2 = 0; x2 < n; x2 += 2) if (!isBg(px(x2, y2))) { if (x2 < L0) L0 = x2; if (x2 > R0) R0 = x2; if (y2 < T0) T0 = y2; if (y2 > B0) B0 = y2; }
      if (R0 - L0 < n * .2 || B0 - T0 < h * .2) return null; return { l: L0 / n, t: T0 / h, w: (R0 - L0) / n, h: (B0 - T0) / h };
    } catch (e) { return null; }   // Foto ohne CORS: Standardlage
  }
  // Lage der Motive: Textil – Positionen relativ zum Shirt (Brust, Rücken, Ärmel), sonst mittig in der Produktfläche im Maßstab der Produktgröße
  var TEX_REL = { positions_chest: [.68, .24], positions_chest_right: [.32, .24], positions_front: [.5, .42], positions_back: [.5, .42], positions_sleeve_left: [.95, .12], positions_sleeve_right: [.05, .12] };
  function pmkLayout() { var sts = document.querySelectorAll(".ps-pmk-ph .st"); if (sts.length > 1) { [].forEach.call(sts, function (x) { pmkLayout1(x); }); return; } pmkLayout1(sts[0]); }
  function pmkLayout1(st) {
    var bg = st && st.querySelector(".bg"); if (!bg) return;
    var go = function () { var tex = kind() === "textile", bx = prodBox(bg, tex), pm = prodMm(S.prod), pos = S.pmkPos || {};
      if (!bx) bx = tex ? { l: .3, t: .28, w: .4, h: .45 } : { l: .2, t: .2, w: .6, h: .6 };
      [].forEach.call(st.querySelectorAll(".ov"), function (ov) { var key = ov.getAttribute("data-pmkey"), sl = key.slice(S.prod.key.length + 1), aw = +ov.getAttribute("data-aw"), mv = pos[key] || [0, 0];
        var rel = tex ? (TEX_REL[sl] || [.5, .42]) : [.5, .5], wf = tex ? bx.w * aw / 500 : pm && pm.w ? bx.w * .9 * aw / pm.w : bx.w * .55;
        if (ov.classList.contains("full") && !(pm && pm.w)) wf = bx.w * .6;
        wf = Math.max(.06, Math.min(bx.w * .95, wf));
        var at = [bx.l + rel[0] * bx.w, bx.t + rel[1] * bx.h], mk = st.getAttribute("data-mk") ? (function (a) { return { cx: a[0], cy: a[1], w: a[2] }; })(st.getAttribute("data-mk").split(",").map(Number)) : (S.prod.capPos && S.prod.capPos[sl]) || S.prod.mock; if (mk) { wf = mk.w; at = [mk.cx, mk.cy]; } ov.setAttribute("data-at", at.join(","));   // eigenes Produkt (mock): genau auf der eingezeichneten Druckfläche
        ov.style.width = (wf * 100).toFixed(2) + "%"; ov.style.left = ((at[0] + mv[0]) * 100).toFixed(2) + "%"; ov.style.top = ((at[1] + mv[1]) * 100).toFixed(2) + "%"; ov.style.visibility = "visible"; }); };
    if (bg.complete && bg.naturalWidth) go(); else { bg.onload = go; bg.onerror = function () { bg.removeAttribute("crossorigin"); bg.onerror = null; bg.onload = go; bg.src = bg.src + (bg.src.indexOf("?") > -1 ? "&" : "?") + "nc=1"; }; }
  }
  // Motiv auf dem Foto verschieben (nur Ansicht)
  root.addEventListener("pointerdown", function (e) {
    var ov = e.target.closest && e.target.closest(".ps-pmk-ph .ov"); if (!ov || ov.classList.contains("capbox")) return; e.preventDefault();
    var st = ov.parentNode.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, l0 = parseFloat(ov.style.left), t0 = parseFloat(ov.style.top), key = ov.getAttribute("data-pmkey");
    try { ov.setPointerCapture(e.pointerId); } catch (er) {} ov.classList.add("drag");
    var mv = function (ev) { ov.style.left = Math.max(5, Math.min(95, l0 + (ev.clientX - x0) / st.width * 100)) + "%"; ov.style.top = Math.max(5, Math.min(95, t0 + (ev.clientY - y0) / st.height * 100)) + "%"; };
    var up = function () { ov.removeEventListener("pointermove", mv); ov.removeEventListener("pointerup", up); ov.removeEventListener("pointercancel", up); ov.classList.remove("drag");
      var at = String(ov.getAttribute("data-at") || "0.5,0.5").split(",").map(Number); S.pmkPos = S.pmkPos || {}; S.pmkPos[key] = [parseFloat(ov.style.left) / 100 - at[0], parseFloat(ov.style.top) / 100 - at[1]]; };
    ov.addEventListener("pointermove", mv); ov.addEventListener("pointerup", up); ov.addEventListener("pointercancel", up);
  });
  function checksHtml(list) { return list && list.length ? '<ul class="ps-checks">' + list.map(function (c) { return '<li class="' + esc(c.level) + '">' + esc(c.text) + "</li>"; }).join("") + "</ul>" : ""; }
  function field(id, label, val, attrs, hint) { return '<div class="ps-field"><label for="' + id + '">' + label + '</label><input id="' + id + '" name="' + id + '" value="' + esc(val || "") + '" ' + (attrs || "") + ">" + (hint || "") + "</div>"; }
  function vAddress() {
    var c = S.customer, co = S.ctype === "company";
    var uidHint = S.uidRes ? (S.uidRes.valid ? '<span class="hint ok">✓ gültig' + (S.uidRes.name ? " – " + esc(S.uidRes.name) : "") + "</span>" : '<span class="hint bad">' + esc(S.uidRes.why || "UID ungültig") + "</span>") : (LANG === "fr" ? '<span class="hint">Obligatoire – vérifié automatiquement dans VIES (UE). Prix HT, opération triangulaire : TVA autoliquidée par le destinataire. Paiement en ligne avant production.</span>' : LANG === "cs" ? '<span class="hint">Povinné – automaticky ověřujeme v databázi EU VIES. Ceny bez DPH (třístranný obchod), platba předem online.</span>' : LANG === "et" ? '<span class="hint">Kohustuslik – kontrollime automaatselt ELi andmebaasis VIES. Hinnad ilma KM-ta (kolmnurktehing), ettemaks veebis.</span>' : LANG === "it" ? '<span class="hint">Obbligatoria – verificata automaticamente nella banca dati UE VIES. Prezzi IVA esclusa (operazione triangolare), pagamento anticipato online.</span>' : LG && LG.hint ? '<span class="hint">' + esc(LG.hint) + "</span>" : (c.country || "AT") === "CZ" ? '<span class="hint">Pflicht für Lieferung nach Tschechien (CZ…) – wird automatisch in der EU-Datenbank VIES geprüft. Preise netto ohne USt, Bezahlung vorab online.</span>' : (c.country || "AT") === "FR" ? '<span class="hint">Pflicht für Lieferung nach Frankreich (FR…) – wird automatisch in der EU-Datenbank VIES geprüft. Preise netto ohne USt, Bezahlung vorab online.</span>' : CC_DE[c.country || "AT"] ? '<span class="hint">' + esc(CC_DE[c.country][0]) + "</span>" : '<span class="hint">Mit gültiger UID: Kauf auf Rechnung möglich.</span>');
    return '<div class="ps-layout"><div class="ps-panel"><h2>Rechnungsadresse &amp; Kontakt</h2><p class="sub">' + (LANG === "fr" ? "Nous livrons à cette adresse – ou indiquez ci-dessous une autre adresse de livraison en France. Boutique réservée aux entreprises disposant d'un n° de TVA intracommunautaire français (FR…) ; opération triangulaire, la TVA est autoliquidée par le destinataire. Paiement en ligne avant production." : LANG === "cs" ? "Doručíme na tuto adresu – nebo níže uveďte jinou dodací adresu v České republice. E-shop je určen pouze firmám s platným českým DIČ (CZ…); jde o třístranný obchod, daň odvede příjemce plnění. Platba předem online." : LANG === "et" ? "Tarnime sellele aadressile – või märkige allpool muu tarneaadress Eestis. Pood on mõeldud ainult kehtiva Eesti KMKR numbriga (EE…) ettevõtetele; tegemist on kolmnurktehinguga, käibemaksu tasub soetaja. Ettemaks veebis." : LANG === "it" ? "Consegniamo a questo indirizzo – oppure indichi qui sotto un altro indirizzo di consegna in Italia. Negozio riservato alle aziende con partita IVA italiana valida (IT…); operazione triangolare, l'IVA è assolta dal destinatario (inversione contabile). Pagamento anticipato online." : LG && LG.sub ? LG.sub : "Geliefert wird an diese Adresse – oder unten eine andere Lieferadresse angeben. Wir liefern innerhalb Österreichs – und an Firmen mit UID des Landes nach Tschechien (CZ…), Frankreich (FR…), Estland (EE…), Italien (IT…), Spanien (ES…), Polen (PL…), Portugal (PT…), Schweden (SE…), Dänemark (DK…), Belgien (BE…), Finnland (FI…), in die Slowakei (SK…), nach Ungarn (HU…), Slowenien (SI…), Kroatien (HR…), Rumänien (RO…), Bulgarien (BG…), Griechenland (EL…), Lettland (LV…), Litauen (LT…), Irland (IE…), Malta (MT…), Zypern (CY…) und Luxemburg (LU…).") + '</p><form class="ps-form" id="psAddr" novalidate autocomplete="on">' + (S.me ? "" : '<p class="ps-acct-hint">Schon Kunde? <button type="button" class="ps-link" data-act="konto">Anmelden</button> – deine Adresse wird automatisch übernommen.</p>') +
      (FRS ? "" : '<div class="ps-seg" role="group" aria-label="Kundentyp"><button type="button" data-ctype="private" aria-pressed="' + !co + '">Privat</button><button type="button" data-ctype="company" aria-pressed="' + co + '">Firma</button></div>') +
      (co ? '<div class="ps-row2">' + field("company", "Firma *", c.company, 'autocomplete="organization" required') + '<div class="ps-field"><label for="uid">' + (LANG === "fr" ? "N° de TVA intracommunautaire (FR…) *" : LANG === "cs" ? "DIČ (CZ…) *" : LANG === "et" ? "KMKR number (EE…) *" : LANG === "it" ? "Partita IVA (IT…) *" : LG && LG.uidLCc && LG.uidLCc[curCountry()] ? LG.uidLCc[curCountry()] : LG && LG.uidL ? LG.uidL : (c.country || "AT") !== "AT" ? "UID-Nummer *" : "UID-Nummer") + '</label><div class="ps-uidrow"><input id="uid" name="uid" value="' + esc(S.uid) + '" placeholder="' + (LANG === "fr" ? "p. ex. FR12345678901" : LANG === "cs" ? "např. CZ12345678" : LANG === "et" ? "nt EE123456789" : LANG === "it" ? "es. IT12345678901" : LG && LG.uidCc && LG.uidCc[curCountry()] ? LG.uidCc[curCountry()] : LG && LG.uidPh ? LG.uidPh : (c.country || "AT") === "CZ" ? "z. B. CZ12345678" : (c.country || "AT") === "FR" ? "z. B. FR12345678901" : (c.country || "AT") === "EE" ? "z. B. EE123456789" : (c.country || "AT") === "IT" ? "z. B. IT12345678901" : CC_DE[c.country || "AT"] ? CC_DE[c.country][1] : "z. B. ATU12345678") + '" autocapitalize="characters"' + (FRS || (c.country || "AT") !== "AT" ? " required" : "") + '><button type="button" class="ps-btn small" data-act="uidcheck">Prüfen</button></div>' + uidHint + "</div></div>" : "") +
      '<div class="ps-row2">' + field("firstName", "Vorname *", c.firstName, 'autocomplete="given-name" required') + field("lastName", "Nachname *", c.lastName, 'autocomplete="family-name" required') + "</div>" +
      field("street", "Straße und Hausnummer *", c.street, 'autocomplete="street-address" required') +
      '<div class="ps-row2"><div class="ps-zipcity">' + field("zip", "PLZ *", c.zip, 'autocomplete="postal-code" inputmode="' + (/^(IE|MT|LV|LT|LU)$/.test(c.country || curCountry()) ? "text" : "numeric") + '" required') + field("city", "Ort *", c.city, 'autocomplete="address-level2" required') + '</div><div class="ps-field"><label for="country">Land *</label><select id="country" name="country" autocomplete="country">' + S.cat.countries.map(function (x) { return '<option value="' + x.code + '"' + ((c.country || "AT") === x.code ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select></div></div>" +
      '<div class="ps-row2">' + field("email", "E-Mail *", c.email, 'type="email" autocomplete="email" required', '<span class="hint">Für Bestellbestätigung, Rechnung und Sendungsverfolgung.</span>') + field("phone", "Telefon *", c.phone, 'type="tel" autocomplete="tel" required', '<span class="hint">Nur für den Paketdienst bzw. Rückfragen.</span>') + "</div>" +
      shipBox() +
      '<p class="ps-dsnote">Mit deiner E-Mail-Adresse gilt unsere <a href="/datenschutz#ds-druckshop" target="_blank" rel="noopener">Datenschutzerklärung</a>: Bestellst du nicht fertig, erinnern wir dich per Mail an deinen Warenkorb, und nach der Lieferung bitten wir dich einmal um eine kurze Bewertung. Den Erinnerungen kannst du in jeder Mail mit einem Klick widersprechen, der Bewertungsbitte per Antwort.</p>' +
      acctBox() +
      '<div id="psAddrErr" class="ps-err" role="alert"></div></form><div class="ps-nav"><button type="button" class="ps-btn" data-go="4">Zurück zum Warenkorb</button><button type="button" class="ps-btn primary" data-act="next4">Weiter zur Kasse</button></div></div>' + cartAside() + "</div>";
  }
  // Abweichende Lieferadresse (Simon 13.11.2026): Rechnung an die Adresse oben, Print.com liefert an diese – nur sie geht an Print.com
  function shipBox() {
    var s = S.ship || (S.ship = { on: false, country: "AT" });
    return '<div class="ps-shipbox"><label class="ps-cb"><input type="checkbox" data-act="shipdiff"' + (s.on ? " checked" : "") + '><span><b>An eine andere Adresse liefern</b> – z. B. direkt an den Verein, das Lokal oder eine Filiale. Die Rechnung geht weiter an die Adresse oben.</span></label>' +
      (s.on ? '<fieldset class="ps-shipf"><legend>Lieferadresse</legend>' + field("s_company", "Firma / Verein", s.company, 'autocomplete="shipping organization"') +
        '<div class="ps-row2">' + field("s_firstName", "Vorname *", s.firstName, 'autocomplete="shipping given-name" required') + field("s_lastName", "Nachname *", s.lastName, 'autocomplete="shipping family-name" required') + "</div>" +
        field("s_street", "Straße und Hausnummer *", s.street, 'autocomplete="shipping street-address" required') +
        '<div class="ps-row2"><div class="ps-zipcity">' + field("s_zip", "PLZ *", s.zip, 'autocomplete="shipping postal-code" inputmode="numeric" required') + field("s_city", "Ort *", s.city, 'autocomplete="shipping address-level2" required') + '</div><div class="ps-field"><label for="s_country">Land *</label><select id="s_country" name="s_country">' + S.cat.countries.map(function (x) { return '<option value="' + x.code + '"' + ((s.country || "AT") === x.code ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select></div></div>" +
        field("s_phone", "Telefon vor Ort", s.phone, 'type="tel" autocomplete="shipping tel"', '<span class="hint">Für den Paketdienst – leer lassen, dann gilt deine Telefonnummer oben.</span>') + "</fieldset>" : "") + "</div>" +
      splitBox() +
      // Neutralversand (Simon 03.12.2026): Firmen stehen selbst als Absender auf dem Paket – kein FS-Creative-Name/-Logo, z. B. für Lieferungen direkt an die eigenen Kunden
      (S.ctype === "company" ? '<div class="ps-shipbox"><label class="ps-cb"><input type="checkbox" data-act="neutral"' + (S.neutral ? " checked" : "") + '><span><b>Neutralversand</b> – eure Firma steht als Absender auf dem Paket (Firmenname und Adresse von oben), ohne Hinweis auf FS Creative. Ideal, wenn wir direkt an eure Kunden liefern.</span></label></div>' : "");
  }
  function shipOf() { var s = S.ship; return s && s.on ? { company: s.company || "", firstName: s.firstName || "", lastName: s.lastName || "", street: s.street || "", zip: s.zip || "", city: s.city || "", country: s.country || "AT", phone: s.phone || "" } : null; }
  function mockHtml() {
    var pv = S.previews;
    if ((!pv || !pv.length) && imgOk(S.prod.img)) return '<div class="ps-mock photo"><img src="' + esc(S.prod.img) + '" alt=""><a class="ps-btn small" target="_blank" rel="noopener" href="/print/api/file/' + esc(S.file.fileId) + "?t=" + esc(S.file.token) + '&pdf=1">' + (isLogo() ? "Logo-PDF ansehen" : "Druck-PDF ansehen") + '</a><span class="cap">Beispielfoto – dein Motiv ' + (isLogo() ? "wird wie hochgeladen platziert" : "siehst du im PDF") + "</span></div>"; var k = S.prod.key, shp = shapeNow(), round = shp === "round", hexm = shp === "hex";
    if (!pv || !pv.length) return '<div class="ps-mock"><div style="text-align:center;color:rgba(255,255,255,.75)"><div style="font-size:42px">' + esc(S.prod.icon) + '</div><p style="margin:8px 0 12px">Hochgeladene Druckdatei</p><a class="ps-btn small" target="_blank" rel="noopener" href="/print/api/file/' + esc(S.file.fileId) + "?t=" + esc(S.file.token) + '&pdf=1">PDF in voller Größe ansehen</a></div></div>';
    var wall = k === "plakate" || k === "rollups", sz = sizeOf() || { w: 1, h: 1 };
    var wpct = k === "visitenkarten" ? 46 : k === "aufkleber" ? 38 : k === "rollups" ? 22 : 40;
    var sheet = function (src, cls) { return '<div class="sheet ' + (cls || "") + (round ? " round" : hexm ? " hex" : "") + '" style="width:' + (sz.w >= sz.h ? wpct * 1.25 : wpct) + '%"><img src="' + src + '" alt=""></div>'; };
    return '<div class="ps-mock' + (wall ? " wall" : "") + '" role="img" aria-label="Vorschau deiner Drucksache">' + (pv[1] && !wall ? sheet(pv[1], "back") : "") + sheet(pv[0]) + (k === "rollups" ? '<div class="stand" style="width:' + (wpct + 6) + '%"></div>' : "") + '<span class="cap">Vorschau – Farben am Bildschirm können vom Druck abweichen</span></div>';
  }
  function cartAside() {
    var co = S.ctype === "company", t = cartTotals();
    return '<aside class="ps-price" id="psPrice" aria-live="polite"><h3>Warenkorb</h3><ul class="ps-mini">' + S.cart.map(function (x) { return "<li><span>" + esc(x.title) + " · " + (+x.n || +x.copies || 0).toLocaleString(NLOC) + "\u00a0" + (x.unit || "Stk.") + "</span><b>" + (x.price ? eur(itemTotal(x, co)) : "…") + "</b></li>"; }).join("") +
      svcList().map(function (s0) { return "<li><span>" + (s0.v === "graphic" ? "Grafikaufbereitung" : "Profi-Datencheck") + "</span><b>" + eur(co ? s0.g / (1 + s0.r / 100) : s0.g) + "</b></li>"; }).join("") + splitLi(co) + crLi(co) + "</ul>" +
      '<div class="sum' + (S.quoting ? " loading" : "") + '">' + eur(co ? t.net : t.gross) + "<small>" + (isAbroad() ? "netto, ohne USt" : co ? "exkl. USt" : "inkl. USt") + "</small></div>" + '<p class="note">' + shipNote() + '</p>' +
      (S.step === 5 ? '<button type="button" class="ps-btn primary ps-pcta" data-act="next4">Weiter zur Kasse →</button>' : S.step === 6 ? '<button type="button" class="ps-btn primary ps-pcta" data-act="order"' + (S.busy || S.quoting ? " disabled" : "") + ">" + "Zahlungspflichtig bestellen</button>" : "") + "</aside>";   // Button-Lösung (§ 8 FAGG): Beschriftung muss die Zahlungspflicht nennen
  }
  function vCheckout() {
    var t = cartTotals(), c = S.customer, co = S.ctype === "company", invOk = co && S.uidRes && S.uidRes.valid && !isAbroad(), n = S.cart.length;   // Ausland: nur Vorkasse (Simon 16.12.2026)
    if (!S.payment) S.payment = S.cat.payments.mollie ? "mollie" : (invOk ? "invoice" : "");
    if (S.payment === "invoice" && !invOk) S.payment = S.cat.payments.mollie ? "mollie" : "";
    /* Intern (Simon 17.11.2026): im Cockpit angemeldet → ohne Bezahlung direkt an Print.com (Server prüft die Anmeldung selbst) */
    adminProbe();
    if (S.payment === "intern" && !S.isAdmin) S.payment = S.cat.payments.mollie ? "mollie" : (invOk ? "invoice" : "");
    var internPay = S.isAdmin ? '<label class="ps-radio"><input type="radio" name="pay" value="intern"' + (S.payment === "intern" ? " checked" : "") + '><span><b>Intern – ohne Bezahlung</b><small>Nur für dich (im Cockpit angemeldet): geht sofort an Print.com, keine Rechnung und keine Mails an den Kunden.</small></span></label>' : "";
    var lastDel = S.cart.reduce(function (m, x) { var d = x.price && x.price.deliveryDate; return d && d > m ? d : m; }, "");
    var money = S.quoting ? '<div class="total"><span><span class="ps-spin"></span> Preise werden bestätigt …</span><b></b></div>' : co ? '<div><span>Netto</span><b>' + eur(t.net) + "</b></div><div><span>" + (t.rate ? "zzgl. " + t.rate + " % USt" : isAbroad() ? "USt 0 % (Dreiecksgeschäft – Steuerschuld beim Empfänger)" : "USt (steuerfreie ig. Lieferung)") + "</span><b>" + eur(t.vat) + '</b></div><div class="total"><span>Gesamt</span><b>' + eur(t.gross) + "</b></div>"
      : '<div class="total"><span>Gesamt inkl. ' + (t.rate || 0) + " % USt und Versand</span><b>" + eur(t.gross) + "</b></div>";
    var items = '<ul class="ps-cart ps-cart-co">' + S.cart.map(function (x) { return "<li>" + itemThumb(x) + '<div class="ps-ci-bd"><b>' + esc(x.title) + "</b><span>" + esc(itemLine(x)) + '</span>' + sizeLine(x) + feeLine(x) + '<span class="ps-ci-f"><a class="ps-link" target="_blank" rel="noopener" href="/print/api/file/' + esc(x.fileId) + "?t=" + esc(x.fileToken) + '&pdf=1">Druck-PDF prüfen</a> · <button type="button" class="ps-link" data-act="cpages:' + esc(x.id) + '">Alle Seiten ansehen</button>' + (x.warn ? ' · <button type="button" class="ps-link ps-warnl" data-act="cwarn:' + esc(x.id) + '">⚠ Hinweise zur Datei ansehen</button>' : "") + '</span></div><div class="ps-ci-pr">' + (x.price ? "<b>" + eur(itemTotal(x, co)) + "</b>" : '<small>' + esc((S.cartErr || {})[x.id] || "…") + "</small>") + "</div></li>"; }).join("") + "</ul>";
    var addr = [c.company, c.firstName + " " + c.lastName, c.street, c.zip + " " + c.city, countryName(c.country || "AT")].filter(Boolean).join(", ");
    var saved = S.cart.reduce(function (a, x) { return a + (x.price && x.price.bonus ? +x.price.bonus.saved || 0 : 0); }, 0), dlab = (S.cart.filter(function (x) { return x.price && x.price.bonus; })[0] || { price: {} }).price.bonus;
    var warnN = S.cart.filter(function (x) { return x.warn; }).length;
    // Profi-Datencheck empfehlen (Wunsch Simon 06.11.2026: öfter anbieten) – bei Hinweisen zur Datei oder größerem Auftrag (ab 100 €), der Check kostet dann nur wenige Prozent
    var big = !S.quoting && t.gross >= 100, proRec = warnN || big, proPct = t.gross ? Math.max(1, Math.round(PRO_CHECK / t.gross * 100)) : 0;
    var mixed = S.cart.some(function (x) { return x.check && ckNorm(x.check) !== ckNorm(S.check); }), warnOpen = S.cart.filter(function (x) { return x.warn && itemCheck(x) === "self"; }).length;
    var perPos = n > 1 ? '<div class="ps-ckpos"><p class="ps-ckpos-h">' + (mixed ? "Individuell je Position:" : "Gilt für alle Positionen – oder je Position wählen:") + "</p>" + S.cart.map(function (x) { var v = itemCheck(x); if (x.noFile) return '<div class="ps-ckpos-r"><span>' + esc(x.title) + '</span><span class="pd-muted">unbedruckt – kein Datencheck</span></div>';
      return '<label class="ps-ckpos-r"><span>' + esc(x.title) + (x.warn ? ' <em class="ps-warnl">⚠</em>' : "") + '</span><select name="icheck" data-id="' + esc(x.id) + '">' +
        [["self", "Direkt freigeben · gratis"], ["pro", "Profi-Datencheck · " + eur(PRO_CHECK)], ["graphic", "Grafikaufbereitung · " + eur(GRAPHIC_CHECK)]].map(function (o) { return '<option value="' + o[0] + '"' + (v === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>"; }).join("") + "</div>" : "";
    var chk = '<fieldset class="ps-pay ps-check" style="border:0;padding:0"><legend class="ps-lbl">Datencheck</legend>' + (n > 1 ? '<p class="ps-ckpos-note">Der Aufpreis gilt je Position mit Datencheck.</p>' : '') +
      '<label class="ps-radio"><input type="radio" name="check" value="self"' + (!mixed && S.check !== "pro" && S.check !== "graphic" ? " checked" : "") + '><span><b>Direkt freigeben · gratis</b><small>Schnellste Lieferung – die automatische Prüfung ' +
        (warnN ? "hat bei " + warnN + (warnN === 1 ? " Position Hinweise." : " Positionen Hinweise.") : "hat nichts gefunden.") + "</small></span></label>" +
      '<label class="ps-radio"><input type="radio" name="check" value="pro"' + (!mixed && S.check === "pro" ? " checked" : "") + '><span><b>Profi-Datencheck · ' + eur(PRO_CHECK) + (proRec ? ' <em class="ps-rec">Empfohlen</em>' : "") + '</b><small>Simon sieht sich deine Daten persönlich an – Format, Beschnitt, Auflösung, Schriften und Farben – und meldet sich vor dem Druck, falls etwas nicht passt. Ca. 1 Werktag länger.' + (weekendNow() ? ' <b>Übers Wochenende (Fr ab 16 Uhr) dauert die Prüfung etwas länger – meist bis Montag.</b>' : '') + '</small></span></label>' +
      '<label class="ps-radio"><input type="radio" name="check" value="graphic"' + (!mixed && S.check === "graphic" ? " checked" : "") + '><span><b>Datencheck mit Grafikaufbereitung · ' + eur(GRAPHIC_CHECK) + '</b><small>Deine Datei passt noch nicht ganz? Wir machen sie druckfertig (Format, Beschnitt, Auflösung, Farben, Schriften) und schicken sie dir vor dem Druck zur Freigabe – ca. 1–2 Werktage länger.</small></span></label>' +
      perPos + (warnOpen ? '<p class="ps-check-warn">⚠ Bei ' + warnOpen + (warnOpen === 1 ? " Datei gibt" : " Dateien gibt") + " es Hinweise. Wir empfehlen den Profi-Datencheck – oder, wenn du schon weißt, dass die Datei nicht passt, den Datencheck mit Grafikaufbereitung.</p>" :
        big && !anyCheck() ? '<p class="ps-check-tip">Tipp: Bei diesem Auftrag sind das nur ' + proPct + " % – dafür prüft ein Mensch jede Datei, bevor " + (t.gross >= 300 ? "die große Menge" : "alles") + " gedruckt wird.</p>" : "") + "</fieldset>";
    var vch = '<details class="ps-voucher"' + (S.voucher || S.voucherErr ? " open" : "") + '><summary class="ps-lbl">Gutscheincode einlösen</summary><div class="ps-uidrow"><input id="psVoucher" value="' + esc(S.voucher || "") + '" placeholder="z. B. WILLKOMMEN10" autocapitalize="characters" autocomplete="off"><button type="button" class="ps-btn small" data-act="voucher">' + (S.voucher ? "Ändern" : "Einlösen") + "</button>" + (S.voucher ? '<button type="button" class="ps-link" data-act="voucher:clear">entfernen</button>' : "") + "</div>" +
      (S.voucherErr ? '<span class="hint bad">' + esc(S.voucherErr) + "</span>" : S.voucherOk ? '<span class="hint ok">✓ ' + esc(S.voucherOk) + "</span>" : "") + "</details>";
    if (t.fee && !S.quoting) { var fx = function (g) { return eur(co ? g / (1 + (t.rate || 0) / 100) : g); };
      money = (t.nPro ? '<div><span>Profi-Datencheck' + (t.nPro > 1 ? " × " + t.nPro : "") + '</span><b>' + fx(t.nPro * PRO_CHECK) + "</b></div>" : "") + (t.nGra ? '<div><span>Grafikaufbereitung' + (t.nGra > 1 ? " × " + t.nGra : "") + '</span><b>' + fx(t.graSum) + "</b></div>" : "") + money; }
    if (t.cr && !S.quoting) money = '<div class="ps-save"><span>Probedruck-Gutschrift</span><b>− ' + eur(co ? t.cr.net : t.cr.gross) + "</b></div>" + money;
    if (t.split && !S.quoting) money = '<div><span>' + t.split.n + (t.split.n > 1 ? " zusätzliche Lieferadressen" : " zusätzliche Lieferadresse") + '</span><b>' + eur(co ? t.split.net : t.split.gross) + "</b></div>" + money;
    if (t.prot && !S.quoting) money ='<div><span>Sorglos-Schutz</span><b>' + eur(co ? t.protNet : t.prot) + "</b></div>" + money;
    var capN = S.cart.filter(function (x) { return x.price && x.price.bonus && x.price.bonus.capped; }).length,
      capMin = S.cart.filter(function (x) { return x.price && x.price.bonus && x.price.bonus.capped && x.price.bonus.best === false; }).map(function (x) { return x.title || "Position"; });
    if (saved > 0 && !S.quoting) money = '<div class="ps-save"><span>' + esc(dlab ? dlab.tier : "Rabatt") + '</span><b>− ' + eur(co ? saved : saved * (1 + (t.rate || 0) / 100)) + "</b></div>" + money;
    var capBest = capN - capMin.length;
    if (capMin.length && !S.quoting) money = '<p class="ps-bonus-tag best">★ ' + esc(dlab ? dlab.tier : "Rabatt") + " gilt nicht bzw. nur teilweise für: " + esc(capMin.join(", ")) + " – Preis bereits knapp kalkuliert (Mindestpreis)</p>" + money;
    if (capBest && !S.quoting) money = '<p class="ps-bonus-tag best">★ ' + (capBest === S.cart.length ? "Bester Preis – derzeit kein " + (saved > 0 ? "höherer " : "") + "Rabatt möglich" : capBest + " Position" + (capBest > 1 ? "en" : "") + " schon zum besten Preis – dort derzeit kein höherer Rabatt möglich") + "</p>" + money;
    var acct = S.me ? '<p class="pd-muted">Die Bestellung wird in deinem Kundenkonto (' + esc(S.me.email) + ") gespeichert.</p>" :
      (S.newAcct ? '<p class="pd-muted">✓ Mit der Bestellung wird dein Kundenkonto für ' + esc(c.email) + ' angelegt (Bestätigung per Code). <button type="button" class="ps-link" data-go="5">ändern</button></p>' : '<p class="pd-muted">Ohne Kundenkonto. <button type="button" class="ps-link" data-go="5">Kundenkonto anlegen</button></p>');
    /* Bestellübersicht vor dem Bezahlen (Simon 09.11.2026): nummerierte Abschnitte, rechts mitlaufende Zusammenfassung mit dem Bestellknopf */
    var sec = function (nr, title, body, right) { return '<section class="ps-co-sec"><div class="ps-co-sh"><span class="ps-co-n">' + nr + '</span><h3>' + title + '</h3>' + (right || "") + '</div>' + body + '</section>'; };
    var who = [c.company, (c.firstName + " " + c.lastName).trim()].filter(Boolean), dl = lastDel ? deDate(lastDel) : "";
    var sp = shipOf(), sWho = sp ? [sp.company, (sp.firstName + " " + sp.lastName).trim()].filter(Boolean) : [];
    var addrCard = '<div class="ps-co-addr"><div class="ps-co-card"><span class="ps-co-k">' + (sp || splitActive() ? "Rechnungsadresse" : "Liefer- &amp; Rechnungsadresse") + '</span><b>' + who.map(esc).join("<br>") + '</b><span>' + esc(c.street) + "<br>" + esc(c.zip + " " + c.city) + '<br>' + esc(countryName(c.country || "AT")) + '</span></div>' +
      (sp ? '<div class="ps-co-card"><span class="ps-co-k">Lieferadresse</span><b>' + sWho.map(esc).join("<br>") + '</b><span>' + esc(sp.street) + "<br>" + esc(sp.zip + " " + sp.city) + "<br>" + esc(countryName(sp.country || c.country || "AT")) + (sp.phone ? "<br>Tel. " + esc(sp.phone) : "") + "</span></div>" : "") +
      splitCards() + '<div class="ps-co-card"><span class="ps-co-k">Kontakt</span><span>' + esc(c.email) + (c.phone ? "<br>" + esc(c.phone) : "") + (co && S.uid ? "<br>UID " + esc(S.uid) : "") + '</span></div>' +
      (dl ? '<div class="ps-co-card ps-co-del"><span class="ps-co-k">Voraussichtlich bei dir</span><b>' + esc(dl) + '</b><span class="ps-dnote">ggf. auch erst am darauffolgenden Werktag · ' + (isAbroad() ? "Versand nach " + esc(countryName(curCountry())) : "Versand innerhalb Österreichs") + ' inklusive</span></div>' : "") + '</div>';
    return '<div class="ps-layout ps-co"><div class="ps-co-main"><div class="ps-panel ps-co-head"><h2>Bestellübersicht</h2><p class="sub">Noch einmal alles prüfen – gedruckt wird genau so, wie du es freigibst.</p></div>' +
      sec(1, "Deine Drucksachen", items, '<button type="button" class="ps-link" data-go="4">Warenkorb ändern</button>') +
      sec(2, "Lieferung", addrCard, '<button type="button" class="ps-link" data-go="5">ändern</button>') +
      sec(3, "Datencheck", chk + (co ? '<label class="ps-cb ps-protect"><input type="checkbox" data-protect' + (S.protect ? " checked" : "") + '><span><b>Sorglos-Schutz bei Transportschäden · ' + eur(protNet(S.cart.reduce(function (a, x) { return a + (x.price ? +x.price.net || 0 : 0) + (x.designFee ? +x.designFee.net || 0 : 0); }, 0))) + ' netto</b><small>Kommt etwas beim Transport beschädigt an, leisten wir Ersatz: leicht beschädigt 20 % Gutschrift · Teilschaden 80 % der unbrauchbaren Menge als Nachdruck oder Gutschrift · mehr als die Hälfte unbrauchbar: kompletter Nachdruck. Meldung binnen 48 Stunden mit Fotos. Für Firmen, 3 % vom Warenwert (mind. € 2,90, max. € 29). <a href="/print/agb" target="_blank" rel="noopener">Details in den AGB</a></small></span></label>' : "")) +
      sec(4, "Zahlung", internPay + (!co && S.cat.payments.mollie && !S.isAdmin ?'<div class="ps-pay1"><span class="ps-lbl">Zahlung</span><p><b>Online bezahlen</b> – Kreditkarte, Apple Pay, EPS u. a., sicher über Mollie</p></div>' : ('<fieldset class="ps-pay" style="border:0;padding:0"><legend class="ps-lbl">Zahlung</legend>' +
      '<label class="ps-radio' + (S.cat.payments.mollie ? "" : " dis") + '"><input type="radio" name="pay" value="mollie"' + (S.payment === "mollie" ? " checked" : "") + (S.cat.payments.mollie ? "" : " disabled") + '><span><b>Online bezahlen</b><small>Kreditkarte, Apple Pay, EPS u. a. – sicher über Mollie' + (S.cat.payments.mollie ? "" : " (gerade nicht verfügbar)") + "</small></span></label>" +
      (co ? '' : '<!--') + '<label class="ps-radio' + (invOk ? "" : " dis") + '"><input type="radio" name="pay" value="invoice"' + (S.payment === "invoice" ? " checked" : "") + (invOk ? "" : " disabled") + '><span><b>Rechnung (14 Tage)</b><small>' + (invOk ? "Für Firmen mit geprüfter UID – wir geben die Bestellung nach kurzer Prüfung frei." : isAbroad() ? "Bei Lieferung ins Ausland bezahlst du vorab online – die Produktion startet nach Zahlungseingang." : "Nur für Firmen mit gültiger UID-Nummer (bei der Lieferadresse eintragen und prüfen).") + "</small></span></label>" + (co ? "" : "-->") + "</fieldset>"))) +
      sec(5, "Bestätigen", acct + '<label class="ps-cb"><input type="checkbox" data-acc="proof"' + (S.accept.proof ? " checked" : "") + '><span><b>Druckdaten geprüft:</b> Ich habe Texte, Rechtschreibung, Bilder, Farben und Format ' + (n > 1 ? "aller " + n + " Positionen " : "") + "geprüft und gebe die Daten so zum Druck frei.</span></label>" +
      '<label class="ps-cb"><input type="checkbox" data-acc="terms"' + (S.accept.terms ? " checked" : "") + '><span>Ich akzeptiere die <a href="/print/agb" target="_blank" rel="noopener">AGB</a> und habe die <a href="/datenschutz" target="_blank" rel="noopener">Datenschutzerklärung</a> gelesen.</span></label>' +
      (FRS ? "" : '<label class="ps-cb ps-nlopt"><input type="checkbox" data-nl' + (S.nlOpt ? " checked" : "") + '><span><b>Freiwillig:</b> Ja, ich möchte jeden Montag Druck-Tipps und einmal im Monat einen 5-%-Code per E-Mail (Newsletter, jederzeit abbestellbar).</span></label>') +
      '<label class="ps-cb"><input type="checkbox" data-acc="fagg"' + (S.accept.fagg ? " checked" : "") + '><span>Ich nehme zur Kenntnis, dass bei Waren, die nach meinen Vorgaben angefertigt bzw. bedruckt werden, <b>kein Rücktrittsrecht</b> besteht (§ 18 Abs. 1 Z 3 FAGG).</span></label>' +
      '<div class="ps-err" id="psOrderErr" role="alert">' + esc(S.err) + '</div><div class="ps-nav"><button type="button" class="ps-btn" data-go="5">Zurück</button><button type="button" class="ps-btn primary ps-co-go" data-act="order"' + (S.busy || S.quoting ? " disabled" : "") + ">" + (S.busy ? '<span class="ps-spin"></span> Wird gesendet …' : (S.payment === "intern" ? "Intern bestellen (ohne Bezahlung)" : S.payment === "invoice" ? "Zahlungspflichtig bestellen" : "Zahlungspflichtig bestellen & bezahlen")) + "</button></div>" +
      '<p class="ps-terms">Mit dem Klick bestellst du verbindlich. Der Vertrag kommt mit unserer Bestellbestätigung per E-Mail zustande' + (S.payment === "invoice" ? ", bei Rechnungskauf mit der Freigabe" : "") + ".</p>") +
      '</div>' + coAside(money, vch, dl) + "</div>";
  }
  /* Zusammenfassung rechts (Handy: darunter) – Positionen, Summen, Gutschein, Bestellknopf (Button-Lösung § 8 FAGG), Vertrauenszeilen */
  function coAside(money, vch, dl) {
    var co = S.ctype === "company";
    return '<aside class="ps-price ps-co-aside" id="psPrice" aria-live="polite"><h3>Deine Bestellung</h3><ul class="ps-mini">' + S.cart.map(function (x) { return "<li><span>" + esc(x.title) + "<small>" + (+x.n || +x.copies || 0).toLocaleString(NLOC) + "\u00a0" + esc(x.unit || "Stk.") + "</small></span><b>" + (x.price ? eur(itemTotal(x, co)) : "…") + "</b></li>"; }).join("") + "</ul>" +
      '<div class="ps-co-ship"><span>Versand</span><b>gratis</b></div><div class="ps-sum ps-co-sum">' + money + "</div>" + vch +
      '<button type="button" class="ps-btn primary ps-pcta" data-act="order"' + (S.busy || S.quoting ? " disabled" : "") + ">" + (S.busy ? '<span class="ps-spin"></span> Wird gesendet …' : "Zahlungspflichtig bestellen") + "</button>" +
      '<ul class="ps-co-trust"><li>🔒 ' + (S.payment === "invoice" ? "Rechnung mit 14 Tagen Zahlungsziel" : "Sicher bezahlen über Mollie") + "</li>" + (dl ? "<li>🚚 Voraussichtlich bei dir am " + esc(dl) + "</li>" : "") + "<li>✓ " + (anyCheck() ? "Persönlicher Datencheck vor dem Druck" + (S.cart.every(function (x) { return itemCheck(x) !== "self"; }) ? "" : " (gewählte Positionen)") : "Automatischer Datencheck") + "</li><li>💬 Fragen? Wir helfen im Chat</li></ul></aside>";
  }

  // ── Ereignisse ──
  root.addEventListener("keydown", function (e) {
    if (e.target.id !== "psHomeQ") return; var sg = document.getElementById("psSug"), its = sg ? [].slice.call(sg.querySelectorAll(".ps-sug-it")) : [], cur = its.findIndex(function (b) { return b.getAttribute("aria-selected") === "true"; });
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!its.length) return; var nx = (cur + (e.key === "ArrowDown" ? 1 : its.length - 1)) % its.length; its.forEach(function (b, i) { b.setAttribute("aria-selected", String(i === nx)); }); return; }
    if (e.key === "Enter") { e.preventDefault(); if (cur > -1 && its[cur] && e.target.value.trim()) its[cur].click(); else { S.q = e.target.value.trim(); setPage("produkte"); } }
    if (e.key === "Escape" && sg) { sg.hidden = true; }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && S.dd) { var k = S.dd; S.dd = ""; S.ddInfo = ""; render(); var b = root.querySelector('[data-dd="' + k + '"]'); if (b) b.focus(); } });
  document.addEventListener("click", function (e) { if (S.dd && e.target.isConnected && !root.contains(e.target)) { S.dd = ""; S.ddInfo = ""; render(); } });   // isConnected: Klick im Shop hat neu gerendert → nicht „außerhalb“
  root.addEventListener("click", function (e) {
    var tsb = e.target.closest("[data-tstep]");
    if (tsb) { var tv = tsb.getAttribute("data-tstep").split("|"), cur0 = S.textile.sizes[tv[0]] || 0, nv = Math.max(0, Math.min(5000, cur0 + (+tv[1]) * (cur0 >= 50 ? 5 : 1))); if (nv) S.textile.sizes[tv[0]] = nv; else delete S.textile.sizes[tv[0]];
      var inp = root.querySelector('[data-tsize="' + tv[0] + '"]'); if (inp) { inp.value = nv || ""; inp.closest(".ps-size").classList.toggle("on", !!nv); } renderPrice(); loadPrice(); return; }
    var dm = e.target.closest("[data-dim],[data-dimswap]");
    if (dm && S.prod && S.prod.custom && !isCustom()) { S.sel.size = "custom"; S.autoFix = null; }
    if (dm) { var wh = dm.hasAttribute("data-dim") ? dm.getAttribute("data-dim").split("x") : [S.custom.h, S.custom.w]; if (String(wh[0]) === String(S.custom.w) && String(wh[1]) === String(S.custom.h)) return;
      S.custom.w = String(wh[0]); S.custom.h = String(wh[1]); if (S.file || S.mot.files.length) { S.file = null; S.previews = null; motReset(true); toast("Format geändert – bitte die Gestaltung bzw. Datei erneut prüfen."); }
      var iw = document.getElementById("psW"), ih = document.getElementById("psH"); if (iw) iw.value = S.custom.w; if (ih) ih.value = S.custom.h;
      [].forEach.call(document.querySelectorAll(".ps-dimc"), function (b) { var on = b.getAttribute("data-dim") === S.custom.w + "x" + S.custom.h; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); loadPrice(); return; }
    var pvt = e.target.closest("[data-pvtab]"); if (pvt) { S.pvTab = pvt.getAttribute("data-pvtab"); [].forEach.call(root.querySelectorAll("[data-pvtab]"), function (b) { b.setAttribute("aria-selected", b === pvt); }); [].forEach.call(root.querySelectorAll("[data-pane]"), function (x) { x.hidden = x.getAttribute("data-pane") !== S.pvTab; }); return; }
    var pmi = e.target.closest("[data-pmkimg]"); if (pmi) { S.pmkImg = +pmi.getAttribute("data-pmkimg"); pmkPaint(); return; }
    var pms = e.target.closest("[data-pmkside]"); if (pms) { S.pmkSide = +pms.getAttribute("data-pmkside"); [].forEach.call(root.querySelectorAll("[data-pmkside]"), function (b) { b.setAttribute("aria-pressed", b === pms); }); pmkPaint(); return; }
    var swa = e.target.closest("[data-swall]"); if (swa) { S.swAll = S.swAll || {}; S.swAll[swa.getAttribute("data-swall")] = 1; render(); return; }
    var mn = e.target.closest("[data-motn],[data-motbal],[data-moti]");
    if (mn) {
      if (mn.hasAttribute("data-motn")) { var nn = Math.max(1, Math.min(motMax(), +mn.getAttribute("data-motn"))); if (nn > S.copies) { toast("Mehr Motive als Stück geht nicht", true); return; } motSave(); S.mot.n = nn; S.mot.files = S.mot.files.slice(0, nn); S.mot.i = 0; motBalance(); render(); loadPrice(); return; }
      if (mn.hasAttribute("data-motbal")) { motBalance(); render(); return; }
      if (mn.hasAttribute("data-moti")) { motLoad(+mn.getAttribute("data-moti")); render(); return; }
    }
    var pb = e.target.closest("[data-preset]");
    if (pb) { var P0 = (window.__presets || []).filter(function (x) { return x.id === pb.getAttribute("data-preset"); })[0]; if (P0) { var had = !!S.file; S.sel = Object.assign({}, S.sel, P0.sel); if (P0.custom) S.custom = { w: P0.custom.w, h: P0.custom.h }; fixSel(); if (had) { S.file = null; S.previews = null; motReset(true); } toast("Paket „" + P0.name + "“ übernommen"); render(); loadPrice(); } return; }
    var alt = e.target.closest("[data-alt]");
    var wb = e.target.closest("[data-wish],[data-wishx]");
    if (wb) { if (wb.hasAttribute("data-wish") && S.wish && S.wish.items[+wb.getAttribute("data-wish")]) { S.sel = Object.assign({}, S.wish.items[+wb.getAttribute("data-wish")].sel); fixSel(); toast("Übernommen"); } S.wish = null; wishSeq++; render(); loadPrice(); return; }
    if (alt && S.alts && S.alts[+alt.getAttribute("data-alt")]) { var A = S.alts[+alt.getAttribute("data-alt")]; S.sel = Object.assign({}, A.sel); S.copies = A.copies; S.alts = null; S.priceErr = ""; if (S.file && !isLogo()) { S.file = null; S.previews = null; } toast("Übernommen: " + A.label); render(); loadPrice(); return; }
    var dc = e.target.closest("[data-ddcat]");
    if (dc) { var cv = dc.getAttribute("data-ddcat"), ci = cv.indexOf("|"); S.ddCat[cv.slice(0, ci)] = cv.slice(ci + 1); render(); var ds2 = root.querySelector(".ps-ddl.big .ps-dds"); if (ds2) ds2.scrollTop = 0; return; }
    if (e.target.closest("[data-own3d]")) { own3dPop(); return; }
    if (e.target.closest("[data-galzoom]")) { galPop(S.gal); return; }
    var gp = e.target.closest("[data-galpop]"); if (gp) { galPop(+gp.getAttribute("data-galpop")); return; }
    var opf = e.target.closest("[data-opf]");
    if (opf) { var ov = opf.getAttribute("data-opf"), oi = ov.lastIndexOf("|"); S.opf = S.opf || {}; S.opf[ov.slice(0, oi)] = ov.slice(oi + 1); render(); var op0 = root.querySelector(".ps-tile.open .ps-opf"); if (op0 && op0.getBoundingClientRect().top < 0) op0.scrollIntoView({ block: "start" }); return; }
    var dg = e.target.closest("[data-ddgrp]");
    if (dg) { var gv = dg.getAttribute("data-ddgrp"), gi = gv.indexOf("|"), gk = gv.slice(0, gi), gn = gv.slice(gi + 1), opn = dg.getAttribute("aria-expanded") !== "true", G0 = S.ddGrp[gk] = { _set: 1 }; if (opn) G0[gn] = true;   // Akkordeon: andere schließen
      var sc0 = root.querySelector(".ps-dds"), st0 = sc0 ? sc0.scrollTop : 0; render(); var sc1 = root.querySelector(".ps-dds"); if (sc1) sc1.scrollTop = st0; return; }
    var dd = e.target.closest("[data-dd],[data-ddpick],[data-ddinfo]");
    if (dd) {
      if (dd.hasAttribute("data-dd")) { var k0 = dd.getAttribute("data-dd"); S.dd = S.dd === k0 ? "" : k0; S.ddInfo = ""; render(); if (S.dd) { var q0 = root.querySelector(".ps-ddq"), se = root.querySelector(".ps-ddo.sel"); if (se) se.scrollIntoView({ block: "nearest" }); if (q0 && window.innerWidth > 700) q0.focus(); } return; }
      if (dd.hasAttribute("data-ddinfo")) { var iv = dd.getAttribute("data-ddinfo"), ii = iv.indexOf("|"); infoPop(iv.slice(0, ii), iv.slice(ii + 1)); return; }
      var pv = dd.getAttribute("data-ddpick"), i0 = pv.indexOf("|"), key = pv.slice(0, i0), val = pv.slice(i0 + 1); S.dd = key === "prop:size" && val === "custom" ? "fmtc" : ""; S.ddInfo = "";   // eigenes Format gewählt → Eingabe gleich offen
      if (key.indexOf("prop:") === 0) { var slug = key.slice(5), before = Object.assign({}, S.sel); setProp(slug, val); var ch = {}; Object.keys(S.sel).forEach(function (k) { if (k !== slug && S.sel[k] !== before[k]) ch[k] = S.sel[k]; }); if (Object.keys(ch).length) toast("Angepasst, damit es zusammenpasst: " + changesText(ch)); return; }
      if (key === "copies") { S.copies = +val; motBalance(); var qx = document.getElementById("psQty"); if (qx) qx.value = ""; render(); loadPrice(); return; }
      if (key === "urgency") { var uv = val.split("|"); S.urgency = uv[0]; S.dday = uv[1] || ""; S.urTouched = true; render(); loadPrice(); return; }   // Chip: Standardtag der Stufe, Tag in der Leiste: genau dieser Liefertag
      if (key === "pm") { S.pm = val; render(); loadPrice(); return; }
      return;
    }
    if (S.dd && !e.target.closest(".ps-ddl,.ps-cfgc,.ps-own,.ps-op")) { S.dd = ""; S.ddInfo = ""; render(); }
    var lk = e.target.closest("a[data-cat],a[data-prod]"); if (lk) { if (!S.cat || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); }   // Shop noch nicht geladen (Weihnachtsseite vom Server): normaler Link   // echte Links: Strg/Cmd-Klick öffnet neuen Tab
    var ct = e.target.closest("[data-cat]"); if (ct) { var cv0 = ct.getAttribute("data-cat").split("|"); navCat(cv0[0], cv0[1]); return; }
    var mkb = e.target.closest("[data-marke]"); if (mkb && S.cat) { e.preventDefault(); if (goBrand(mkb.getAttribute("data-marke"))) return; }
    var thb = e.target.closest("[data-thema],[data-themes]"); if (thb) { e.preventDefault(); S.theme = thb.getAttribute("data-thema") || "*"; S.group = ""; S.sub = ""; S.q = ""; S.cg = ""; setPage("produkte"); return; }
    var cgb = e.target.closest("[data-cg]"); if (cgb) { e.preventDefault(); S.cg = cgb.getAttribute("data-cg") || ""; S.flt = {};
      try { history.pushState({ pg: "produkte" }, "", "/print?produkte&kategorie=clothing-textile" + (S.sub ? "&unter=" + encodeURIComponent(S.sub) : "") + (S.cg ? "&auswahl=" + encodeURIComponent(S.cg.replace(":", "-")) : "")); } catch (er) {}
      render(); var cv = root.querySelector(".ps-cv-main"); if (cv) window.scrollTo({ top: Math.max(0, cv.getBoundingClientRect().top + window.scrollY - (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--nav-h"), 10) || 0) - 12) }); return; }
    var cgj = e.target.closest("[data-cgjump]"); if (cgj) { e.preventDefault(); var tg = document.getElementById(cgj.getAttribute("data-cgjump")); if (tg) window.scrollTo({ top: tg.getBoundingClientRect().top + window.scrollY - (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--nav-h"), 10) || 0) - 12, behavior: "smooth" }); return; }
    var fl = e.target.closest("[data-flt]"); if (fl) { var fk = fl.getAttribute("data-flt"); S.flt = S.flt || {}; if (!fk) S.flt = {}; else S.flt[fk] = !S.flt[fk]; var gg = document.getElementById("psGrid"); if (gg) { gg.innerHTML = gridHtml(); fromObserve(); } return; }
    if (e.target.closest("span.xm-hs")) e.preventDefault();   // Punkt auf der Weihnachts-Kachel: Produkt statt Weihnachtsseite
    var t = e.target.closest("[data-go],[data-prod],[data-act],[data-ctype],[data-group],[data-sub],[data-gal]"); if (!t || t.disabled) return;
    if (t.hasAttribute("data-go")) { e.preventDefault(); go(+t.getAttribute("data-go")); return; }
    if (t.hasAttribute("data-prod")) { var cq = t.getAttribute("data-copies"); pickProduct(t.getAttribute("data-prod"), function () { if (S.view === "xmas") S.view = ""; setCopies(cq); go(2); }); return; }
    if (t.hasAttribute("data-group")) { navCat(t.getAttribute("data-group"), ""); return; }
    if (t.hasAttribute("data-sub")) { navCat(S.group, t.getAttribute("data-sub")); return; }
    if (t.hasAttribute("data-gal")) { S.gal = +t.getAttribute("data-gal"); var gm = root.querySelector(".ps-gal .main img"), th = t.querySelector("img"), gn = root.querySelector(".ps-gal-n"); if (gm && th) gm.src = th.src.replace(/w=\d+/, "w=1000"); if (gn) gn.textContent = (S.gal + 1) + " / " + root.querySelectorAll("[data-gal]").length; root.querySelectorAll("[data-gal]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === t)); }); return; }
    if (t.hasAttribute("data-ctype")) { saveAddr(); S.ctype = t.getAttribute("data-ctype"); if (S.ctype === "private" && S.prod && isSmp(S.sel)) { S.sel.sample = "none"; if (S.copiesNoSample) { S.copies = S.copiesNoSample; S.copiesNoSample = null; } toast("Probedruck gibt es nur für Firmen – wir haben auf die Auflage umgestellt."); } if (S.ctype === "private") { S.uidRes = null; if (isAbroad()) { S.customer.country = "AT"; if (S.ship) S.ship.country = "AT"; toast("Privat liefern wir nur innerhalb Österreichs – Tschechien und Frankreich nur für Firmen mit UID."); } } reprice(); render(); return; }
    var a = t.getAttribute("data-act"), i = a.indexOf(":"), k = i > -1 ? a.slice(0, i) : a, v = i > -1 ? a.slice(i + 1) : "";
    if (k === "psheet") { openSheet(); return; }
    if (k === "remember") { rememberPop(); return; }
    if (k === "cfglink") { var lk = ""; try { lk = cfgLink(S.prod.key, cfgPack()); } catch (e2) {} if (!lk) return; copyText(lk).then(function () { toast("Link kopiert – damit öffnet jeder genau diese Konfiguration"); }, function () { window.prompt("Link kopieren:", lk); }); return; }
    if (k === "tovinyl") { var vh = S.vinylHint; if (!vh) return; S.vinylHint = null;
      pickProduct("sticker-vinyl", function () { Object.keys(vh.sel).forEach(function (s) { if (S.prod.props.some(function (pr) { return pr.slug === s && pr.options.some(function (o) { return o.slug === vh.sel[s]; }); })) S.sel[s] = vh.sel[s]; });
        S.custom = { w: String(vh.w), h: String(vh.h) }; S.copies = vh.n; S.mot = { n: 1, split: [], files: [], i: 0 }; fixSel(); S.presetBase = Object.assign({}, S.sel); render(); loadPrice(); toast("Vinyl-Aufkleber " + vh.w + " × " + vh.h + " mm, " + vh.n.toLocaleString(NLOC) + " Stk. übernommen"); });
      return; }
    if (k === "settier") { var tn = +v; if (tn > 0) { S.copies = tn; S.tierHint = null; var qx2 = document.getElementById("psQty"); if (qx2) qx2.value = ""; render(); loadPrice(); toast(tn.toLocaleString(NLOC) + "\u00a0Stück übernommen"); } return; }
    if (k === "xmall") { var xs = t.closest(".xm-sec"); if (xs) xs.classList.add("open"); t.remove(); return; }   // Weihnachtsabteilung (Handy): alle Ideen eines Themas
    if (k === "cwarn") { warnPop(v); return; }
    if (k === "brief") { briefPop(); return; }
    if (k === "bleedfix" && S.file) { var f0 = S.file; t.disabled = true; t.textContent = "Wird ergänzt …";
      (v === "mirror" ? edgeInsets(f0) : Promise.resolve(null)).then(function (ins) { return api("/print/api/file/bleed", { fileId: f0.fileId, token: f0.token, mode: v, insets: ins || undefined }); }).then(function (j) { if (!j.ok) { toast(j.error || "Nicht möglich", true); render(); return; }
        j.bleedMode = v; S.fileOrig = { file: f0, next: j.fileId }; S.file = j; S.previews = null; render(); pollPreflight(); toast("Beschnitt ergänzt ✓"); }).catch(function () { toast("Keine Verbindung", true); render(); }); return; }
    if (k === "adjpg") { S.adjPg = +v || 0; render(); return; }
    if (k === "adj" && S.file) { var pl0 = pagePl(S.file.place, adjPg(S.file));
      if (v === "auto") { S.adjPg = 0; adjApply({ mode: "auto", scale: 1, rotate: pl0.rotate || 0, bg: "white", fresh: true }); return; }   // „Alle Seiten einpassen“ (Simon 26.11.2026)
      if (v === "reset") { if (S.adjOrig && S.adjOrig.src === S.file.src) { S.file = S.adjOrig.file; S.previews = null; S.fileOrig = null; render(); pollPreflight(); toast("Zurückgesetzt – deine Datei wie vor dem Anpassen"); } else adjApply({ mode: "fill", scale: 1, rotate: 0, bg: "mirror" }); return; }
      adjApply(v === "fit" || v === "fill" ? { mode: v } : v === "rl" ? { rotate: (pl0.rotate || 0) - 90 } : { rotate: (pl0.rotate || 0) + 90 }); return; }
    if (k === "nobleed" && S.file) { var f1 = S.file; t.disabled = true; t.textContent = "Wird ausgeschaltet …";
      api("/print/api/file/nobleed", { fileId: f1.fileId, token: f1.token }).then(function (j) { if (!j.ok) { toast(j.error || "Nicht möglich", true); render(); return; }
        S.file = j; S.fileOrig = null; S.previews = null; render(); pollPreflight(); toast("Farben erweitern rückgängig gemacht – Datei wie hochgeladen"); }).catch(function () { toast("Keine Verbindung", true); render(); }); return; }
    if (k === "fundo" || k === "fredo") { fileStep(k === "fundo"); return; }
    if (k === "bleedundo" && S.fileOrig) { S.file = S.fileOrig.file; S.fileOrig = null; S.previews = null; render(); toast("Originaldatei wiederhergestellt"); return; }
    if (k === "moball") { S.mobAll = true; render(); toast("Alle Optionen werden angezeigt"); return; }
    if (k === "toorder") { var ob = root.querySelector('.ps-nav [data-act="order"]'), un = root.querySelector('.ps-cb input[data-acc]:not(:checked)'); var tg = un ? un.closest(".ps-cb") : ob; if (tg) { tg.scrollIntoView({ behavior: "smooth", block: "center" }); if (un) { tg.classList.add("ps-need"); setTimeout(function () { tg.classList.remove("ps-need"); }, 1600); } } return; }
    if (k === "psheetx") { closeSheet(); return; }
    // ohne Datei immer zur Auswahl (Designer oder Upload), nicht wieder direkt in den Upload
    if (k === "next2") { if (S.price && !S.priceBusy) { var n2 = function () { if (!S.file && S.mode === "upload") S.mode = ""; go(3); }; if (!mattPop(n2)) n2(); } else toast(S.priceBusy ? "Einen Moment – der Preis wird noch berechnet" : "Diese Ausführung ist so nicht bestellbar – bitte eine andere Option wählen", true); return; }   // nur mit gültigem, aktuellem Preis weiter
    if (k === "clearlogo") { delete S.logos[v]; S.file = null; render(); return; }
    if (k === "samelogo") { if (S.logos.area) { S.logos[v] = S.logos.area; S.file = null; render(); mergeLogos(); toast(v === "area2" ? "Gleiches Logo für die Rückseite ✓" : "Gleiches Logo übernommen ✓"); } return; }   // eigene Feuerzeuge: Rückseite = Logo der Vorderseite
    if (k === "texdesign") return openTexDesigner();
    if (k === "capdesign") return openCapDesigner();
    if (k === "capupload") { S.mode = ""; S.file = null; S.previews = null; render(); return; }
    if (k === "texscreen" || k === "textransfer") { var mm = S.prod.methods.filter(function (x) { return x.key === (k === "texscreen" ? "screen1" : "transfer"); })[0]; if (!mm) return; delete S.textile.pm; S.textile.method = mm.key; S.textile.positions = S.textile.positions.filter(function (x) { return mm.positions.indexOf(x) > -1; }); if (!S.textile.positions.length) S.textile.positions = [mm.positions[0]]; render(); loadPrice(); toast("Druckart: " + mm.label.replace(/ \(.*$/, "") + " – Preis wird neu berechnet"); return; }
    if (k === "mode") { if (v === "design") return openDesigner(); S.mode = v; if (v) stepPush(3, v); render(); var hb = document.getElementById("psHibox"); if (hb && hb.scrollIntoView) hb.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    if (k === "clearfile") { S.file = null; S.fileFront = null; S.backEdit = false; S.previews = null; S.mode = ""; render(); return; }
    if (k === "backedit") { S.backEdit = true; render(); return; }
    if (k === "backcancel") { S.backEdit = false; render(); return; }
    if (k === "backremove") { if (S.fileFront) { S.file = S.fileFront; S.fileFront = null; } S.backEdit = false; S.previews = null; S.pmkSide = 0; render(); return; }
    if (k === "editdesign") return openDesigner();
    if (k === "adjopen") { S.adjOpen = true; render(); return; }
    if (k === "upwho") { S.upWho = v; if (v === "graphic") S.capDesign = null; render(); if (v === "graphic") toast("Datenaufbereitung gewählt – lade dein Logo, eine Skizze oder ein Foto hoch ✓"); if (v === "pro") toast("Profi-Datencheck gewählt – wir prüfen deine Datei persönlich vor dem Druck ✓"); return; }   /* gilt nur für diese Position (cartAdd setzt it.check), nicht für den ganzen Warenkorb */
    if (k === "flip") { if (S.file) S.file.flip = v === "done" ? "done" : "auto"; render(); toast(v === "done" ? "Ok – deine Rückseiten bleiben so, wie sie sind" : "Wir drehen die Rückseiten für den Druck automatisch ✓"); return; }
    if (k === "fixbyus") { S.fixByUs = v === "1"; if (S.fixByUs && S.check !== "graphic") S.check = "pro"; render(); toast(S.fixByUs ? "Profi-Datencheck gewählt – wir richten deine Datei vor dem Druck ✓" : "Ok – bitte die rot markierten Punkte selbst korrigieren"); return; }
    if (k === "next3" && S.capMerge) { toast("Einen Moment – die Logo-Position wird gespeichert …"); S.capMerge.then(function () { t.click(); }); return; }
    if (k === "next3") { if (S.file && S.file.rebinding) { toast("Einen Moment – deine Datei wird für die neue Ausführung geprüft …"); return; } if (!S.file || blk(S.file)) return; if (coverNeed() && !(S.cover && !S.cover.blocked)) { toast("Bitte noch die Umschlag-Datei hochladen", true); return; } if (!S.price || S.priceBusy) { toast(S.priceBusy ? "Einen Moment – der Preis wird noch berechnet" : "Diese Ausführung ist so nicht bestellbar", true); return; }
      if (S.mot.n > 1 && motOk()) { motSave(); var miss = -1; for (var mi = 0; mi < S.mot.n; mi++) { var mf = S.mot.files[mi]; if (!mf || !mf.file || mf.file.blocked) { miss = mi; break; } }
        if (miss > -1) { motLoad(miss); toast("Jetzt Motiv " + (miss + 1) + " gestalten oder hochladen"); render(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
        if (motSum() !== +S.copies) { toast("Die Stückzahlen der Motive ergeben nicht die Gesamtanzahl – bitte in „Ausführung“ anpassen", true); return; } }
      cartAdd(); go(4); return; }
    if (k === "shop") { setPage(S.page === "produkte" ? "produkte" : "home"); return; }
    if (k === "searchall") { var hq = document.getElementById("psHomeQ"); S.q = hq ? hq.value.trim() : S.q; S.group = ""; S.sub = ""; setPage("produkte"); return; }
    if (k === "konto") { S.view = "konto"; render(); window.scrollTo({ top: 0 }); return; }
    if (k === "statusref") { var sp = v.split("|"); t.disabled = true; t.textContent = "wird aktualisiert …"; showStatus(sp[0], sp[1], 99, true); return; }
    if (k === "cfgsave") { cfgSave(); return; }
    if (k === "cfgshare") { cfgShare(); return; }
    if (k === "savdel") { savDel(v); return; }
    if (k === "savshare") { var sx = savedList().filter(function (x) { return x.id === v; })[0]; if (sx) shareLink(cfgLink(sx.product, sx.c), sx.title + " – FS Creative Druckshop", sx.title + " · " + (+sx.n || +sx.copies || 0).toLocaleString(NLOC) + "\u00a0" + (sx.unit || "Stk.") + (sx.sum ? " · " + sx.sum : "")); return; }
    if (k === "recentclr") { try { localStorage.removeItem("fsc-print-recent"); } catch (e) {} render(); return; }
    if (k === "stuview") { S.stuView = v === "1" ? 1 : 0; var vb9 = document.querySelector(".ps-stu-view"); if (vb9) vb9.classList.toggle("v3", !!S.stuView); document.querySelectorAll(".ps-stu [data-act^=stuview]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-act") === "stuview:" + v)); }); var sp9 = document.getElementById("psStuPages"); if (sp9) { sp9.removeAttribute("data-3d"); if (!S.stuView) sp9.innerHTML = '<div class="ps-stu-load"><span class="ps-spin"></span> Seiten werden geladen …</div>'; } studioPaint(); return; }
    if (k === "pfvbg") { S.pfvBg = v === "1"; var sp0 = document.getElementById("psStuPages"); if (sp0) sp0.classList.toggle("tr", S.pfvBg); document.querySelectorAll(".ps-stu [data-act^=pfvbg]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-act") === "pfvbg:" + v)); }); var pb = document.getElementById("psPfv"); if (pb) { pb.classList.toggle("tr", S.pfvBg); pb.querySelectorAll("[data-act^=pfvbg]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-act") === "pfvbg:" + v)); }); } return; }
    if (k === "cartstudio") { var cs0 = S.cart.filter(function (x) { return x.id === v; })[0]; if (cs0 && cs0.fileId) cartStudio(cs0); return; }
    if (k === "cartcfg") { var cc0 = S.cart.filter(function (x) { return x.id === v; })[0]; if (cc0 && (cc0.fileId || cc0.noFile || cc0.needFile)) cartStudio(cc0, 2); return; }
    if (k === "stucancel") {
      // Position aus dem Warenkorb geöffnet und Datei angepasst (Einpassen, Beschnitt …) → nicht stillschweigend verwerfen (Simon 17.11.2026)
      var ce1 = S.cartEdit && S.cart.filter(function (x) { return x.id === S.cartEdit; })[0], nx3 = document.querySelector('[data-act="next3"]');
      if (ce1 && nx3 && S.file && !S.file.noFile && S.file.fileId && S.file.fileId !== ce1.fileId && !S.file.blocked && window.confirm("Du hast deine Druckdatei angepasst.\n\n„OK“ – Änderung in den Warenkorb übernehmen\n„Abbrechen“ – Änderung verwerfen, die Position bleibt wie vorher")) { nx3.click(); return; }
      S.cartEdit = ""; S.file = null; S.previews = null; S.mode = ""; go(4); return; }
    if (k === "cartedit") { var ce = S.cart.filter(function (x) { return x.id === v; })[0]; if (!ce || !ce.draft) return; S.cartEdit = ce.id; loadDraft(ce.draft.id, ce.draft.t, ce); return; }
    if (k === "cpages") { pagesView(v); return; }
    if (k === "c3d") { cart3d(v); return; }
    if (k === "cqty") { var cq = S.cart.filter(function (c) { return c.id === v; })[0]; if (!cq || !cq.qtyNext) return; cq.copies = cq.n = cq.qtyNext.copies; delete cq.qtyNext; cq.price = null; S.cartErr = {}; cartSave(); requoteCart(); render(); toast("Anzahl auf " + cq.copies.toLocaleString(NLOC) + " Stk. geändert"); return; }   // Menge im Warenkorb nicht druckbar (ab 500 nur Offset) → nächste Menge
    if (k === "carttex") { var ct0 = S.cart.filter(function (x) { return x.id === v; })[0]; if (ct0 && ct0.fileId) cartTexDesigner(ct0); return; }
    if (k === "cartday") { cartDay(v); return; }
    if (k === "svcdel") { var sx = S.cart.filter(function (x) { return x.id === v; })[0]; if (sx) { sx.check = "self"; if (S.check !== "self" && S.cart.every(function (x) { return x.check; })) {} cartSave(true); render(); toast("Datencheck-Leistung entfernt"); } return; }
    if (k === "pgmove") { var pm = v.split("|"); movePage(+pm[0], +pm[0] + (+pm[1])); return; }
    if (k === "cartnofile") { if (!S.price || S.priceBusy) { toast(S.priceBusy ? "Einen Moment – der Preis wird noch berechnet" : "Diese Ausführung ist so nicht bestellbar", true); return; }
      S.file = { needFile: true, kind: "none", fileId: "", token: "", name: "Druckdatei folgt", checks: [], pages: 0 }; motReset(); cartAdd(); S.clLink = ""; go(4); return; }
    if (k === "cartup") { var cu0 = S.cart.filter(function (x) { return x.id === v; })[0]; if (cu0) cartStudio(cu0, 3); return; }
    if (k === "cartlinkcp") { copyText(S.clLink).then(function () { toast("Link kopiert ✓"); }, function () { window.prompt("Link kopieren:", S.clLink); }); return; }
    if (k === "cartlinkmk") { var ri = root.querySelector("[data-cl-repl]"); S.clRepl = ri ? ri.value.trim() : ""; S.clBusy = true; render();
      var its = S.cart.map(function (x) { var y = JSON.parse(JSON.stringify(x)); delete y.preview; delete y.price; if (y.motifs) y.motifs.forEach(function (m) { delete m.preview; }); return y; });
      fetch("/admin/api/print/cartlink", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: LANG || undefined, items: its, ship: splitLink(), replace: S.clRepl ? [S.clRepl] : undefined }) }).then(function (r) { return r.json(); }).then(function (j) {
        S.clBusy = false; if (!j.ok) { toast(j.error || "Link konnte nicht erstellt werden", true); render(); return; }
        S.clLink = j.short || j.url; S.clShip = 0; if (splitLink()) { S.clShip = S.ship.rows.length; S.ship.multi = false; S.ship.rows = null; splitStore(); } render(); copyText(S.clLink).then(function () { toast(j.replaced && j.replaced.length ? "Alter Link überschrieben – Link kopiert ✓" : "Warenkorb-Link erstellt und kopiert ✓"); }, function () { toast("Warenkorb-Link erstellt ✓"); });
      }).catch(function () { S.clBusy = false; toast("Keine Verbindung zum Cockpit – bist du angemeldet?", true); render(); }); return; }
    if (k === "cartdel") { S.cart = S.cart.filter(function (x) { return x.id !== v; }); cartSave(); render(); return; }
    if (k === "am") { S.acct.mode = v; S.acct.err = ""; S.acct.msg = ""; render(); return; }
    if (k === "acresend") { api("/print/api/account/resend", { email: S.acct.email, purpose: v }).then(function () { S.acct.msg = "Neuer Code ist unterwegs."; S.acct.err = ""; render(); }); return; }
    if (k === "aclogout") { api("/print/api/account/logout", {}).then(function () { S.me = null; S.orders = []; S.acct.mode = "login"; toast("Abgemeldet"); render(); }); return; }
    if (k === "atab") { S.acct.tab = v; S.acct.err = ""; S.acct.msg = ""; S.acct.form = ""; S.acct.typeOpen = false; render(); var an = root.querySelector(".ps-acct-nav"); if (an && an.getBoundingClientRect().top < 60) window.scrollTo({ top: Math.max(0, an.getBoundingClientRect().top + window.scrollY - 80), behavior: "instant" }); return; }
    if (k === "actype") { S.acct.typeOpen = v === "open"; S.acct.err = ""; S.acct.msg = ""; S.acct.form = ""; render(); return; }
    if (k === "draftdel" || k === "emailcancel") { api("/print/api/account/" + (k === "draftdel" ? "draft-del" : "email-cancel"), { id: v }).then(function (j) { if (j.ok) { S.me = j.customer; render(); } else toast(j.error || "Das hat nicht geklappt", true); }).catch(function () { toast("Keine Verbindung", true); }); return; }
    if (k === "reorder") { t.disabled = true; api("/print/api/account/reorder", { orderId: v }).then(function (j) { t.disabled = false;
        if (!j.ok) { toast(j.error || "Das hat nicht geklappt", true); return; }
        S.cart.push(j.item); cartSave(); S.view = ""; toast("„" + j.item.title + "“ liegt wieder im Warenkorb – Preis wird aktualisiert"); go(4); requoteCart(); try { history.pushState(null, "", "/print?warenkorb"); } catch (e) {} })
      .catch(function () { t.disabled = false; toast("Keine Verbindung", true); }); return; }
    if (k === "voucher") { var vi = document.getElementById("psVoucher"); S.cart.forEach(function (x) { delete x.probe; }); S.voucher = v === "clear" ? "" : (vi ? vi.value.trim().toUpperCase() : ""); S.voucherErr = ""; S.voucherOk = ""; requoteCart(); render(); return; }
    if (/^split(add|del-\d+)?$/.test(k)) { splitAct(k); return; }
    if (k === "shipdiff") { if (typeof saveAddr === "function") saveAddr(); S.ship = S.ship || { country: "AT" }; S.ship.on = !S.ship.on; if (S.ship.on) S.ship.multi = false; render(); if (S.ship.on) setTimeout(function () { var e = document.getElementById("s_company"); if (e) e.focus(); }, 30); return; }
    if (k === "neutral") { if (typeof saveAddr === "function") saveAddr(); S.neutral = !S.neutral; render(); return; }
    if (k === "newacct") { if (S.step === 5 && typeof saveAddr === "function") saveAddr(); var pw0 = document.getElementById("psNewPw"); if (pw0) S.newPw = pw0.value; S.newAcct = !S.newAcct; render(); if (S.newAcct) setTimeout(function () { var q = document.getElementById("psNewPw"); if (q) q.focus(); pwMeter(); }, 0); return; }
    if (k === "uidcheck") return uidCheck();
    if (k === "next4") return nextAddr();
    if (k === "order") return order();
    if (k === "retrypay") return retryPay(v);
    if (k === "ldz") return ldzPick(v);
    if (k === "grafik") return grafikReq(v, t);
  });
  root.addEventListener("change", function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute("data-pgin")) { var ppr = S.prod.props.filter(function (x) { return x.slug === "pages"; })[0]; if (!ppr) return; var want = parseFloat(e.target.value) || 0, po = optsOf(ppr), bestO = po[0];
      po.forEach(function (o) { if (Math.abs(parseFloat(o.slug) - want) < Math.abs(parseFloat(bestO.slug) - want)) bestO = o; }); setProp("pages", bestO.slug); return; }
    if (e.target.id === "psAdjS") { adjApply({ scale: +e.target.value / 100 }); return; }
    if (e.target.id === "psAdjW") { adjApply({ bg: e.target.checked ? "white" : "mirror" }); return; }
    if (e.target.hasAttribute && e.target.hasAttribute("data-sort")) { S.sort = e.target.value; var gs = document.getElementById("psGrid"); if (gs) { gs.innerHTML = gridHtml(); fromObserve(); } else render(); return; }
    var t = e.target;
    if (t.name && t.name.indexOf("prop:") === 0) { setProp(t.name.slice(5), t.value); return; }
    if (t.matches("select[data-prop]")) { setProp(t.getAttribute("data-prop"), t.value); return; }
    if (t.matches("[data-cartq]")) { var cx = S.cart.filter(function (x) { return x.id === t.getAttribute("data-cartq"); })[0], nq = Math.round(+String(t.value).replace(/\D/g, "")); if (!cx) return;
      if (!(nq >= 1 && nq <= 1e6)) { t.value = cx.copies; return; }
      /* Menge nur in den Schritten des Produkts (Simon 16.12.2026, z. B. Klebeband 540/576/612): ungültige Eingabe → nächste mögliche Menge (eher aufrunden) */
      var setQ = function (q) { if (q === +cx.copies) { t.value = q; return; } cx.copies = q; cx.n = q; cx.price = null; S.cartErr = {}; cartSave(); requoteCart(); render(); };
      api("/print/api/product?key=" + encodeURIComponent(cx.product), null, "GET").then(function (pj) { var pp = (pj && (pj.product || pj)) || {}, al = {};
        (pp.qty || []).filter(function (g) { return g && g.pm !== "sample" && (!cx.pm || cx.pm === "auto" || !g.pm || g.pm === cx.pm); }).forEach(function (g) {
          (g.summary || []).forEach(function (n) { al[+n] = 1; }); (g.ranges || []).forEach(function (r) { var st = Math.max(1, +r.step || 1), lo = +r.min, hi = +r.max; al[lo] = 1; al[hi] = 1;
            if (nq >= lo && nq <= hi) { var k = lo + Math.floor((nq - lo) / st) * st; al[k] = 1; if (k + st <= hi) al[k + st] = 1; } }); });
        var ls = Object.keys(al).map(Number); if (!ls.length) { setQ(nq); return; }
        // Kandidaten nach Abstand (bei Gleichstand aufrunden); die Stufen gelten nicht für jede Ausführung → der Reihe nach die erste Menge mit echtem Preis nehmen
        var cand = ls.concat(al[nq] ? [] : [nq]).sort(function (a, b) { var d = Math.abs(a - nq) - Math.abs(b - nq); return d || b - a; }).slice(0, 8), i = 0;
        var tryQ = function () { if (i >= cand.length) { setQ(nq); return; } var q = cand[i++];
          api("/print/api/price", { product: cx.product, sel: cx.sel, copies: q, urgency: cx.urgency, wish: cx.wish, pm: cx.pm, custom: cx.custom, textile: cx.textile, country: S.customer.country || "AT", zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "", voucher: S.voucher || "" }).then(function (j) {
            if (!j || !j.ok) { tryQ(); return; }
            if (q !== nq) toast("Diese Menge gibt es nur in festen Schritten – auf " + q.toLocaleString(NLOC) + " Stk. " + (q > nq ? "aufgerundet" : "abgerundet"));
            setQ(q); }).catch(function () { setQ(q); }); };
        tryQ(); }).catch(function () { setQ(nq); });
      return; }
    if (t.matches("select[data-copies]")) { S.copies = +t.value; var qx = document.getElementById("psQty"); if (qx) qx.value = ""; render(); loadPrice(); return; }
    if (t.matches("select[data-adjpg]")) { S.adjPg = +t.value || 0; render(); return; }   // Anpassen: Seite wählen (mehrseitige Dateien)
    if (t.matches("select[data-urgency]")) { S.urgency = t.value; S.dday = ""; render(); loadPrice(); return; }
    if (t.name === "copies") { S.copies = +t.value; var qi = document.getElementById("psQty"); if (qi) qi.value = ""; loadPrice(); return; }
    if (t.id === "psQty") { var n = parseInt(t.value, 10); if (n > 0) { S.copies = n; motBalance(); render(); loadPrice(); } return; }
    if (t.hasAttribute("data-motcount")) { var mc = Math.max(2, Math.min(motMax(), parseInt(t.value, 10) || 2)); if (mc > S.copies) { toast("Mehr Motive als Stück geht nicht", true); render(); return; } motSave(); S.mot.n = mc; S.mot.files = S.mot.files.slice(0, mc); S.mot.i = Math.min(S.mot.i, mc - 1); motLoad(S.mot.i); motBalance(); render(); loadPrice(); return; }
    if (t.hasAttribute("data-motsb")) { S.mot.sameBack = t.checked; render(); if (t.checked) applyBackAll(); return; }
    if (t.id === "psCBack" && t.files && t.files[0]) return uploadCommonBack(t.files[0]);
    if (t.hasAttribute("data-mots")) { S.mot.split[+t.getAttribute("data-mots")] = Math.max(1, parseInt(t.value, 10) || 1); render(); return; }
    if (t.id === "psW" || t.id === "psH") { S.custom[t.id === "psW" ? "w" : "h"] = t.value;
      if (!isCustom() && S.prod.custom && S.sel.size !== "custom") { var ow = document.getElementById("psW"), oh = document.getElementById("psH"), sz0 = sizeOf() || {}, f0 = S.prod.custom.unit === "cm" ? 10 : 1;
        if (!(ow && ow.value) || !(oh && oh.value)) { if (ow && !ow.value) ow.value = S.custom.w = String(Math.round((sz0.w || 148) / f0)); if (oh && !oh.value) oh.value = S.custom.h = String(Math.round((sz0.h || 210) / f0)); }
        S.custom.w = ow ? ow.value : S.custom.w; S.custom.h = oh ? oh.value : S.custom.h; S.sel.size = "custom"; S.autoFix = null; [].forEach.call(root.querySelectorAll(".ps-oc.on"), function (x) { x.classList.remove("on"); }); } if (S.file || S.mot.files.length) { S.file = null; S.previews = null; motReset(true); toast("Format geändert – bitte die Gestaltung bzw. Datei erneut prüfen."); } loadPrice(); return; }
    if (t.name === "tpm") { var tpS = t.getAttribute("data-pos"); S.textile.pm = Object.assign({}, S.textile.pm || {}); S.textile.pm[tpS] = t.value; texFixPm(); render(); loadPrice(); return; }
    if (t.name === "tmethod") { var p = S.prod, m = p.methods.filter(function (x) { return x.key === t.value; })[0]; delete S.textile.pm; S.textile.method = t.value; S.textile.positions = S.textile.positions.filter(function (x) { return m.positions.indexOf(x) > -1; }); if (!S.textile.positions.length) S.textile.positions = [m.positions[0]]; resetLogos(); render(); loadPrice(); return; }
    if (t.name === "tpos") { var ps = S.textile.positions.filter(function (x) { return x !== t.value; }); if (t.checked) ps.push(t.value); S.textile.positions = S.prod.positions.map(function (x) { return x.slug; }).filter(function (x) { return ps.indexOf(x) > -1; }); var pmB = JSON.stringify(S.textile.pm || {}); texFixPm(); resetLogos(); if (S.prod.methods.length > 1 && (pmB !== JSON.stringify(S.textile.pm || {}) || S.prod.positions.some(function (x) { return texPosM(x.slug).length > 1; }))) render(); loadPrice(); return; }
    if (t.hasAttribute("data-logo") && t.files && t.files[0]) return uploadFile(t.files[0], t.getAttribute("data-logo"));
    if (t.name === "urgency") { S.urgency = t.value; S.dday = ""; loadPrice(); return; }
    if (t.matches("[data-country]")) { S.customer.country = t.value; if (S.customer.zip && !zipRx(t.value).test(S.customer.zip)) S.customer.zip = ""; if (t.value !== "AT" && S.ctype !== "company") { S.ctype = "company"; toast(t.value === "FR" ? "Nach Frankreich liefern wir nur an Firmen mit französischer USt-ID (FR…) – Preise netto ohne USt." : t.value === "EE" ? "Nach Estland liefern wir nur an Firmen mit estnischer USt-ID (EE…) – Preise netto ohne USt." : t.value === "IT" ? "Nach Italien liefern wir nur an Firmen mit italienischer USt-ID (IT…) – Preise netto ohne USt." : CC_DE[t.value] ? CC_DE[t.value][2] : "Nach Tschechien liefern wir nur an Firmen mit tschechischer UID (CZ…) – Preise netto ohne USt."); render(); } loadPrice(); return; }
    if (t.id === "country" && t.closest("#psAddr")) { saveAddr(); if (S.ship) S.ship.country = t.value; if (t.value !== "AT" && S.ctype !== "company") { S.ctype = "company"; toast(t.value === "FR" ? "Nach Frankreich liefern wir nur an Firmen mit französischer USt-ID (FR…) – bezahlt wird vorab online." : t.value === "EE" ? "Nach Estland liefern wir nur an Firmen mit estnischer USt-ID (EE…) – bezahlt wird vorab online." : t.value === "IT" ? "Nach Italien liefern wir nur an Firmen mit italienischer USt-ID (IT…) – bezahlt wird vorab online." : CC_DE[t.value] ? CC_DE[t.value][3] : "Nach Tschechien liefern wir nur an Firmen mit tschechischer UID (CZ…) – bezahlt wird vorab online."); } S.uidRes = null; render(); reprice(); return; }
    if (t.id === "psFile" && t.files && t.files[0]) { if (multiMot() && t.files.length > 1) return uploadMotifs(t.files); return uploadFile(t.files[0], "", twoUp() && t.files[1] ? t.files[1] : null); }
    if (t.id === "psBack" && t.files && t.files[0]) return uploadBack(t.files[0]);
    if (t.id === "psCover" && t.files && t.files[0]) return uploadCover(t.files[0]);
    if (t.hasAttribute("data-pagein") && t.files && t.files[0]) return uploadPage(t.files[0], t.getAttribute("data-pagein"));
    if (t.id === "country" || t.id === "zip") { saveAddr(); reprice(); return; }
    if (t.id === "uid") { S.uid = t.value; S.uidRes = null; return; }
    if (t.name === "pay") { S.payment = t.value; render(); return; }
    if (t.id === "psPfvT") { S.pfvOff = !t.checked; pfvRender(); return; }
    if (t.id === "psStuEdges") { S.pfvOff = !t.checked; var sp1 = document.getElementById("psStuPages"); if (sp1 && S.file) sp1.setAttribute("data-key", S.file.fileId + (S.pfvOff ? ":0" : ":1")); studioPaint(); return; }
    if (t.hasAttribute && t.hasAttribute("data-numpick")) { var nk = t.getAttribute("data-numpick"), its = (DDI[nk] || []).filter(function (x) { return !x.off && /^\s*\d+/.test(String(x.name)); }), want = parseInt(t.value, 10); if (!its.length || !(want > 0)) return;
      var best = its.reduce(function (a, x) { var n = parseInt(String(x.name), 10); return !a || Math.abs(n - want) < Math.abs(a.n - want) ? { v: x.val, n: n } : a; }, null); if (best.n !== want) toast("Nächster möglicher Wert: " + best.n);
      if (nk.indexOf("prop:") === 0) { S.dd = ""; setProp(nk.slice(5), best.v); } return; }
    if (t.name === "check") { S.check = ckNorm(t.value); S.cart.forEach(function (x) { delete x.check; }); cartSave(true); render(); return; }
    if (t.name === "icheck") { var cx = S.cart.filter(function (x) { return x.id === t.getAttribute("data-id"); })[0]; if (cx) { cx.check = ckNorm(t.value); if (S.cart.every(function (x) { return itemCheck(x) === cx.check; })) { S.check = cx.check; S.cart.forEach(function (x) { delete x.check; }); } cartSave(true); render(); } return; }
    if (t.hasAttribute("data-acc")) { S.accept[t.getAttribute("data-acc")] = t.checked; return; }
    if (t.hasAttribute("data-nl")) { S.nlOpt = t.checked; return; }
    if (t.hasAttribute("data-protect")) { S.protect = t.checked; render(); return; }
  });
  root.addEventListener("input", function (e) {
    if (e.target && e.target.id === "psNewPw") { S.newPw = e.target.value; e.target.removeAttribute("aria-invalid"); var ae = document.getElementById("psAddrErr"); if (ae && /^Passwort/.test(ae.textContent)) ae.textContent = ""; pwMeter(); return; }
    if (e.target.id === "psAdjS") { var ao = document.getElementById("psAdjO"); if (ao) ao.textContent = e.target.value + " %"; return; }
    if (e.target.classList && e.target.classList.contains("ps-ddq")) { var qv = e.target.value.trim().toLowerCase(); root.querySelectorAll(".ps-ddo,.ps-oc").forEach(function (o) { o.hidden = !!qv && o.getAttribute("data-q").indexOf(qv) < 0; }); root.querySelectorAll(".ps-ddg").forEach(function (g) { g.hidden = !!qv; }); var dsx = root.querySelector(".ps-dds"); if (dsx) dsx.classList.toggle("q", !!qv); return; }
    var t = e.target;
    if (t.id === "psHomeQ") { var sg = document.getElementById("psSug"), hv = sugHtml(t.value); sg.innerHTML = hv; sg.hidden = !hv; t.parentNode.setAttribute("aria-expanded", String(!!hv)); heroAi(t.value); return; }
    if (t.id === "psQ") { S.q = t.value; var g = document.getElementById("psGrid"); if (g) { g.innerHTML = gridHtml(); fromObserve(); } return; }
    if (t.hasAttribute("data-tsize")) { var n = Math.max(0, Math.min(5000, parseInt(t.value, 10) || 0)); if (n) S.textile.sizes[t.getAttribute("data-tsize")] = n; else delete S.textile.sizes[t.getAttribute("data-tsize")]; renderPrice(); loadPrice(); return; }
  });
  function resetLogos() { var keep = {}; S.textile.positions.forEach(function (x) { if (S.logos[x]) keep[x] = S.logos[x]; }); S.logos = keep; S.file = null; }
  // Nicht lieferbare Kombinationen (Print.com lehnt ab, ohne dass eine Regel greift): merken, Option in diesem Zusammenhang sperren, letzte bestellbare Auswahl wiederherstellen
  var BAD = {};
  function badKey(sel) { return S.prod.key + "|" + JSON.stringify(Object.keys(sel).sort().map(function (k) { return [k, sel[k]]; })); }
  // Gewünschte, aber so nicht lieferbare Option: bis zu 4 Kombinationen suchen, in denen sie geht (eine andere Eigenschaft geändert, Material zuerst)
  var wishSeq = 0;
  /* Pop-up für Kombinationen, die so nicht gehen (Simon 10.12.2026: „nicht einfach umstellen, sondern über ein Pop-up – damit wird's verständlicher“):
     o = { title, html, btns: [{ label, primary, fn }], list: [{ label, price, fn }] | "busy", cancel, onCancel } */
  function choicePop(o) {
    var old = document.getElementById("psCPop"); if (old) old.remove();
    var d = document.createElement("div"); d.id = "psCPop"; d.className = "ps-mpop"; var co = S.ctype === "company";
    var draw = function () { var l = o.list;
      d.innerHTML = '<div class="ps-mpop-bg" data-cp="x"></div><div class="ps-mpop-c" role="dialog" aria-modal="true" aria-labelledby="psCpT"><h3 id="psCpT">' + esc(o.title) + "</h3>" + (o.html || "") +
        (l === "busy" ? '<p class="note"><span class="ps-spin"></span> Wir suchen passende Kombinationen …</p>' : l && l.length ? '<div class="ps-alts">' + l.map(function (a, i) { return '<button type="button" class="ps-alt" data-cl="' + i + '"><span>' + esc(a.label) + "</span>" + (a.price ? "<b>" + eur(co ? a.price.net : a.price.gross) + "</b>" : "") + "<small>Übernehmen →</small></button>"; }).join("") + "</div>" : l ? '<p class="note">' + esc(o.none || "Leider haben wir keine passende Kombination gefunden – frag uns gern im Chat.") + "</p>" : "") +
        '<div class="ps-mpop-b">' + (o.btns || []).map(function (b, i) { return '<button type="button" class="ps-btn' + (b.primary ? " primary" : "") + '" data-cp="' + i + '">' + esc(b.label) + "</button>"; }).join("") + '<button type="button" class="ps-btn" data-cp="x">' + esc(o.cancel || "Schließen") + "</button></div></div>";
      var f = d.querySelector(".ps-btn.primary,.ps-alt"); if (f) f.focus(); };
    var close = function () { d.remove(); document.removeEventListener("keydown", k0); }, k0 = function (e) { if (e.key === "Escape") { close(); if (o.onCancel) o.onCancel(); } };
    document.addEventListener("keydown", k0);
    d.addEventListener("click", function (e) { var a = e.target.closest("[data-cl]"), b = e.target.closest("[data-cp]");
      if (a && Array.isArray(o.list)) { var it = o.list[+a.getAttribute("data-cl")]; close(); if (it && it.fn) it.fn(); return; }
      if (!b) return; var v = b.getAttribute("data-cp"); close(); if (v === "x") { if (o.onCancel) o.onCancel(); return; } var bt = (o.btns || [])[+v]; if (bt && bt.fn) bt.fn(); });
    draw(); document.body.appendChild(d);
    return { set: function (pt) { Object.assign(o, pt); if (d.isConnected) draw(); }, close: close };
  }
  // Option braucht Änderungen an anderen Optionen → fragen statt still umstellen
  function comboAsk(slug, val, ch) {
    // Form gewählt (Beachflags u. ä.): Größe passt sich still an – die Größenliste darunter zeigt danach die Größen dieser Form (Simon 18.12.2026)
    var shp = shapeProp(); if (shp && shp.slug === slug && Object.keys(ch).every(function (k) { return k === "size"; })) { setProp(slug, val, true); return; }
    choicePop({ title: "Das geht nur mit einer Änderung", html: "<p>„" + esc(optName(slug, val)) + "“ (" + esc(propTitle(slug)) + ") ist nur in dieser Kombination lieferbar:</p><ul class=\"ps-cpop-l\">" +
      Object.keys(ch).map(function (k) { return "<li><b>" + esc(propTitle(k)) + ":</b> " + esc(optName(k, S.sel[k])) + " → <b>" + esc(optName(k, ch[k])) + "</b></li>"; }).join("") + "</ul>",
      btns: [{ label: "So übernehmen", primary: true, fn: function () { setProp(slug, val, true); } }], cancel: "Abbrechen – Auswahl behalten" });
  }
  // Option geht mit der aktuellen Auswahl gar nicht → Pop-up mit Kombinationen, in denen sie geht (mit Preis)
  function comboWish(slug, val, priced) {
    var nm = optName(slug, val), pp = choicePop({ title: "„" + nm + "“ geht so nicht", html: "<p>„" + esc(nm) + "“ (" + esc(propTitle(slug)) + ") ist mit deiner aktuellen Ausführung" + (priced ? " leider nicht lieferbar" : " nicht möglich") + ". Deine Auswahl bleibt unverändert" + " – oder wähle eine passende Kombination:</p>", list: "busy", cancel: "Auswahl behalten" });
    wishAlts({ slug: slug, val: val }, nm, function (found) {
      pp.set({ list: found.map(function (a) { return { label: a.label, price: a.price, fn: function () { S.sel = Object.assign({}, a.sel); fixSel(); S.wish = null; wishSeq++; toast("Übernommen"); render(); loadPrice(); } }; }) }); });
  }
  // Menge nicht druckbar (ab 500 Stk. nur Offset) → nächste mögliche Menge mit Preis anbieten
  function qtyPop(nx, msg) {
    var co = S.ctype === "company", n0 = (+S.copies).toLocaleString(NLOC);
    if (!nx) { choicePop({ title: "Diese Anzahl geht nicht", html: "<p>" + esc(msg || n0 + " Stk. können wir in dieser Ausführung nicht drucken.") + "</p>" }); return; }
    var n1 = nx.copies.toLocaleString(NLOC);
    choicePop({ title: "Diese Anzahl geht nicht", html: "<p><b>" + n0 + " Stk.</b> können wir in dieser Ausführung nicht drucken – die nächste mögliche Menge ist <b>" + n1 + " Stk.</b> zum Preis von <b>" + eur(co ? nx.net : nx.gross) + "</b> " + (co ? "exkl." : "inkl.") + " USt.</p>",
      btns: [{ label: n1 + " Stk. übernehmen", primary: true, fn: function () { S.copies = nx.copies; S.alts = null; S.priceErr = ""; render(); loadPrice(); } }], cancel: "Andere Anzahl wählen" });
  }
  function wishAlts(u, name, cb) {
    var p = S.prod, seq = ++wishSeq, base = Object.assign({}, S.sel), cands = [], found = []; base[u.slug] = u.val;
    p.props.slice().sort(function (a, b) { return (b.slug === "material") - (a.slug === "material"); }).forEach(function (pr) { if (pr.slug === u.slug || cands.length >= 4) return; var cur = S.sel[pr.slug], n = 0;
      bestOf(pr).concat(pr.options.map(function (o) { return o.slug; })).filter(function (v, i, a) { return v !== cur && a.indexOf(v) === i; }).some(function (v) {
        var t = Object.assign({}, base); t[pr.slug] = v; if (excluded(t) || BAD[badKey(t)]) return false;
        cands.push({ sel: t, label: (pr.title || pr.slug) + ": " + optName(pr.slug, v) }); return ++n >= 2 || cands.length >= 4; }); });
    if (!cands.length) { if (cb) cb([]); return; } if (!cb) { S.wish = { name: name, items: "busy" }; renderPrice(); }
    (function next(i) { if (seq !== wishSeq) return; if (i >= cands.length) { if (cb) return cb(found); S.wish.items = found; renderPrice(); if (found.length && window.innerWidth <= 900 && S.step === 2 && !document.getElementById("psSheet")) openSheet(); return; }   // Handy: Vorschläge gleich zeigen
      api("/print/api/price", Object.assign(cfgOf(), { sel: cands[i].sel, country: S.customer.country || S.country, zip: S.customer.zip || "", customerType: S.ctype, uid: S.ctype === "company" ? S.uid : "" }))
        .then(function (j) { if (j.ok) found.push(Object.assign(cands[i], { price: j.price })); else BAD[badKey(cands[i].sel)] = 1; }).catch(function () {}).then(function () { next(i + 1); }); })(0);
  }
  function wishHtml() { var w = S.wish; if (!w) return ""; var co = S.ctype === "company";
    if (w.items === "busy") return '<div class="ps-wish"><p>„' + esc(w.name) + '“ geht so nicht – wir suchen passende Kombinationen <span class="ps-spin"></span></p></div>';
    if (!w.items.length) return '<div class="ps-wish"><p>„' + esc(w.name) + '“ ist mit dieser Ausführung leider nicht lieferbar.</p></div>';
    return '<div class="ps-wish"><p>„' + esc(w.name) + '“ gibt es so:</p>' + w.items.map(function (a, i) { return '<button type="button" class="ps-alt" data-wish="' + i + '"><span>' + esc(a.label) + "</span><b>" + eur(co ? a.price.net : a.price.gross) + "</b><small>Übernehmen →</small></button>"; }).join("") + '<button type="button" class="ps-link" data-wishx="1">Ausblenden</button></div>'; }
  function setProp(slug, val, force) {
    if (!force && S.prod && String(S.sel[slug]) !== String(val)) { var ch = resolveWith(slug, val);   // Kombination geht nicht → Pop-up statt still umstellen (Simon 10.12.2026)
      if (ch === null) { comboWish(slug, val); return; }
      if (Object.keys(ch).length) { comboAsk(slug, val, ch); return; } }
    S.autoFix = null;
    var before = JSON.stringify(S.sel), lk = isLogo() ? logoKey() : ""; S.wish = null; wishSeq++;
    S.undo = S.good && S.good.key === S.prod.key ? { sel: JSON.parse(JSON.stringify(S.good.sel)), slug: slug, val: val } : null;   // zurück zur letzten Auswahl mit gültigem Preis
    S.sel[slug] = val; fixSel(slug);
    // Probedruck/Muster (z. B. Kartenset): gibt es nur als 1 Stück – Auflage auf 1, beim Zurückwechseln die vorige Auflage wieder (Simon 10.11.2026)
    if (slug === "sample") { if (/^sample_/.test(String(val))) { S.urgency = "standard"; S.dday = ""; if (+S.copies !== 1) S.copiesNoSample = S.copies; S.copies = 1; } else if (S.copiesNoSample) { S.copies = S.copiesNoSample; S.copiesNoSample = null; } }
    // nur Papier/Folie/Ecken/Rillung/Verpackung geändert → Datei bleibt gültig, kein neuer Abgleich (Simon 16.11.2026; gleiche Regel wie am Server: fileSelKey)
    var b0 = JSON.parse(before), freeOnly = Object.keys(Object.assign({}, b0, S.sel)).every(function (k) { return String(b0[k]) === String(S.sel[k]) || (/^(material|finish|bundle|sealed|individually_sealed|pallet_delivery|plano_delivery|rounded_corners|creasing|loop_stitches|type_glue|slitting|sample)$/.test(k) && !(k === "material" && /transpa|clear|glas|acryl|plexi|mesh|blockout/i.test(String(b0[k]) + " " + String(S.sel[k])))); });
    if ((S.file || S.mot.files.length) && !isLogo() && before !== JSON.stringify(S.sel) && !freeOnly) {
      if (S.file && S.file.kind === "upload" && S.file.fileId && !S.file.noFile && !(S.mot.n > 1)) fileRebind();   // Datei behalten und für die neue Ausführung neu prüfen (Simon 12.11.2026)
      else if (!(S.file && S.file.noFile)) { S.file = null; S.previews = null; motReset(true); toast("Ausführung geändert – bitte die Gestaltung bzw. Datei erneut prüfen."); } }
    if (isLogo() && kind() === "promo" && lk !== logoKey()) { S.logos = {}; S.file = null; }
    render(); loadPrice();
  }
  root.addEventListener("dragover", function (e) { var d = e.target.closest(".ps-drop"); if (d) { e.preventDefault(); d.classList.add("over"); } });
  root.addEventListener("dragleave", function (e) { var d = e.target.closest(".ps-drop"); if (d) d.classList.remove("over"); });
  root.addEventListener("drop", function (e) { var d = e.target.closest(".ps-drop"); if (!d) return; e.preventDefault(); d.classList.remove("over");
    var mv = e.dataTransfer.getData && e.dataTransfer.getData("text/x-pspage"); if (mv !== "" && mv != null && d.hasAttribute("data-pgi")) { movePage(+mv, +d.getAttribute("data-pgi")); return; }
    var fs = e.dataTransfer.files || [], f = fs[0]; if (!f) return; if (d.hasAttribute("data-cover")) return uploadCover(f); if (d.hasAttribute("data-cback")) return uploadCommonBack(f); if (d.hasAttribute("data-back")) return uploadBack(f); if (d.hasAttribute("data-page")) return uploadPage(f, d.getAttribute("data-page")); if (!d.hasAttribute("data-logo") && multiMot() && fs.length > 1) return uploadMotifs(fs); uploadFile(f, d.getAttribute("data-logo") || "", !d.hasAttribute("data-logo") && twoUp() && fs[1] ? fs[1] : null); });

  // Upload: Druckdatei bzw. Logo für eine Position (logo = Positions-Slug)
  // Lade-Fenster beim Hochladen: Fortschritt, danach „wird geprüft“
  // Lade-Fenster beim Hochladen (Simon 13.11.2026): Fortschritt mit MB + Restzeit; daneben klicken/Esc schließt nicht – raus nur über „Abbrechen“ (mit Rückfrage)
  var UPCUR = null, UPSTOP = false;
  function upGuard(on) {
    if (on && !upGuard.k) { upGuard.k = function (e) { if (document.getElementById("psUpPop") && e.key === "Escape") { e.stopPropagation(); e.preventDefault(); } }; upGuard.b = function (e) { e.preventDefault(); e.returnValue = ""; return ""; };
      document.addEventListener("keydown", upGuard.k, true); window.addEventListener("beforeunload", upGuard.b); }
    if (!on && upGuard.k) { document.removeEventListener("keydown", upGuard.k, true); window.removeEventListener("beforeunload", upGuard.b); upGuard.k = upGuard.b = null; }
  }
  function upCancel() {
    UPSTOP = true; var c = UPCUR; UPCUR = null; if (c) c.abort();
    [].forEach.call(document.querySelectorAll(".ps-prog, .ps-redo-p"), function (x) { x.hidden = true; });
    upPop("close"); toast("Upload abgebrochen.");
  }
  function upPop(state, pct, name) {
    var m = document.getElementById("psUpPop");
    if (state === "close") { if (m) m.remove(); upGuard(false); return; }
    if (!m) { m = document.createElement("div"); m.id = "psUpPop"; m.className = "ps-pop ps-uppop"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-live", "polite");
      m.innerHTML = '<div class="ps-pop-c ps-uppop-c" tabindex="-1"><div class="ps-uprings"><span class="ps-spin"></span></div><b data-upt></b><span class="pd-muted" data-upn></span>' +
        '<div class="ps-upbar"><i></i></div><small data-ups></small><small class="ps-uphint" data-uph></small>' +
        '<div class="ps-upact"><button type="button" class="ps-btn" data-upx>Abbrechen</button></div>' +
        '<div class="ps-upact" data-upq hidden><span>Upload wirklich abbrechen?</span><button type="button" class="ps-btn" data-upno>Weiter hochladen</button><button type="button" class="ps-btn ps-upyes" data-upyes>Ja, abbrechen</button></div></div>';
      document.body.appendChild(m); upGuard(true);
      m.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("button"); if (!t) return;
        if (t.hasAttribute("data-upx")) { t.parentNode.hidden = true; m.querySelector("[data-upq]").hidden = false; m.querySelector("[data-upno]").focus(); }
        else if (t.hasAttribute("data-upno")) { m.querySelector("[data-upq]").hidden = true; m.querySelector("[data-upx]").parentNode.hidden = false; }
        else if (t.hasAttribute("data-upyes")) upCancel(); });
      try { m.firstChild.focus({ preventScroll: true }); } catch (e) {} }
    var up = state === "up", c = UPCUR, mb = function (b) { return b >= 1e9 ? String(Math.round(b / 1e8) / 10).replace(".", ",") + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB"; }, st = up ? pct + " %" : "Format, Beschnitt, Seiten, Auflösung und Schriften – dauert nur ein paar Sekunden.";
    if (up && c && c.tot > 2e6) { st = mb(Math.min(c.loaded, c.tot)) + " von " + mb(c.tot) + " · " + pct + " %"; var el = (Date.now() - c.t0) / 1000, rest = c.loaded > 0 && el > 3 ? (c.tot - c.loaded) / (c.loaded / el) : 0;
      if (rest > 5) st += " · noch ca. " + (rest < 60 ? Math.ceil(rest / 5) * 5 + " Sek." : Math.ceil(rest / 60) + " Min."); }
    if (!up && c && c.tot > 50e6) st = "Große Datei – die Prüfung kann bis zu einer Minute dauern.";
    m.querySelector("[data-upt]").textContent = up ? "Datei wird hochgeladen …" : "Datei wird geprüft …";
    m.querySelector("[data-upn]").textContent = name || "";
    m.querySelector(".ps-upbar i").style.width = (up ? pct : 100) + "%";
    m.querySelector("[data-ups]").textContent = st;
    m.querySelector("[data-uph]").textContent = up ? "Bitte die Seite offen lassen, bis der Upload fertig ist." : "";
  }
  // Upload-Hülle wie XMLHttpRequest (open/setRequestHeader/upload.onprogress/onload/onerror/send/abort): bis 16 MB ein Aufruf wie bisher,
  // größere Dateien in 8-MB-Stücken an /print/api/chunk (Cloudflare nimmt je Anfrage max. 500 MB) – bei Verbindungsabbruch automatisch weiter ab dem letzten Stück
  var UP_MAX = 500e6;
  function upXhr() {
    var o = { upload: {}, h: {}, status: 0, responseText: "", dead: false, cur: null, loaded: 0, tot: 0, t0: Date.now() };
    o.open = function (m, u) { o.m = m; o.u = u; };
    o.setRequestHeader = function (k, v) { o.h[k] = v; };
    o.abort = function () { if (o.dead) return; o.dead = true; if (o.cur) try { o.cur.abort(); } catch (e) {}
      if (o.cid) fetch("/print/api/chunk/" + o.cid + "?k=" + o.ck, { method: "DELETE", headers: { "X-Print-Shop": "1" }, credentials: "same-origin" }).catch(function () {});
      if (o.onabort) o.onabort(); };
    var prog = function (n) { o.loaded = n; if (o.upload.onprogress && !o.dead) o.upload.onprogress({ lengthComputable: true, loaded: n, total: o.tot }); };
    var req = function (m, u, h, body, onp) { return new Promise(function (ok, no) { var x = new XMLHttpRequest(); o.cur = x; x.open(m, u); Object.keys(h).forEach(function (k) { x.setRequestHeader(k, h[k]); });
      if (onp) x.upload.onprogress = onp; x.onload = function () { ok(x); }; x.onerror = function () { no(new Error("net")); }; x.onabort = function () { no(new Error("abort")); }; x.send(body); }); };
    var fin = function (x) { if (o.dead) return; if (UPCUR === o) UPCUR = null; o.status = x.status; o.responseText = x.responseText; if (o.onload) o.onload(); };
    var err = function () { if (o.dead) return; if (UPCUR === o) UPCUR = null; if (o.onerror) o.onerror(); };
    var js = function (x) { try { return JSON.parse(x.responseText || "{}"); } catch (e) { return {}; } };
    o.send = function (f) {
      UPCUR = o; UPSTOP = false; o.tot = f ? f.size : 0; o.t0 = Date.now();
      if (!f || f.size <= 16 * 1048576) { req(o.m, o.u, o.h, f, function (ev) { if (ev.lengthComputable) prog(ev.loaded); }).then(function (x) { if (o.upload.onload) o.upload.onload(); fin(x); }, err); return; }
      req("POST", "/print/api/chunk", { "X-Print-Shop": "1", "X-Upload-Size": String(f.size) }, null).then(function (x0) {
        var j = js(x0); if (!j.ok) return fin(x0);   // Fehlermeldung (z. B. zu groß) geht an den Aufrufer
        o.cid = j.id; o.ck = j.k; var ch = j.chunk || 8 * 1048576, tries = 0, base = "/print/api/chunk/" + j.id + "?k=" + j.k;
        var retry = function (off) { if (o.dead) return; if (++tries > 10) return err();
          setTimeout(function () { if (o.dead) return; req("GET", base, { "X-Print-Shop": "1" }, null).then(function (x) { var r = js(x); if (r.ok) next(r.got); else if (x.status === 404) fin(x); else retry(off); }, function () { retry(off); }); }, Math.min(20000, 1000 * Math.pow(2, tries - 1))); };
        var next = function (off) {
          if (o.dead) return;
          if (off >= f.size) { prog(f.size); var h = {}; Object.keys(o.h).forEach(function (k) { h[k] = o.h[k]; }); h["X-Print-Chunk"] = j.id; h["X-Print-Chunk-Key"] = j.k; delete h["Content-Type"];
            return req(o.m, o.u, h, null).then(fin, err); }
          var end = Math.min(f.size, off + ch);
          req("PUT", base + "&off=" + off, { "X-Print-Shop": "1", "Content-Type": "application/octet-stream" }, f.slice(off, end), function (ev) { if (ev.lengthComputable) prog(off + ev.loaded * (end - off) / (ev.total || 1)); })
            .then(function (x) { var r = js(x); if (r.ok) { tries = 0; return next(r.got); } if (x.status === 409 && r.got != null) return next(r.got); if (x.status === 404 || x.status === 400 || x.status === 413) return fin(x); retry(off); },
              function () { retry(off); });
        };
        next(0);
      }, err);
    };
    return o;
  }
  function uploadFile(f, logo, back) {
    var er = logo ? root.querySelector('[data-err="' + logo + '"]') : document.getElementById("psUpErr"); er.innerHTML = "";
    if (f.size > UP_MAX) { er.innerHTML = '<p class="ps-err">Die Datei ist größer als 500 MB.</p>'; return; }
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) { er.innerHTML = '<p class="ps-err">Bitte PDF, JPG oder PNG hochladen.</p>'; return; }
    var pr = logo ? root.querySelector('label[data-logo="' + logo + '"] .ps-prog') : document.getElementById("psProg"); pr.hidden = false;
    var x = upXhr(); x.open("POST", "/print/api/upload");
    x.setRequestHeader("X-Print-Shop", "1"); x.setRequestHeader("Content-Type", "application/octet-stream");
    x.setRequestHeader("X-File-Name", encodeURIComponent(f.name)); x.setRequestHeader("X-Print-Config", encodeURIComponent(JSON.stringify(Object.assign(cfgOf(), logo ? { logo: logo } : {}))));
    upPop("up", 0, f.name);
    x.upload.onprogress = function (ev) { if (ev.lengthComputable) { var pc = Math.round(ev.loaded / ev.total * 100); pr.firstChild.style.width = pc + "%"; upPop(pc >= 100 ? "check" : "up", pc, f.name); } };
    x.upload.onload = function () { upPop("check", 100, f.name); };
    x.onload = function () { upPop("close"); var j = {}; try { j = JSON.parse(x.responseText); } catch (e2) {} if (j.ok && logo) { S.logos[logo] = j; S.file = null; render(); toast(S.upWho === "pro" ? "Logo hochgeladen – wir prüfen und platzieren es für dich ✓" : j.blocked ? "Bitte ein anderes Logo verwenden." : "Logo geprüft ✓"); mergeLogos();
        if (kind() === "textile" && !j.blocked && S.upWho !== "pro") logoImg(j).then(function (u) { var im = {}; im[logo] = u; openTexDesigner(im); }).catch(function () {}); /* Textil: hochgeladenes Logo immer im Designer zeigen */ } else if (j.ok) { pxMake(f, j); S.file = j; S.previews = null; S.design = null; S.fileFront = null; S.pmkSide = 0; render(); toast(j.blocked ? "Bitte die markierten Punkte korrigieren." : "Datei geprüft ✓"); pollPreflight(); if (j.bleedFix === "mirror") refineBleed(j); if (S.upWho === "pro" && !j.needBack) proToCart(0); if (back && j.needBack) uploadBack(back); else if (sameBack() && S.mot.back && j.needBack) backToMotif(j).then(function (r) { if (r && S.file && S.file.fileId === j.fileId) { S.file = r; S.previews = null; render(); } }, function (e) { toast(e.message, true); }); } else { pr.hidden = true; er.innerHTML = '<p class="ps-err">' + esc(j.error || "Upload fehlgeschlagen") + "</p>"; } };
    x.onerror = function () { upPop("close"); pr.hidden = true; er.innerHTML = '<p class="ps-err">Upload fehlgeschlagen – bitte erneut versuchen.</p>'; };
    x.send(f);
  }
  // Beidseitige Produkte: Vorder- und Rückseite (gefalzt: Außen- und Innenseite) auch als zwei Bilder/Dateien – der Server fügt sie zu einer 2-seitigen PDF zusammen
  function twoUp() { return sides() === 2 && !pagesNeeded() && !isLogo(); }
  function sideNames() { return S.price && S.price.folds ? ["Außenseite", "Innenseite"] : ["Vorderseite", "Rückseite"]; }
  // Seiten der hochgeladenen Datei: fehlt die Rückseite → hinzufügen; sonst jede Seite einzeln ersetzen (beidseitig je Zeile, mehrseitig Seitennummer wählen)
  var ACC_UP = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
  /* Seitenübersicht (Simon 09.11.2026): jede Seite als Karte mit Vorschau – Datei auf eine Karte ziehen ersetzt genau diese Seite, Karten per Drag & Drop
     (Handy: Pfeile) umsortieren, fehlende Rückseite als leere Karte zum Hineinziehen. Gilt für alle Produkte mit hochgeladener Datei. */
  var THB = {};
  function pageThumbs(f) { var n = Math.min(+f.pages || 1, 40); if (THB[f.fileId] || !n) return; THB[f.fileId] = "lädt";
    pdfImgs(pvUrl(f), { pages: n, px: 260 }).then(function (l) { THB[f.fileId] = l; [].forEach.call(root.querySelectorAll('[data-pgthumb^="' + f.fileId + ':"]'), function (im) { var k = +im.getAttribute("data-pgthumb").split(":")[1]; if (l[k]) { im.src = l[k]; im.hidden = false; } }); })
      .catch(function () { THB[f.fileId] = []; }); }
  function pgCard(f, i, n, lab, sub, fixed) { var t = THB[f.fileId], src = Array.isArray(t) && t[i] ? t[i] : "";
    if (fixed) return '<div class="ps-pgc fixed"><span class="ps-pgc-th"><img data-pgthumb="' + esc(f.fileId) + ":" + i + '" alt=""' + (src ? ' src="' + src + '"' : " hidden") + '>' + (src ? "" : '<span class="ps-spin"></span>') + '<em>' + (i + 1) + '</em></span><span class="ps-pgc-t"><b>' + esc(lab) + '</b><small>' + esc(sub || "") + "</small></span></div>";
    return '<div class="ps-drop ps-pgc" data-page="' + (i + 1) + '" data-pgi="' + i + '"' + (n > 1 ? ' draggable="true"' : "") + ' title="Datei hierher ziehen, um nur diese Seite zu ersetzen' + (n > 1 ? " – oder Karte ziehen zum Umsortieren" : "") + '">' +
      '<span class="ps-pgc-th"><img data-pgthumb="' + esc(f.fileId) + ":" + i + '" alt=""' + (src ? ' src="' + src + '"' : " hidden") + '>' + (src ? "" : '<span class="ps-spin"></span>') + '<em>' + (i + 1) + '</em></span>' +
      '<span class="ps-pgc-t"><b>' + esc(lab) + '</b><small>' + esc(sub || "") + '</small></span>' +
      '<span class="ps-pgc-a">' + (n > 1 ? '<button type="button" class="ps-pgc-m" data-act="pgmove:' + i + '|-1"' + (i ? "" : " disabled") + ' aria-label="Nach vorne">‹</button>' : "") +
      '<label class="ps-link">Ersetzen<input type="file" data-pagein="' + (i + 1) + '" accept="' + ACC_UP + '" hidden></label>' +
      (n > 1 ? '<button type="button" class="ps-pgc-m" data-act="pgmove:' + i + '|1"' + (i < n - 1 ? "" : " disabled") + ' aria-label="Nach hinten">›</button>' : "") + "</span></div>"; }
  function backHtml(f) {
    var nm = sideNames()[1], n = +f.pages || 0;
    if (f.kind !== "upload" || isLogo()) return "";
    if (f.needBack) { setTimeout(function () { pageThumbs(f); }, 0);
      return '<div class="ps-pgw"><div class="ps-pgw-h"><b>Deine Seiten</b><small>' + esc(sideNames()[0]) + ' ist da – ziehe die ' + esc(nm) + ' einfach in das leere Feld.</small></div><div class="ps-pgg">' + pgCard({ fileId: f.fileId, token: f.token, pages: 1 }, 0, 1, sideNames()[0], f.name, true) +
        '<label class="ps-drop ps-pgc ps-pgc-new" data-back="1"><input type="file" id="psBack" accept="' + ACC_UP + '"><span class="ps-pgc-th"><i>+</i></span><span class="ps-pgc-t"><b>' + esc(nm) + ' hinzufügen</b><small>Datei hierher ziehen oder klicken · sonst bleibt sie weiß</small></span><div class="ps-prog" id="psBackProg" hidden><i></i></div></label></div><div id="psBackErr"></div></div>'; }
    if (n < 2) return "";
    setTimeout(function () { pageThumbs(f); }, 0);
    var labs = function (i) { return pgLabel(i, n); };
    return '<div class="ps-pgw"><div class="ps-pgw-h"><b>Deine ' + n + ' Seiten</b><small>Datei auf eine Seite ziehen ersetzt sie' + (n > 1 ? " · Karten ziehen zum Umsortieren" : "") + ".</small></div>" +
      '<div class="ps-pgg' + (n > 6 ? " many" : "") + '">' + Array.from({ length: n }, function (x, i) { return pgCard(f, i, n, labs(i), f.pageNames && f.pageNames[i] && f.pageNames[i] !== f.name ? f.pageNames[i] : ""); }).join("") + "</div>" +
      (S.fileFront ? '<p class="ps-back-x"><button type="button" class="ps-link" data-act="backremove">' + nm + " entfernen</button></p>" : "") + '<div id="psPgErr"></div></div>';
  }
  function reorderPages(order) { var cur = S.file; if (!cur) return;
    api("/print/api/file/reorder", { fileId: cur.fileId, token: cur.token, order: order }).then(function (j) { if (!j.ok) { toast(j.error || "Umsortieren nicht möglich", true); return; }
      var old = THB[cur.fileId]; if (Array.isArray(old)) THB[j.fileId] = order.map(function (k) { return old[k]; });
      S.file = j; S.previews = null; S.fileFront = null; render(); toast("Seiten neu angeordnet ✓"); pollPreflight(); }).catch(function () { toast("Keine Verbindung", true); }); }
  function movePage(from, to) { var n = +((S.file || {}).pages) || 0; if (from === to || from < 0 || to < 0 || from >= n || to >= n) return; var o = Array.from({ length: n }, function (x, i) { return i; }); o.splice(to, 0, o.splice(from, 1)[0]); reorderPages(o); }
  root.addEventListener("dragstart", function (e) { var c = e.target.closest && e.target.closest(".ps-pgc[data-pgi][draggable]"); if (!c) return; e.dataTransfer.setData("text/x-pspage", c.getAttribute("data-pgi")); e.dataTransfer.effectAllowed = "move"; c.classList.add("drag"); });
  root.addEventListener("dragend", function (e) { var c = e.target.closest && e.target.closest(".ps-pgc"); if (c) c.classList.remove("drag"); });
  function uploadPage(f, page) {
    var cur = S.file; if (!cur) return; var n = +cur.pages || 0, pg = page === "sel" ? parseInt((document.getElementById("psPgN") || {}).value, 10) : +page, er = document.getElementById("psPgErr");
    var lab = pgLabel(pg - 1, n), fail = function (m) { upPop("close"); if (er) er.innerHTML = '<p class="ps-err">' + esc(m) + "</p>"; else toast(m, true); };
    if (!(pg >= 1 && pg <= n)) return fail("Bitte eine Seite zwischen 1 und " + n + " wählen.");
    if (f.size > UP_MAX) return fail("Die Datei ist größer als 500 MB.");
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) return fail("Bitte PDF, JPG oder PNG hochladen.");
    var x = upXhr(); x.open("POST", "/print/api/file/page");
    x.setRequestHeader("X-Print-Shop", "1"); x.setRequestHeader("Content-Type", "application/octet-stream"); x.setRequestHeader("X-File-Name", encodeURIComponent(f.name));
    x.setRequestHeader("X-Print-File", cur.fileId); x.setRequestHeader("X-Print-Token", cur.token); x.setRequestHeader("X-Print-Page", String(pg));
    upPop("up", 0, f.name);
    x.upload.onprogress = function (ev) { if (ev.lengthComputable) { var pc = Math.round(ev.loaded / ev.total * 100); upPop(pc >= 100 ? "check" : "up", pc, f.name); } };
    x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (e2) {} if (!j.ok) return fail(j.error || lab + " konnte nicht ersetzt werden");
      upPop("close"); S.file = j; S.previews = null; S.fileFront = null; render(); toast(j.blocked ? "Bitte die markierten Punkte prüfen." : lab + " ersetzt ✓"); pollPreflight(); };
    x.onerror = function () { fail("Upload fehlgeschlagen – bitte erneut versuchen."); };
    x.send(f);
  }
  // Mehrere Motive mit gleicher Rückseite: einmal hochladen (normaler Upload), dann an jedes Motiv als Seite 2 (Server nimmt Seite 1 der Rückseiten-Datei)
  function sameBack() { return S.mot.n > 1 && motOk() && sides() === 2 && S.mot.sameBack !== false; }
  function cbackHtml() {
    if (!sameBack()) return ""; var b = S.mot.back, nm = sideNames()[1];
    if (b) return '<div class="ps-back ok ps-cback"><span>✓ Gemeinsame ' + nm + ": <b>" + esc(b.name) + "</b>" + (S.mot.backBusy ? ' <span class="ps-spin"></span>' : "") + '</span><label class="ps-link">ersetzen<input type="file" id="psCBack" accept="' + ACC_UP + '" hidden></label></div>';
    return '<label class="ps-drop small ps-back ps-cback" data-cback="1"><input type="file" id="psCBack" accept="' + ACC_UP + '"><b>Gemeinsame ' + nm + " für alle " + S.mot.n + ' Motive</b><small>PDF, JPG oder PNG – einmal hochladen, wird automatisch an jedes Motiv angehängt.</small><div class="ps-prog" hidden><i></i></div></label>';
  }
  function uploadCommonBack(f) {
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) { toast("Bitte PDF, JPG oder PNG hochladen.", true); return; }
    var x = upXhr(); x.open("POST", "/print/api/upload"); x.setRequestHeader("X-Print-Shop", "1"); x.setRequestHeader("Content-Type", "application/octet-stream");
    x.setRequestHeader("X-File-Name", encodeURIComponent(f.name)); x.setRequestHeader("X-Print-Config", encodeURIComponent(JSON.stringify(cfgOf()))); upPop("up", 0, f.name);
    x.upload.onprogress = function (ev) { if (ev.lengthComputable) upPop(ev.loaded >= ev.total ? "check" : "up", Math.round(ev.loaded / ev.total * 100), f.name); };
    x.onload = function () { upPop("close"); var j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} if (!j.ok) { toast(j.error || "Upload fehlgeschlagen", true); return; }
      S.mot.back = { fileId: j.fileId, token: j.token, name: f.name }; render(); applyBackAll(); };
    x.onerror = function () { upPop("close"); toast("Upload fehlgeschlagen – bitte erneut versuchen.", true); };
    x.send(f);
  }
  // Rückseite an ein Motiv: fehlt sie → /file/back, ist eine andere drauf → Seite 2 ersetzen; Quelle = gemeinsame Rückseiten-Datei (kein neuer Upload)
  // Mehrere Motive: mehrere Dateien auf einmal → der Reihe nach ab dem offenen Motiv verteilen (bei gemeinsamer Rückseite gleich mit Rückseite);
  // ohne gemeinsame Rückseite und beidseitig zählen mehrere Dateien weiter als Vorder-/Rückseite eines Motivs
  function multiMot() { return S.mot.n > 1 && motOk() && !isLogo() && (sides() !== 2 || sameBack()); }
  function uploadMotifs(list) {
    var files = [].slice.call(list).filter(function (f) { return /\.(pdf|jpe?g|png)$/i.test(f.name) && f.size <= UP_MAX; }); motSave();
    var start = S.mot.i, n = Math.min(files.length, S.mot.n - start), done = 0, fails = []; if (!n) { toast("Bitte PDF, JPG oder PNG (max. 500 MB) wählen.", true); return; }
    if (files.length > n) toast("Nur " + n + " von " + files.length + " Dateien passen ab Motiv " + (start + 1) + " – der Rest wurde nicht hochgeladen.", true);
    var one = function (k) {
      if (k >= n) { var f0 = S.mot.files[start] || {}; S.mot.i = start; S.file = f0.file || null; S.previews = f0.previews || null; S.design = f0.design || null; S.mode = f0.mode || ""; render(); /* nicht motLoad: das würde den leeren Stand über Motiv 1 speichern */ upPop("close"); toast(fails.length ? fails.length + " Datei(en) nicht hochgeladen: " + fails.join(", ") : n + " Motive hochgeladen ✓", !!fails.length); return; }
      if (k && UPSTOP) { var f1 = S.mot.files[start] || {}; S.mot.i = start; S.file = f1.file || null; S.previews = f1.previews || null; S.design = f1.design || null; S.mode = f1.mode || ""; render(); return; }   /* „Abbrechen“ im Lade-Fenster: bereits hochgeladene Motive bleiben */
      var f = files[k], idx = start + k, lbl = "Motiv " + (idx + 1) + " von " + S.mot.n + ": " + f.name; upPop("up", Math.round(k / n * 100), lbl);
      new Promise(function (ok, no) { var x = upXhr(); x.open("POST", "/print/api/upload"); x.setRequestHeader("X-Print-Shop", "1"); x.setRequestHeader("Content-Type", "application/octet-stream");
        x.setRequestHeader("X-File-Name", encodeURIComponent(f.name)); x.setRequestHeader("X-Print-Config", encodeURIComponent(JSON.stringify(cfgOf())));
        x.upload.onprogress = function (ev) { upPop("up", Math.round((k + ev.loaded / (ev.total || 1)) / n * 100), lbl); };
        x.onload = function () { try { ok(JSON.parse(x.responseText)); } catch (e) { no(new Error("Upload fehlgeschlagen")); } }; x.onerror = function () { no(new Error("Verbindung unterbrochen")); }; x.onabort = function () { no(new Error("abgebrochen")); }; x.send(f); })
        .then(function (j) { if (!j.ok) throw new Error(j.error || "Upload fehlgeschlagen"); pxMake(f, j);
          return (sameBack() && S.mot.back && j.needBack ? backToMotif(j).catch(function () { return null; }) : Promise.resolve(null)).then(function (b) { S.mot.files[idx] = { file: b || j, previews: null, design: null, mode: "upload" }; done++; }); })
        .catch(function (e) { fails.push(f.name + " (" + e.message + ")"); }).then(function () { one(k + 1); });
    };
    one(0);
  }
  function backToMotif(f) {
    var b = S.mot.back; if (!b || !f || f.kind !== "upload" || f.cback === b.fileId || !(f.needBack || (+f.pages === 2))) return Promise.resolve(null);
    var h = { "X-Print-Shop": "1", "X-Print-File": f.fileId, "X-Print-Token": f.token, "X-Print-Src-File": b.fileId, "X-Print-Src-Token": b.token };
    if (!f.needBack) h["X-Print-Page"] = "2";
    return fetch(f.needBack ? "/print/api/file/back" : "/print/api/file/page", { method: "POST", headers: h, credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.error || "Rückseite konnte nicht angehängt werden"); j.cback = b.fileId; return j; });
  }
  function applyBackAll() {
    if (!sameBack() || !S.mot.back || S.mot.backBusy) return; motSave(); S.mot.backBusy = true; var i = 0, err = "";
    var next = function () { if (i >= S.mot.n) { S.mot.backBusy = false; motLoad(S.mot.i); render(); if (err) toast(err, true); return; }
      var k = i++, mf = S.mot.files[k]; backToMotif(mf && mf.file).then(function (j) { if (j) { mf.file = j; mf.previews = null; } }, function (e) { err = e.message; }).then(next); };
    render(); next();
  }
  function uploadBack(f) {
    var cur = S.file; if (!cur) return; var er = document.getElementById("psBackErr"), pr = document.getElementById("psBackProg"), nm = sideNames()[1];
    var fail = function (m) { upPop("close"); if (pr) pr.hidden = true; if (er) er.innerHTML = '<p class="ps-err">' + esc(m) + "</p>"; else toast(m, true); };
    if (f.size > UP_MAX) return fail("Die Datei ist größer als 500 MB.");
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) return fail("Bitte PDF, JPG oder PNG hochladen.");
    if (pr) pr.hidden = false;
    var x = upXhr(); x.open("POST", "/print/api/file/back");
    x.setRequestHeader("X-Print-Shop", "1"); x.setRequestHeader("Content-Type", "application/octet-stream"); x.setRequestHeader("X-File-Name", encodeURIComponent(f.name));
    x.setRequestHeader("X-Print-File", cur.fileId); x.setRequestHeader("X-Print-Token", cur.token);
    upPop("up", 0, f.name);
    x.upload.onprogress = function (ev) { if (ev.lengthComputable) { var pc = Math.round(ev.loaded / ev.total * 100); if (pr) pr.firstChild.style.width = pc + "%"; upPop(pc >= 100 ? "check" : "up", pc, f.name); } };
    x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (e2) {} if (!j.ok) return fail(j.error || nm + " konnte nicht hinzugefügt werden");
      upPop("close"); if (!S.fileFront) S.fileFront = cur.back ? null : cur; S.file = j; S.previews = null; S.backEdit = false; PMK = {}; render(); toast(j.blocked ? "Bitte die markierten Punkte prüfen." : nm + " hinzugefügt ✓"); pollPreflight(); };
    x.onerror = function () { fail("Upload fehlgeschlagen – bitte erneut versuchen."); };
    x.send(f);
  }
  // alle Logos da → eine gemeinsame PDF (Seite je Position) auf dem Server
  function mergeLogos() {
    var pos = logoPositions(), logos = {}; if (!pos.every(function (x) { var l = S.logos[x.slug]; if (l) logos[x.slug] = { fileId: l.fileId, token: l.token }; return l && !l.blocked; })) return;
    api("/print/api/logos", Object.assign(cfgOf(), { logos: logos }, S.prod.cap ? { place: S.capPl || {} } : {})).then(function (j) { if (j.ok) { S.file = j; S.previews = null; if (S.step === 3) render(); } else toast(j.error || "Logos konnten nicht zusammengeführt werden", true); });
  }
  // Caps: Lage/Größe geändert → Logo-PDF still neu erstellen (ohne neu zu zeichnen); „In den Warenkorb“ wartet darauf
  var capT = null;
  function capRemerge() { clearTimeout(capT); if (!S.capMerge) S.capMerge = new Promise(function (r) { S.capDone = r; });
    var fin = function () { if (capT) return; var d = S.capDone; S.capMerge = null; S.capDone = null; if (d) d(); };   // erst fertig, wenn keine weitere Änderung mehr wartet
    capT = setTimeout(function () { capT = null; var pos = logoPositions(), logos = {}; if (!pos.every(function (x) { var l = S.logos[x.slug]; if (l) logos[x.slug] = { fileId: l.fileId, token: l.token }; return l && !l.blocked; })) { fin(); return; }
      api("/print/api/logos", Object.assign(cfgOf(), { logos: logos, place: S.capPl || {} })).then(function (j) { if (j.ok) { S.file = j; S.previews = null; } else toast(j.error || "Logo-Position konnte nicht gespeichert werden", true); })
        .catch(function () {}).then(fin); }, 500); }
  function pollPreflight(n) {
    n = n || 0; if (!S.file || !S.file.preflight || S.file.preflight.status !== "PROCESSING" || n > 20) return;
    setTimeout(function () { api("/print/api/file/" + S.file.fileId + "?t=" + S.file.token).then(function (j) { if (j.ok && S.file && j.fileId === S.file.fileId) { S.file = j; if (S.step === 3) render(); pollPreflight(n + 1); } }); }, 4000);
  }

  // ── Designer ──
  var dLoading = null;
  function loadDesigner() {
    if (window.PrintDesigner) return Promise.resolve(window.PrintDesigner);
    if (!dLoading) dLoading = new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "/print/designer.js?v=" + (window.PRINT_V || "2"); s.onload = function () { window.PrintDesigner ? res(window.PrintDesigner) : rej(new Error("Designer fehlt")); }; s.onerror = function () { dLoading = null; rej(new Error("Designer konnte nicht geladen werden")); }; document.head.appendChild(s); });
    return dLoading;
  }
  function openDesigner(draft) {
    var sz = sizeOf(); if (!sz) { toast(S.sel.fold && FOLD_RX.test(S.sel.fold) ? "Einen Moment – das Format wird noch berechnet …" : "Format unbekannt – bitte Datei hochladen", true); return; }
    toast("Designer wird geladen …");
    loadDesigner().then(function (D) {
      var tt = document.getElementById("psToast"); if (tt && /Designer wird geladen/.test(tt.textContent)) tt.className = "ps-toast";
      return D.open({ product: S.prod, sel: S.sel, labels: S.prod.props.map(function (pr) { return [pr.slug, labelOf(pr.slug)]; }), copies: S.copies, urgency: S.urgency, custom: isCustom() ? S.custom : undefined, size: sz, folds: S.price && S.price.folds, closed: S.price && S.price.closed, bleed: (S.price && S.price.bleed) || S.prod.bleed, safe: S.prod.safe || 3, sides: sides(), fonts: S.cat.fonts, design: draft || S.design, cassette: cassetteMm(sz),
        motif: S.mot.n > 1 && motOk() ? S.mot.i + 1 : 0, motifs: S.mot.n > 1 && motOk() ? S.mot.n : 0, motifCopies: S.mot.n > 1 && motOk() ? +S.mot.split[S.mot.i] || 0 : 0,
        onDone: function (file, previews, design) { S.file = file; S.previews = previews; S.design = design; S.mode = "design"; render(); toast(file.blocked ? "Bitte die markierten Punkte prüfen." : "Druck-PDF erstellt ✓"); },
        onClose: function (design) { if (design) S.design = design; render(); } });
    }).catch(function (e) { toast(e.message || "Designer konnte nicht geladen werden", true); });
  }
  function loadDraft(id, t, ci) {
    api("/print/api/draft/" + encodeURIComponent(id) + "?t=" + encodeURIComponent(t)).then(function (j) {
      if (!j.ok || !j.draft || !prodByKey(j.draft.product)) { toast(j.error || "Entwurf nicht gefunden", true); render(); return; }
      var d = j.draft; pickProduct(d.product, function () {
        S.prod.props.forEach(function (pr) { if (d.sel && pr.options.some(function (o) { return o.slug === d.sel[pr.slug]; })) S.sel[pr.slug] = d.sel[pr.slug]; });
        if (+d.copies > 0) S.copies = +d.copies; if (d.urgency) { S.urgency = d.urgency; S.dday = d.wish || ""; } if (d.custom && d.custom.w) S.custom = { w: d.custom.w, h: d.custom.h };
        if (ci) { if (+ci.copies > 0) S.copies = +ci.copies; if (ci.pm) S.pm = ci.pm; }
        fixSel(); loadPrice(); S.step = 3; S.design = d.design || null; render(); if (S.design) openDesigner(S.design);
        if (ci) toast("Ändern und wieder in den Warenkorb legen – die alte Fassung wird ersetzt.");
        try { history.replaceState(null, "", "/print"); } catch (e) {}
      });
    });
  }
  window.PrintShop.saveDraftLink = function (design, preview) {
    return api("/print/api/draft", Object.assign(cfgOf(), { design: design, preview: preview || "" })).then(function (j) { if (j.ok && j.saved) refreshMe(); return j; });
  };

  // ── Adresse ──
  function saveAddr() {
    var f = document.getElementById("psAddr"); if (!f) return;
    ["company", "firstName", "lastName", "street", "zip", "city", "country", "email", "phone"].forEach(function (k) { var el = f.elements[k]; if (el) S.customer[k] = el.value.trim(); });
    if (f.elements.uid) S.uid = f.elements.uid.value.replace(/[\s.\-]/g, "").toUpperCase();
    splitSave(f);
    if (S.ship && S.ship.on) ["company", "firstName", "lastName", "street", "zip", "city", "country", "phone"].forEach(function (k) { var el = f.elements["s_" + k]; if (el) S.ship[k] = el.value.trim(); });
  }
  function reprice() { if (S.step >= 4) requoteCart(); else if (S.prod) loadPrice(); }
  function uidCheck() {
    saveAddr(); if (!S.uid) { toast("Bitte UID eingeben", true); return; }
    api("/print/api/uid", { uid: S.uid }).then(function (j) { S.uidRes = j.ok ? j : { valid: false, why: j.error }; if (j.uid) S.uid = j.uid; render(); reprice(); });
  }
  /* Kundenkonto bei der Lieferung (Simon 12.11.2026): wählbar, dann Passwort Pflicht mit Stärkeprüfung (gleiche Regel wie am Server) */
  var PW_COMMON = /^(passwort|password|qwertz|qwerty|asdf|abc|test|hallo|willkommen|welcome|admin|letmein|iloveyou|sommer|winter|fussball|monkey)\d*!?$|^(\d)\1+$|^(0?123456789?0?|987654321|11111111|12341234)$/i;
  function pwIssue(pw, email) { var p = String(pw || ""), loc = String(email || "").split("@")[0].toLowerCase();
    if (p.length < 8) return "mindestens 8 Zeichen"; if (!/[a-zäöüß]/i.test(p) || !/\d/.test(p)) return "Buchstaben und Zahlen verwenden";
    if (PW_COMMON.test(p) || (loc.length >= 4 && p.toLowerCase().indexOf(loc) > -1)) return "zu leicht zu erraten"; return ""; }
  function pwScore(pw) { var p = String(pw || ""), n = 0; if (p.length >= 8) n++; if (p.length >= 12) n++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^A-Za-z0-9]/.test(p)) n++; return n; }
  function pwMeter() { var el = document.getElementById("psPwM"), pw = document.getElementById("psNewPw"); if (!el || !pw) return; var iss = pwIssue(pw.value, S.customer.email), sc = pwScore(pw.value);
    var lv = !pw.value ? 0 : iss ? 1 : sc >= 4 ? 3 : 2; el.className = "ps-pwm l" + lv; el.querySelector("i").style.width = (lv * 33.4) + "%";
    el.querySelector("small").textContent = !pw.value ? "Mindestens 8 Zeichen, Buchstaben und Zahlen." : iss ? "Zu schwach – " + iss + "." : lv === 3 ? "Starkes Passwort ✓" : "Passwort ok ✓ – mit Groß-/Kleinbuchstaben oder Sonderzeichen noch sicherer."; }
  function acctBox() { if (S.me) return '<p class="pd-muted ps-acctbox">Du bist angemeldet – die Bestellung wird in deinem Kundenkonto (' + esc(S.me.email) + ") gespeichert.</p>";
    return '<div class="ps-acctbox"><label class="ps-cb"><input type="checkbox" data-act="newacct"' + (S.newAcct ? " checked" : "") + '><span><b>Kundenkonto anlegen</b> – Bestellungen, Sendungsverfolgung und Adresse an einem Ort; nächstes Mal schneller bestellen.</span></label>' +
      (S.newAcct ? '<div class="ps-field" style="max-width:360px"><label for="psNewPw">Passwort *</label><input id="psNewPw" type="password" autocomplete="new-password" required value="' + esc(S.newPw || "") + '"><div class="ps-pwm" id="psPwM"><span><i></i></span><small></small></div></div><p class="pd-muted" style="margin:6px 0 0;font-size:13px">Nach der Bestellung bestätigst du das Konto mit einem Code per E-Mail.</p>' : "") + "</div>"; }
  function nextAddr() {
    saveAddr(); var c = S.customer, bad = [], f = document.getElementById("psAddr");
    var req = { firstName: c.firstName, lastName: c.lastName, street: c.street && /\d/.test(c.street) ? c.street : "", zip: zipRx(c.country).test(c.zip || "") ? c.zip : "", city: c.city, email: /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(c.email || "") ? c.email : "", phone: /^[+0-9 ()\/-]{6,40}$/.test(c.phone || "") ? c.phone : "" };
    if (S.ctype === "company") req.company = c.company;
    var sp = shipOf(); if (sp) { req.s_firstName = sp.firstName; req.s_lastName = sp.lastName; req.s_street = /\d/.test(sp.street) ? sp.street : ""; req.s_zip = zipRx(sp.country || c.country).test(sp.zip) ? sp.zip : ""; req.s_city = sp.city; if (sp.phone && !/^[+0-9 ()\/-]{6,40}$/.test(sp.phone)) req.s_phone = ""; }
    Object.keys(req).forEach(function (k) { var el = f.elements[k]; var ok = !!req[k]; if (el) el.setAttribute("aria-invalid", ok ? "false" : "true"); if (!ok) bad.push(k); });
    var names = { firstName: "Vorname", lastName: "Nachname", street: "Straße und Hausnummer", zip: "PLZ", city: "Ort", email: "E-Mail", phone: "Telefon", company: "Firma", s_firstName: "Vorname (Lieferadresse)", s_lastName: "Nachname (Lieferadresse)", s_street: "Straße (Lieferadresse)", s_zip: "PLZ (Lieferadresse)", s_city: "Ort (Lieferadresse)", s_phone: "Telefon vor Ort" };
    if (bad.length) { document.getElementById("psAddrErr").textContent = "Bitte prüfen: " + bad.map(function (k) { return names[k]; }).join(", "); var first = f.elements[bad[0]]; if (first) first.focus(); return; }
    var se0 = splitErr(); if (se0) { document.getElementById("psAddrErr").textContent = se0; return; }
    /* UID muss zum Rechnungs- und Lieferland passen (Simon 16.12.2026) – sonst Fehler statt stiller Bestellung */
    var fu0 = S.ctype === "company" ? String(S.uid || "").replace(/[\s.\-]/g, "").toUpperCase() : "", cc0 = c.country || "AT", sc0 = (sp && sp.country) || cc0;
    if (fu0 && /^[A-Z]{2}/.test(fu0) && (fu0.slice(0, 2) !== vatPre(cc0) || fu0.slice(0, 2) !== vatPre(sc0))) { document.getElementById("psAddrErr").textContent = "Die UID-Nummer (" + fu0.slice(0, 2) + ") passt nicht zum Land der " + (fu0.slice(0, 2) !== vatPre(cc0) ? "Rechnungsadresse (" + countryName(cc0) + ")" : "Lieferadresse (" + countryName(sc0) + ")") + " – UID, Rechnungs- und Lieferland müssen übereinstimmen."; var ue0 = f.elements.uid; if (ue0) { ue0.setAttribute("aria-invalid", "true"); ue0.focus(); } return; }
    if (c.country && c.country !== "AT") { var fu = String(S.uid || "").replace(/[\s.\-]/g, "").toUpperCase();   // Tschechien/Frankreich: nur Firmen mit gültiger UID des Landes (Server prüft per VIES)
      if (S.ctype !== "company" || !(UID_CC[c.country] || UID_CC.CZ).test(fu) || (S.uidRes && S.uidRes.valid === false)) { document.getElementById("psAddrErr").textContent = c.country === "FR" ? "Lieferung nach Frankreich nur für Firmen: bitte eine gültige französische USt-ID angeben (FR + 11 Zeichen, z. B. FR12345678901)." : c.country === "EE" ? "Lieferung nach Estland nur für Firmen: bitte eine gültige estnische USt-ID (KMKR) angeben, z. B. EE123456789." : c.country === "IT" ? "Lieferung nach Italien nur für Firmen: bitte eine gültige italienische USt-ID (Partita IVA) angeben, z. B. IT12345678901." : CC_DE[c.country] ? CC_DE[c.country][4] : "Lieferung nach Tschechien nur für Firmen: bitte eine gültige tschechische UID (DIČ) angeben, z. B. CZ12345678."; var ue = f.elements.uid; if (ue) { ue.setAttribute("aria-invalid", "true"); ue.focus(); } return; }
      if (sp && sp.country && sp.country !== c.country) { document.getElementById("psAddrErr").textContent = "Bei Lieferung ins Ausland müssen Rechnungs- und Lieferadresse im selben Land liegen."; return; } }
    if (!S.me && S.newAcct) { var pwe = document.getElementById("psNewPw"); if (pwe) S.newPw = pwe.value; var pi = pwIssue(S.newPw, c.email);
      if (pi) { document.getElementById("psAddrErr").textContent = "Passwort für das Kundenkonto: " + pi + "."; if (pwe) { pwe.setAttribute("aria-invalid", "true"); pwe.focus(); } return; } }
    if (S.ctype === "company" && S.uid && !S.uidRes) { uidCheck(); }
    S.crOpt = true; S.fbOpt = true; cartRemind();   // Warenkorb-Erinnerung + Bewertungsbitte laut Datenschutzerklärung (Simon 13.11.2026), in jeder Mail abbestellbar
    requoteCart(); go(6);
  }

  // ── Bestellen ──
  function order() {
    var er = document.getElementById("psOrderErr"), pw = document.getElementById("psNewPw"), show = function (m) { er.textContent = m; er.scrollIntoView({ block: "center", behavior: "smooth" }); };   // auch beim Klick im Preiskasten sichtbar
    if (pw) S.newPw = pw.value;
    if (!S.accept.proof || !S.accept.terms || !S.accept.fagg) { show("Bitte die drei Bestätigungen anhaken."); return; }
    if (!S.payment) { show("Bitte eine Zahlungsart wählen."); return; }
    var se1 = splitErr(); if (se1) { show(se1 + " (unter „Lieferung“ anpassen)"); return; }
    if (S.cart.some(function (x) { return !x.price; })) { show("Nicht alle Preise sind verfügbar – bitte die markierten Positionen im Warenkorb prüfen."); return; }
    if (!S.me && S.newAcct && pwIssue(S.newPw, S.customer.email)) { er.textContent = "Passwort für das Kundenkonto: " + pwIssue(S.newPw, S.customer.email) + " – bitte unter Lieferung anpassen."; return; }
    if (S.nlOpt && !S.nlSent) { S.nlSent = true; api("/print/api/newsletter", { email: S.customer.email, consent: true, source: "Kasse" }).catch(function () {}); }
    S.busy = true; S.err = ""; render();
    var body = { items: S.cart.map(function (x) { return { product: x.product, sel: x.sel, copies: x.copies, urgency: x.urgency, wish: x.wish, pm: x.pm, custom: x.custom, textile: x.textile, fileId: x.fileId, fileToken: x.fileToken, coverId: x.coverId || undefined, coverToken: x.coverToken || undefined, split: splitFor(x) || undefined, expectedGross: x.price.gross, linkFee: x.linkFee || undefined, check: itemCheck(x), brief: itemCheck(x) === "graphic" && x.brief ? x.brief : undefined, clientWarn: x.clientWarn || undefined, bleedOk: x.bleedOk || undefined, flip: x.flip || undefined, motifs: x.motifs ? x.motifs.map(function (m) { return { copies: m.copies, fileId: m.fileId, fileToken: m.fileToken }; }) : undefined }; }),
      customer: Object.assign({ type: S.ctype, uid: S.ctype === "company" ? S.uid : "" }, S.customer, LANG ? { lang: LANG } : {}), shipTo: shipOf() || undefined, neutral: S.ctype === "company" && !!S.neutral, payment: S.payment, protect: protOn(), acceptTerms: true, acceptFagg: true, acceptProof: true,
      check: S.check === "pro" || S.check === "graphic" ? S.check : "self", voucher: S.voucher && !S.voucherErr ? S.voucher : "", feedbackOk: !!S.fbOpt, origin: ORIGIN, createAccount: !S.me && !!S.newAcct, accountPassword: !S.me && S.newAcct ? S.newPw : undefined };
    api("/print/api/checkout", body).then(function (j) {
      S.busy = false;
      if (j.status === 409 && j.price) { var x = S.cart[j.index || 0]; if (x) { x.price = Object.assign({}, x.price, { gross: j.price.gross, net: j.price.net, vat: j.price.vat, rate: j.price.rate }); cartSave(true); }
        S.err = "Der Preis für „" + (x ? x.title : "eine Position") + "“ hat sich gerade geändert (neu: " + eur(S.ctype === "company" ? j.price.net : j.price.gross) + "). Bitte prüfen und erneut bestellen."; render(); return; }
      if (!j.ok) { S.err = j.error || "Bestellung fehlgeschlagen"; render(); return; }
      S.ordered = true; S.cart = []; cartSave(); S.accept = {}; S.newPw = ""; S.voucher = ""; S.voucherOk = "";
      try { if (j.accountCreated) localStorage.setItem("fsc-print-verify", S.customer.email); } catch (e) {}
      if (j.checkoutUrl) { location.href = j.checkoutUrl; return; }
      try { history.replaceState(null, "", "/print?bestellung=" + encodeURIComponent(j.orderId) + "&t=" + encodeURIComponent(j.token)); } catch (e) {}
      showStatus(j.orderId, j.token);
    }).catch(function () { S.busy = false; S.err = "Keine Verbindung – bitte erneut versuchen."; render(); });
  }
  function showStatus(id, t, n, refresh) {
    n = n || 0; LIVE.statusMode = true;
    api("/print/api/order/" + encodeURIComponent(id) + "?t=" + encodeURIComponent(t) + (refresh ? "&refresh=1" : "")).then(function (j) {
      if (!j.ok) { root.innerHTML = '<div class="ps-panel ps-status"><div class="big">🤔</div><h2>Bestellung nicht gefunden</h2><p>Bitte den Link aus der E-Mail verwenden oder uns kontaktieren.</p></div>'; return; }
      var o = j.order;
      if (o.status === "pending_payment" && n < 20) { root.innerHTML = '<div class="ps-panel ps-status"><div class="big"><span class="ps-spin" style="width:36px;height:36px"></span></div><h2>Zahlung wird bestätigt …</h2><p>Einen Moment – wir warten auf die Bestätigung von Mollie.</p></div>'; setTimeout(function () { showStatus(id, t, n + 1); }, 3000); return; }
      renderStatus(o, id, t);
      if (location.hash === "#feedback") { var fbx = document.getElementById("feedback"); if (fbx) fbx.scrollIntoView({ block: "center" }); }
    });
  }
  /* STATUS_HEAD_START – reine Funktion ohne DOM (wird in test/print.test.js geprüft): Überschrift + Text der Bestellseite je Status.
     F = { esc, eur, stk, dLong, past } · now = Zeitpunkt in ms */
  function statusHead(o, F, now) {
    var st = o.status, sd = o.steps || {}, pay = o.payment || {}, nw = function (s) { return '<span class="ps-nw">' + s + "</span>"; }, p = function (s) { return "<p>" + s + "</p>"; };
    var exp = sd.expected && !F.past(sd.expected, now) ? "<b>" + nw(F.dLong(sd.expected, true)) + "</b>" : "", later = ' <span class="ps-later">(ggf. auch am darauffolgenden Werktag).</span>';
    var fresh = st === "paid" || st === "invoice_requested" || ((st === "ordered" || st === "in_production") && now - Date.parse(o.createdAt || "") < 2 * 3600e3);
    var contact = 'Fragen? Schreib uns an <a href="mailto:simon@fs-creative.at">simon@fs-creative.at</a> oder ruf an: ' + nw('<a href="tel:+436641430620">+43 664 1430620</a>') + ".";
    var sub = '<p class="ps-osub"><span>Bestellnummer <b>' + F.esc(o.nr) + "</b></span><span>" + F.esc(o.product) + " · " + nw(F.stk(o.copies)) + " · " + nw(o.business ? F.eur(o.net) + " netto" : F.eur(o.gross)) + "</span></p>";
    // Warenkorb mit mehreren Positionen: alle zeigen (Simon 09.11.2026), jede mit eigenem Status-Link
    if (o.group && o.group.length > 1) { var gs = o.group.reduce(function (a, x) { return a + (+(o.business ? x.net : x.gross) || 0); }, 0);
      sub = '<div class="ps-ogrp"><p class="ps-osub"><span>Deine Bestellung · <b>' + o.group.length + ' Positionen</b></span></p><ul>' + o.group.map(function (x) { return '<li' + (x.current ? ' class="on"' : "") + '><a href="/print?bestellung=' + encodeURIComponent(x.id) + "&t=" + encodeURIComponent(x.token) + '"><span><b>' + F.esc(x.product) + "</b> · " + nw(F.stk(x.copies)) + '<small>' + F.esc(x.nr) + " · " + F.esc(x.statusText || "") + "</small></span><b>" + nw(F.eur(o.business ? x.net : x.gross)) + "</b></a></li>"; }).join("") +
        '</ul><p class="ps-ogrp-t"><span>Gesamt' + (o.business ? " netto" : "") + "</span><b>" + F.eur(gs) + "</b></p></div>"; }
    var r = { sub: sub };
    if (st === "pending_payment" || st === "payment_failed") { r.key = "pay"; r.icon = "⚠️"; r.title = "Zahlung nicht abgeschlossen"; r.html = p("Die Bestellung " + nw(F.esc(o.nr)) + " ist gespeichert, aber noch nicht bezahlt."); }
    else if (st === "rejected") { r.key = "rejected"; r.icon = "✋"; r.title = "Bestellung storniert";
      r.html = p("Wir konnten deine Bestellung leider nicht in Druck geben\u00a0– sie wird nicht produziert. Den Grund haben wir dir per " + nw("E-Mail") + " geschickt.") +
        (pay.refunded ? p("Den bezahlten Betrag erstatten wir dir über deinen Zahlungsweg\u00a0– das dauert meist ein paar Werktage.") : pay.method === "invoice" ? p("Eine Rechnung zu dieser Bestellung musst du nicht bezahlen.") : "") +
        p("Melde dich gern, dann finden wir gemeinsam eine Lösung. " + contact); }
    else if (st === "problem") { r.key = "problem"; r.icon = "⏳"; r.title = "Wir klären gerade etwas zu deiner Bestellung";
      r.html = p("Bei deiner Bestellung ist eine Rückfrage aufgetaucht. Wir kümmern uns darum und melden uns spätestens am nächsten Werktag bei dir\u00a0– du musst vorerst nichts tun.") + p("Dadurch kann sich die Lieferung etwas verschieben. " + contact); }
    else if (fresh) { r.key = "fresh"; r.icon = "🎉"; r.title = "Danke für deine Bestellung!";
      r.html = p((pay.method === "invoice" ? "Wir prüfen deine Bestellung und geben sie in Kürze frei. Die " + nw("Rechnung kommt per E-Mail") + "." : "Die Zahlung ist eingegangen. " + (st === "paid" && o.check === "graphic" ? "Wir machen deine Grafik jetzt druckfertig und schicken sie dir zur Freigabe – gedruckt wird erst danach." : st === "paid" && o.check === "pro" ? "Wir prüfen deine Druckdaten persönlich und geben sie dann in Produktion." : st === "paid" && o.check === "review" ? "Wir prüfen deine Druckdaten noch, bevor sie in Produktion gehen." : "Deine Druckdaten gehen jetzt " + (st === "paid" ? "direkt " : "") + "in Produktion.")) +
        " Eine Bestätigung ist unterwegs an\u00a0" + nw(F.esc(o.email)) + ".") + (exp ? p("Lieferung voraussichtlich " + exp + later) : ""); }
    else if (st === "ordered" || st === "in_production") { r.key = "production"; r.icon = "🖨️"; r.title = "Deine Drucksachen sind in Produktion";
      r.html = p(exp ? "Lieferung voraussichtlich " + exp + later : "Sobald dein Paket unterwegs ist, bekommst du eine " + nw("E-Mail") + " mit der Sendungsverfolgung."); }
    else if (st === "shipped") { r.key = "shipped"; r.icon = "🚚"; r.title = "Deine Bestellung ist unterwegs";
      r.html = (sd.shipped ? p("Versendet am " + nw(F.dLong(sd.shipped)) + ".") : "") + p(exp ? "Zustellung voraussichtlich " + exp + later : "Die Zustellung erfolgt in der Regel innerhalb von 1–2 Werktagen."); }
    else if (st === "delivered") { r.key = "delivered"; r.icon = "✅"; r.title = sd.delivered ? "Zugestellt am " + F.dLong(sd.delivered) : "Zugestellt";
      r.html = p("Wir hoffen, deine Drucksachen gefallen dir!" + (o.feedback && o.feedback.product ? " Danke auch für deine Bewertung." : "")); }
    else { r.key = "other"; r.icon = "📄"; r.title = "Deine Bestellung"; r.html = p("Status: " + F.esc(o.statusText || st)); }
    return r;
  }
  /* STATUS_HEAD_END */
  var SF = { esc: esc, eur: eur, stk: stk, dLong: dLong, past: dPast };
  /* Google-Tag (Merchant Center / Ads Conversion-Tracking): nur wenn im Cockpit eine Tag-ID eingetragen ist UND der Besucher „Marketing“ zugestimmt hat
     (Cookie-Banner fs-consent.js). Ohne Zustimmung wird nichts von Google geladen. Kauf-Ereignis einmal je Bestellung auf der Bestellbestätigung. */
  var GT_PEND = null, gtBound = false;
  function gtOk() { return !!(S.cat && S.cat.gtag && S.cat.gtag.id && window.FSConsent && window.FSConsent.has("marketing")); }
  function gtLoad() {
    if (!gtOk()) return false;
    if (!window.gtag) {
      var id = S.cat.gtag.id; window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag("consent", "default", { ad_storage: "granted", ad_user_data: "granted", ad_personalization: "denied", analytics_storage: "granted" });
      window.gtag("js", new Date()); window.gtag("config", id);
      var aw = /^(AW-\d+)\//.exec(S.cat.gtag.label || ""); if (aw && aw[1] !== id) window.gtag("config", aw[1]);   // Ads-Conversion („AW-…/Label“) zusätzlich zum Merchant-Tag GT-…
      var sc = document.createElement("script"); sc.async = true; sc.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id); document.head.appendChild(sc);
    }
    return true;
  }
  function gtFlush() {
    var o = GT_PEND; if (!o || !gtLoad()) return; GT_PEND = null;
    var k = "ps-conv-" + o.nr; try { if (localStorage.getItem(k)) return; localStorage.setItem(k, "1"); } catch (e) {}
    var net = Math.round((+o.net || 0) * 100) / 100, g = S.cat.gtag;
    window.gtag("event", "purchase", { transaction_id: o.nr, value: net, tax: Math.round(((+o.gross || 0) - net) * 100) / 100, shipping: 0, currency: "EUR",
      items: [{ item_id: o.pkey || "", item_name: o.product || "", price: net, quantity: 1 }] });
    var st = /^AW-\d+\//.test(g.label || "") ? g.label : g.label && /^AW-/.test(g.id) ? g.id + "/" + g.label : "";
    if (st) window.gtag("event", "conversion", { send_to: st, value: net, currency: "EUR", transaction_id: o.nr });
  }
  function gtInit() {
    if (gtBound || !S.cat || !S.cat.gtag) return; gtBound = true;
    var bind = function () { if (!window.FSConsent) return false; window.FSConsent.onChange(function (c) { if (c && c.marketing) { gtLoad(); gtFlush(); } else if (window.gtag) window.gtag("consent", "update", { ad_storage: "denied", ad_user_data: "denied", analytics_storage: "denied" }); }); gtLoad(); return true; };
    if (!bind()) window.addEventListener("fs-consent:ready", function () { bind(); gtFlush(); }, { once: true });
  }
  function renderStatus(o, id, t) {
    var hd = statusHead(o, SF, Date.now()), k = hd.key;
    if (k === "fresh" && o.nr) { GT_PEND = o; gtFlush(); }
    LIVE.o = o; LIVE.id = id; LIVE.t = t;
    var tr = trackHtml(o.status, o.steps), tc = trackCard(o, id, t), fb = k === "problem" || k === "rejected" || k === "pay" ? "" : srcHtml(o, id, t) + fbHtml(o, id, t), pf = k === "pay" || k === "rejected" ? "" : redoHtml(o, id, t) + proofHtml(o, id, t);
    var body = k === "pay" ? '<div class="btn-row" style="justify-content:center"><button type="button" class="ps-btn primary" data-act="retrypay:' + esc(id) + "|" + esc(t) + '">Erneut bezahlen</button></div>'
      : k === "rejected" ? "" : k === "shipped" ? tc + tr + fb : k === "delivered" ? fb + tr + tc : pf + tr + tc + fb;
    var ofl = (o.files || []).length && k !== "pay" ? '<p class="ps-ofiles">' + o.files.map(function (f) { return '<a class="ps-btn small ghost" href="' + esc(f.url) + '" target="_blank" rel="noopener">📄 ' + esc(f.label) + " ansehen</a>"; }).join(" ") + "</p>" : "";
    body += ofl;
    if (o.probe && !o.probe.used && k !== "pay" && k !== "rejected") body = '<div class="ps-pfx"><h3>Probedruck gefällt? Jetzt die Auflage bestellen</h3><p><span>Gutschrift für die Auflage</span> <b>' + eur(o.business ? o.probe.net : o.probe.gross) + "</b> · <b data-noi18n>" + esc(o.probe.code) + "</b></p>" + (o.probe.min ? "<p>Die Gutschrift gilt ab 100 € netto Bestellwert der Auflage.</p>" : "") + '<a class="ps-btn primary" href="' + esc(o.probe.url) + '">Auflage bestellen</a></div>' + body;
    var h = '<div class="big" aria-hidden="true">' + hd.icon + "</div><h2>" + hd.title + "</h2>" + (k === "pay" ? "" : hd.sub) + hd.html + body +
      (o.groupSize > 1 && k !== "pay" && k !== "rejected" ? '<p class="pd-muted ps-grp">Teil eines Warenkorbs mit ' + o.groupSize + " Positionen – alle Bestellungen findest du in der Bestätigungsmail" + (S.me ? " und in deinem Kundenkonto" : "") + ".</p>" : "") +
      (k === "pay" ? "" : '<div class="btn-row ps-sbtns"><a class="ps-btn" href="/print">' + (k === "rejected" || k === "problem" ? "Zum Shop" : "Weitere Drucksachen bestellen") + "</a>" + (S.me ? '<a class="ps-btn" href="/print?konto">Mein Konto</a>' : "") + "</div>");
    var pv = ""; try { pv = localStorage.getItem("fsc-print-verify") || ""; } catch (e) {}
    if (!pv && !S.me && o.canAccount && k !== "pay" && k !== "rejected") h += '<div class="ps-verify ps-mkacct" id="konto"><h3>Als Kundenkonto speichern?</h3><p>Du hast als Gast bestellt. Mit einem Passwort wird daraus dein Kundenkonto – Bestellungen, Rechnungen und Sendungsverfolgung an einem Ort, nachbestellen mit einem Klick.</p>' +
      '<form class="ps-form" data-mkacct="' + esc(id) + "|" + esc(t) + '" novalidate><div class="ps-uidrow"><input type="password" name="password" autocomplete="new-password" minlength="8" placeholder="Passwort (mind. 8 Zeichen)" aria-label="Passwort (mind. 8 Zeichen)"><button type="submit" class="ps-btn primary small">Konto anlegen</button></div><p class="ps-err" role="alert" hidden></p></form></div>';
    if (pv && !S.me) { S.acct.email = pv; S.acct.mode = "code"; h += '<div class="ps-verify"><h3>Kundenkonto bestätigen</h3><p>Wir haben dir einen Code an <b>' + esc(pv) + '</b> geschickt.</p><form class="ps-form" data-acct-form="verify" novalidate><div class="ps-uidrow"><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" class="ps-code" aria-label="Code"><button type="submit" class="ps-btn primary small">Bestätigen</button></div></form></div>'; }
    root.innerHTML = '<div class="ps-panel ps-status st-' + k + '" data-oid="' + esc(id) + '" data-t="' + esc(t) + '" data-st="' + esc(o.status) + '" data-sig="' + esc(liveSig(o)) + '">' + h + "</div>";
    headUpdate();   // Bestellseite: in der Handy-Leiste nicht „Start“ markieren
    if ((location.hash === "#freigabe" || location.hash === "#konto" || location.hash === "#neu" || location.hash === "#lieferzeit") && !S.pfScrolled) { var pfx = document.getElementById(location.hash.slice(1)); if (pfx) { S.pfScrolled = true; setTimeout(function () { pfx.scrollIntoView({ block: "start", behavior: "smooth" }); var pw = pfx.querySelector('input[type="password"]'); if (pw) pw.focus({ preventScroll: true }); }, 150); } }   // aus der Mail: Freigabe bzw. „Kundenkonto anlegen“
  }
  // Lieferzeit nach Druckdaten-Korrektur (Simon 15.11.2026): aktuellen Termin zeigen, ändern; Aufpreis je nach Zahlart auf die Rechnung bzw. per Online-Zahlung
  function ldzHtml(o, id, t) {
    if (!o.redate && !(o.extras || []).length && !o.extraOpen) return "";
    var ex = (o.extras || []).map(function (x) { return "<li>" + esc(x.label) + " · " + eur(o.business ? x.net : x.gross) + (x.paid ? " · bezahlt" : "") + "</li>"; }).join("");
    return '<div class="ps-pfx ps-ldz" id="lieferzeit"><h3>🚚 Lieferzeit</h3><p>Voraussichtliche Lieferung: <b>' + (o.deliveryDate ? esc(dDue(o.deliveryDate)) : "wird nach der Prüfung festgelegt") + "</b></p>" +
      (o.extraOpen ? '<p class="pd-muted">Die Zahlung für den Aufpreis ist noch offen – sobald sie eingegangen ist, gilt der neue Termin.</p>' : "") + (ex ? '<ul class="ps-ldz-x">' + ex + "</ul>" : "") +
      (o.redate ? '<p class="pd-muted">Weil die Druckdaten neu gekommen sind, kann sich der Termin verschoben haben. Du kannst ihn hier anpassen – auch schneller, gegen Aufpreis.</p><button type="button" class="ps-btn small" data-act="ldz:' + esc(id) + "|" + esc(t) + '">Lieferzeit ändern</button>' : "") + "</div>";
  }
  // Grafikaufbereitung anfordern: 1. Klick = Bestätigung, 2. Klick = verbindlich (Mollie-Zahlung bzw. auf die Rechnung)
  function grafikReq(v, b) {
    var a = String(v).split("|"), id = a[0], t = a[1], bx = b && b.closest(".ps-redo-g"), err = bx && bx.querySelector(".ps-err");
    if (!b) return;
    if (!b.hasAttribute("data-sure")) { b.setAttribute("data-sure", "1"); b.setAttribute("data-lab", b.textContent); b.textContent = "Ja, verbindlich anfordern · " + b.textContent.split("· ").pop();
      var no = document.createElement("button"); no.type = "button"; no.className = "ps-btn ghost small"; no.style.marginLeft = "8px"; no.textContent = "Abbrechen";
      no.onclick = function () { b.removeAttribute("data-sure"); b.textContent = b.getAttribute("data-lab"); no.remove(); }; b.insertAdjacentElement("afterend", no); return; }
    b.disabled = true; b.textContent = "Wird angefordert …"; if (err) err.hidden = true;
    api("/print/api/order/" + encodeURIComponent(id) + "/grafik?t=" + encodeURIComponent(t), {}).then(function (r) {
      if (r && r.checkoutUrl) { location.href = r.checkoutUrl; return; }
      if (!r || !r.ok) { b.disabled = false; b.textContent = b.getAttribute("data-lab") || "Grafikaufbereitung anfordern"; b.removeAttribute("data-sure"); var nx = b.nextElementSibling; if (nx && nx.tagName === "BUTTON") nx.remove();
        if (err) { err.textContent = (r && r.error) || "Das hat nicht geklappt – bitte erneut versuchen."; err.hidden = false; } return; }
      toast("Grafikaufbereitung angefordert ✓"); if (r.order) { if (LIVE.o) LIVE.o = r.order; renderStatus(r.order, id, t); } });
  }
  function ldzPick(v) {
    var a = String(v).split("|"), id = a[0], t = a[1], base = "/print/api/order/" + encodeURIComponent(id) + "/lieferzeit?t=" + encodeURIComponent(t);
    var back = document.activeElement, ov = document.createElement("div"); ov.className = "ps-pop ps-daypop"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Lieferzeit ändern");
    ov.innerHTML = '<div class="ps-pop-c ps-daypop-c"><div class="ps-daypop-h"><div><b>Lieferzeit ändern</b><small>Tippe auf einen Tag</small></div><button type="button" class="ps-pv-x" data-dpx aria-label="Schließen">✕</button></div><div class="ps-daypop-b"><span class="ps-spin"></span> Liefertermine werden geladen …</div></div>';
    document.body.appendChild(ov); document.documentElement.classList.add("ps-noscroll");
    var close = function () { document.removeEventListener("keydown", key); ov.remove(); document.documentElement.classList.remove("ps-noscroll"); if (back && back.focus) back.focus(); };
    var key = function (e) { if (e.key === "Escape") close(); }; document.addEventListener("keydown", key);
    var J = null, bx = ov.querySelector(".ps-daypop-b");
    ov.addEventListener("click", function (e) { if (e.target === ov || e.target.closest("[data-dpx]")) { close(); return; }
      var c = e.target.closest("[data-ld]"); if (!c || !J) return; var d = c.getAttribute("data-ld"), x = J.days.filter(function (y) { return y.d === d; })[0]; if (!x || x.current) return;
      var go = function () { bx.innerHTML = '<span class="ps-spin"></span> Wird übernommen …';
        api(base, { d: d }).then(function (r) { if (!r || !r.ok) { bx.innerHTML = '<p class="ps-err">' + esc((r && r.error) || "Das hat nicht geklappt – bitte erneut versuchen.") + "</p>"; return; }
          if (r.checkoutUrl) { location.href = r.checkoutUrl; return; }
          close(); toast("Lieferzeit geändert: " + dDue(d)); if (r.order) renderStatus(r.order, id, t); }); };
      if (!(x.extra > 0.004)) { go(); return; }
      bx.innerHTML = '<p>Neuer Termin <b>' + esc(dDue(d)) + "</b>" + (x.u !== "standard" ? " (" + esc(x.urgency) + ")" : "") + '.</p><p>Aufpreis: <b>' + eur(x.extra) + "</b>" + (J.business ? " netto" : " inkl. USt") + ".</p><p class=\"pd-muted\">" +
        (J.pay === "invoice" ? "Der Aufpreis kommt auf deine Rechnung." : "Du bezahlst den Aufpreis gleich online – der neue Termin gilt, sobald die Zahlung eingegangen ist. Die Rechnung dazu bekommst du per Mail.") + '</p><div class="btn-row"><button type="button" class="ps-btn" data-ldback>Zurück</button><button type="button" class="ps-btn primary" data-ldok>' + (J.pay === "invoice" ? "Termin übernehmen" : "Weiter zur Zahlung") + "</button></div>";
      bx.querySelector("[data-ldok]").onclick = go; bx.querySelector("[data-ldback]").onclick = function () { show(); }; });
    var show = function () { if (!J.days.length) { bx.innerHTML = '<p class="pd-muted">Gerade sind keine Liefertermine abrufbar – bitte später erneut oder melde dich bei uns.</p>'; return; }
      bx.innerHTML = (J.current && !J.curOk ? '<p class="ps-err">Der bisherige Termin (' + esc(dDue(J.current)) + ") ist nicht mehr möglich – bitte wähle einen neuen.</p>" : "") + '<p class="pd-muted">Preise ' + (J.business ? "netto" : "inkl. USt") + ', Versand inklusive.</p><div class="ps-ldz-l">' +
        J.days.map(function (x) { return '<button type="button" class="ps-ldz-d' + (x.current ? " on" : "") + '" data-ld="' + esc(x.d) + '"' + (x.current ? ' aria-current="true"' : "") + "><span><b>" + esc(dDue(x.d)) + "</b>" + (x.u !== "standard" ? ' <em class="ps-ldz-u">' + esc(x.urgency) + "</em>" : "") + "</span><span>" + (x.current ? "aktuell" : x.extra > 0.004 ? "+ " + eur(x.extra) : "ohne Aufpreis") + "</span></button>"; }).join("") + "</div>"; };
    api(base, null, "GET").then(function (j) { if (!j || !j.ok) { bx.innerHTML = '<p class="ps-err">' + esc((j && j.error) || "Liefertermine konnten nicht geladen werden.") + "</p>"; return; } J = j; show(); });
  }
  // Druckdaten abgelehnt (Wunsch Simon 10.11.2026): Grund anzeigen und neue Datei hochladen – gleiche Prüfung wie im Shop, ersetzt die Druckdatei der Bestellung
  function redoHtml(o, id, t) {
    var r = o.redo; if (!r) return "";
    var files = (o.files || []).map(function (f) { return '<a class="ps-btn small ghost" href="' + esc(f.url) + '" target="_blank" rel="noopener">📄 ' + esc(f.label) + " ansehen</a>"; }).join(" ");
    var up = function (lab) { return r.canUpload ? '<div class="ps-redo-u">' + (r.motifs ? '<label class="ps-lbl">Motiv <select class="ps-redo-m">' + Array.apply(null, Array(r.motifs)).map(function (_, i) { return '<option value="' + i + '">Motiv ' + (i + 1) + "</option>"; }).join("") + "</select></label>" : "") +
      '<label class="ps-btn primary ps-redo-b">' + lab + '<input type="file" accept="' + ACC_UP + ',.ai,.eps,.tif,.tiff,.svg,.zip" data-redoup hidden></label><span class="pd-muted">am besten PDF · auch JPG, PNG, AI, EPS · max. 500 MB · wir prüfen die Datei persönlich</span></div><div class="ps-redo-p" hidden><span class="ps-spin"></span> <span>Datei wird hochgeladen …</span></div><div class="ps-redo-c"></div><p class="ps-err" role="alert" hidden></p>' : ""; };
    // Grafikaufbereitung statt neuer Datei (Simon 08.12.2026): 25 € brutto, danach bereitet FS Creative die Daten auf und schickt sie zur Freigabe
    var gfee = eur(r.graphicFee || 25);
    var gbtn = r.canUpload && r.graphicOffer !== false ? '<div class="ps-redo-g"><p><b>Du möchtest, dass wir deine Druckdaten bearbeiten?</b> Das kostet dich nur ' + gfee + (o.business ? " (inkl. USt)" : "") + ' – wir bereiten sie druckfertig auf und schicken sie dir vor dem Druck zur Freigabe.</p>' +
      (r.graphicOpen ? '<p class="pd-muted">Die Zahlung für die Grafikaufbereitung ist noch offen – sobald sie eingegangen ist, legen wir los.</p>' : "") +
      '<button type="button" class="ps-btn primary ps-redo-b" data-act="grafik:' + esc(id) + "|" + esc(t) + '">Grafikaufbereitung anfordern · ' + gfee + '</button><p class="ps-err" role="alert" hidden></p></div>' : "";
    if (r.status === "kept") return '<div class="ps-pfx ok" id="neu" data-id="' + esc(id) + '" data-t="' + esc(t) + '"><h3>✓ Danke für deine Rückmeldung</h3><p>Wir drucken deine Daten so, wie du sie geschickt hast.</p></div>';
    if (r.status === "graphic") return '<div class="ps-pfx ok" id="neu" data-id="' + esc(id) + '" data-t="' + esc(t) + '"><h3>✓ Grafikaufbereitung beauftragt</h3><p>Danke! Wir bereiten deine Druckdaten jetzt druckfertig auf und schicken sie dir zur Freigabe. Erst wenn du sie freigegeben hast, geht der Auftrag in den Druck.</p>' + (files ? "<p>Bisherige Datei: " + files + "</p>" : "") + "</div>";
    if (r.status === "uploaded") return ldzHtml(o, id, t) + '<div class="ps-pfx ok" id="neu" data-id="' + esc(id) + '" data-t="' + esc(t) + '"><h3>✓ Neue Druckdaten sind angekommen</h3><p>Danke! Wir prüfen sie und geben den Auftrag dann in den Druck. Bei Fragen melden wir uns.</p><p>' + files + "</p>" + (r.canUpload ? "<details><summary>Doch eine andere Datei hochladen</summary>" + up("Andere Datei wählen") + "</details>" : "") + "</div>";
    return '<div class="ps-pfx warn" id="neu" data-id="' + esc(id) + '" data-t="' + esc(t) + '"><h3>Bitte neue Druckdaten hochladen</h3><p>Wir haben deine Druckdaten angesehen – so können wir sie leider noch nicht drucken lassen.</p>' +
      (r.reason ? '<p class="ps-pfx-n"><b>Grund:</b> ' + esc(r.reason) + "</p>" : "") + (files ? "<p>Bisherige Datei: " + files + "</p>" : "") + up("Neue Datei hochladen") + gbtn + "</div>";
  }
  document.addEventListener("change", function (e) {
    var inp = e.target; if (!inp || !inp.hasAttribute || !inp.hasAttribute("data-redoup")) return; var f = inp.files && inp.files[0]; inp.value = ""; if (!f) return;
    var bx = inp.closest(".ps-pfx"), err = bx.querySelector(".ps-err"), pr = bx.querySelector(".ps-redo-p"), ck = bx.querySelector(".ps-redo-c"), ms = bx.querySelector(".ps-redo-m");
    err.hidden = true; ck.innerHTML = "";
    if (f.size > UP_MAX) { err.textContent = "Die Datei ist größer als 500 MB."; err.hidden = false; return; }
    if (!/\.(pdf|jpe?g|png|ai|eps|tiff?|svg|zip)$/i.test(f.name)) { err.textContent = "Bitte PDF, JPG, PNG, AI oder EPS hochladen."; err.hidden = false; return; }
    /* Simon 20.11.2026: fehlen Seiten (z. B. nur Vorderseite), kann der Kunde bestätigen, dass der Rest weiß bleibt (keep=1) */
    var send = function (keep) {
    pr.hidden = false; var kb = bx.querySelector(".ps-redo-keep"); if (kb) kb.remove();
    var x = upXhr(); x.open("POST", "/print/api/order/" + encodeURIComponent(bx.getAttribute("data-id")) + "/reupload?t=" + encodeURIComponent(bx.getAttribute("data-t")) + (ms ? "&motif=" + encodeURIComponent(ms.value) : "") + (keep ? "&keep=1" : ""));
    x.setRequestHeader("X-Print-Shop", "1"); x.setRequestHeader("Content-Type", "application/octet-stream"); x.setRequestHeader("X-File-Name", encodeURIComponent(f.name));
    upPop("up", 0, f.name);
    x.upload.onprogress = function (ev) { if (ev.lengthComputable) { var pc = Math.round(ev.loaded / ev.total * 100); pr.lastChild.textContent = ev.loaded < ev.total ? "Datei wird hochgeladen … " + pc + " %" : "Datei wird gespeichert …"; upPop(pc >= 100 ? "check" : "up", pc, f.name); } };
    x.onload = function () { upPop("close"); pr.hidden = true; var j = {}; try { j = JSON.parse(x.responseText); } catch (e2) {}
      if (j.file && !j.ok) ck.innerHTML = checksHtml(j.file.checks || []);   /* Simon 23.11.2026: nach erfolgreichem Upload keine Prüfergebnisse zeigen – die Prüfung macht Simon */
      if (!j.ok) { err.textContent = j.error || "Upload fehlgeschlagen – bitte erneut versuchen."; err.hidden = false;
        if (j.canKeep) { var b = document.createElement("button"); b.type = "button"; b.className = "ps-btn primary ps-redo-keep"; b.style.marginTop = "10px"; b.textContent = "So übernehmen – fehlende Seite bleibt weiß"; b.onclick = function () { err.hidden = true; send(true); }; err.insertAdjacentElement("afterend", b); }
        return; }
      if (LIVE.o) { LIVE.o.redo = j.redo; LIVE.o.files = j.files; if (j.redo.status === "uploaded") { renderStatus(LIVE.o, LIVE.id, LIVE.t); return; } }
      toast("Motiv hochgeladen ✓ – bitte auch die übrigen Motive"); };
    x.onerror = function () { upPop("close"); pr.hidden = true; err.textContent = "Upload fehlgeschlagen – bitte erneut versuchen."; err.hidden = false; };
    x.send(f);
    };
    send(false);
  });
  // Druckfreigabe (Wunsch Simon 05.11.2026): aufbereitete bzw. ausgetauschte Druckdaten ansehen und freigeben – oder Änderung wünschen
  function proofHtml(o, id, t) {
    var pf = o.proof; if (!pf) return "";
    var files = (pf.files || []).map(function (f) { return '<a class="ps-btn small" href="' + esc(f.url) + '" target="_blank" rel="noopener">📄 ' + esc(f.label) + " ansehen</a>"; }).join(" ");
    if (pf.status === "approved") return '<div class="ps-pfx ok" id="freigabe"><h3>✓ Druckdaten freigegeben</h3><p>Danke! Wir geben deinen Auftrag jetzt in den Druck.</p><p>' + files + "</p></div>";
    if (pf.status === "changes") return '<div class="ps-pfx" id="freigabe"><h3>Änderungswunsch ist angekommen</h3><p>Wir passen die Druckdaten an und schicken sie dir erneut zur Freigabe.' + (pf.reply ? "<br><i>„" + esc(pf.reply) + "“</i>" : "") + "</p></div>";
    return '<div class="ps-pfx warn" id="freigabe" data-id="' + esc(id) + '" data-t="' + esc(t) + '"><h3>Bitte deine Druckdaten freigeben</h3><p>Wir haben deine Druckdaten ' + (o.check === "graphic" ? "druckfertig aufbereitet" : "geprüft und angepasst") + '. Sieh sie dir bitte an – gedruckt wird erst nach deiner Freigabe.</p>' +
      (pf.note ? '<p class="ps-pfx-n"><b>Hinweis von uns:</b> ' + esc(pf.note) + "</p>" : "") + "<p>" + files + "</p>" +
      '<div class="btn-row"><button type="button" class="ps-btn primary" data-pfok>Druckdaten freigeben</button><button type="button" class="ps-btn" data-pfchg>Änderung wünschen</button></div>' +
      '<div class="ps-pfx-c" hidden><textarea rows="3" maxlength="2000" placeholder="Was sollen wir ändern?" aria-label="Was sollen wir ändern?"></textarea><button type="button" class="ps-btn small" data-pfsend>Änderungswunsch senden</button></div><p class="ps-err" role="alert" hidden></p></div>';
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-pfok],[data-pfchg],[data-pfsend]"); if (!b) return;
    var bx = b.closest(".ps-pfx"), err = bx.querySelector(".ps-err"), c = bx.querySelector(".ps-pfx-c");
    if (b.hasAttribute("data-pfchg")) { c.hidden = !c.hidden; if (!c.hidden) c.querySelector("textarea").focus(); return; }
    var body = b.hasAttribute("data-pfok") ? { op: "approve" } : { op: "change", text: c.querySelector("textarea").value };
    b.disabled = true; err.hidden = true;
    api("/print/api/order/" + encodeURIComponent(bx.getAttribute("data-id")) + "/proof?t=" + encodeURIComponent(bx.getAttribute("data-t")), body).then(function (j) {
      if (j.ok) { if (LIVE.o) { LIVE.o.proof = j.proof; bx.outerHTML = proofHtml(LIVE.o, LIVE.id, LIVE.t); } return; }
      err.textContent = j.error || "Hat nicht geklappt – bitte später erneut versuchen."; err.hidden = false; b.disabled = false;
    }).catch(function () { err.textContent = "Hat nicht geklappt – bitte später erneut versuchen."; err.hidden = false; b.disabled = false; });
  });
  // Feedback (Wunsch Simon 19.10.2026): direkt nach der Bestellung zum Bestellvorgang, nach dem Versand zu den Drucksachen.
  // Danach – für alle, unabhängig von den Sternen (Google verbietet Bewertungs-Filter) – „Auch auf Google bewerten“, wenn ein Link hinterlegt ist.
  var FOUND = ["Google-Suche", "Google Maps", "Empfehlung", "Instagram", "Facebook", "Flyer/Werbung", "Schon Kunde", "Sonstiges"];
  var FOUND_Q = { "Google-Suche": "Wonach hast du gesucht? (optional)", "Empfehlung": "Von wem? (optional)", "Flyer/Werbung": "Wo hast du uns gesehen? (optional)", "Sonstiges": "Wo denn? (optional)" };
  function fbThanks(r, url) {
    return '<div class="ps-fb-done"><p class="ok"><b>Danke für dein Feedback!</b>' + (r ? (r >= 4 ? " Das freut uns sehr." : " Wir schauen uns das genau an.") : "") + "</p>" +
      (url ? '<p class="g">Magst du deine Erfahrung auch auf Google teilen? Das hilft anderen bei der Entscheidung.</p><a class="ps-btn small" href="' + esc(url) + '" target="_blank" rel="noopener">Auch auf Google bewerten ↗</a>' : "") + "</div>";
  }
  // „Wie hast du uns gefunden?“ als eigene Frage (Wunsch Simon 30.10.2026): ein Tipp genügt, ohne Sterne; einmal je Bestellung
  function srcHtml(o, id, t) {
    if ((o.feedback || {}).source) return "";
    return '<div class="ps-fb ps-src" data-id="' + esc(id) + '" data-t="' + esc(t) + '"><fieldset class="ps-fb-src"><legend>Wie hast du uns gefunden? <span>(ein Tipp genügt)</span></legend><div class="ch">' +
      FOUND.map(function (x) { return '<button type="button" aria-pressed="false" data-fbsrc="' + esc(x) + '">' + esc(x) + "</button>"; }).join("") +
      '</div><input type="text" class="ps-fb-srct" maxlength="120" hidden aria-label="Ergänzung (optional)"></fieldset><button type="button" class="ps-btn small" data-srcsend hidden>Senden</button><p class="ps-fb-msg" role="status"></p></div>';
  }
  function srcSend(bx, v, txt) {
    var msg = bx.querySelector(".ps-fb-msg"), sb = bx.querySelector("[data-srcsend]"); if (sb) sb.disabled = true; msg.textContent = "";
    api("/print/api/order/" + encodeURIComponent(bx.getAttribute("data-id")) + "/feedback?t=" + encodeURIComponent(bx.getAttribute("data-t")), { stage: "source", source: v, sourceText: txt || "" }).then(function (j) {
      if (j.ok) { bx.className = "ps-fb done"; bx.innerHTML = '<div class="ps-fb-done"><p class="ok"><b>Danke!</b> Das hilft uns sehr.</p></div>'; if (LIVE.o) { LIVE.o.feedback = LIVE.o.feedback || {}; LIVE.o.feedback.source = true; } }
      else { msg.textContent = j.error || "Hat nicht geklappt – bitte später erneut versuchen."; if (sb) sb.disabled = false; }
    }).catch(function () { msg.textContent = "Hat nicht geklappt – bitte später erneut versuchen."; if (sb) sb.disabled = false; });
  }
  function fbHtml(o, id, t) {
    var f = o.feedback || {}, shipped = o.status === "shipped" || o.status === "delivered", ask = shipped ? (f.product ? "" : "product") : (f.order ? "" : "order");
    if (!ask) return f.order || f.product ? '<div class="ps-fb done">' + fbThanks(0, o.reviewUrl) + "</div>" : "";
    return '<div class="ps-fb" id="feedback" data-fb="' + ask + '" data-id="' + esc(id) + '" data-t="' + esc(t) + '"><h3>' + (ask === "product" ? "Wie zufrieden bist du mit deinen Drucksachen?" : "Wie war das Bestellen bei uns?") + "</h3>" +
      '<div class="ps-fb-stars" role="radiogroup" aria-label="Bewertung von 1 bis 5 Sternen (Pflichtfeld)">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" role="radio" aria-checked="false" data-fbstar="' + n + '" aria-label="' + n + " von 5 Sternen" + '">★</button>'; }).join("") + "</div>" +
      '<label class="ps-fb-l" for="psFbTxt">Was können wir besser machen? <span>(optional)</span></label><textarea id="psFbTxt" maxlength="1000" rows="2" placeholder="' + (ask === "product" ? "z. B. Papier, Farben, Versand …" : "z. B. Gestaltung, Upload, Bezahlung …") + '"></textarea>' +
      '<button type="button" class="ps-btn primary small" data-fbsend>Feedback senden</button><p class="ps-fb-msg" role="status"></p></div>';
  }
  document.addEventListener("click", function (e) {
    var sb = e.target.closest && e.target.closest("[data-fbstar]");
    if (sb) { var box = sb.closest(".ps-fb"), n = +sb.getAttribute("data-fbstar"); box.setAttribute("data-r", n); box.querySelector(".ps-fb-msg").textContent = "";
      [].forEach.call(box.querySelectorAll("[data-fbstar]"), function (b) { var v = +b.getAttribute("data-fbstar"); b.classList.toggle("on", v <= n); b.setAttribute("aria-checked", String(v === n)); }); return; }
    var sc = e.target.closest && e.target.closest("[data-fbsrc]");
    if (sc) { var fs = sc.closest(".ps-fb-src"), on = sc.getAttribute("aria-pressed") !== "true", inp = fs.querySelector(".ps-fb-srct"), v0 = sc.getAttribute("data-fbsrc"), sbx = sc.closest(".ps-src");
      [].forEach.call(fs.querySelectorAll("[data-fbsrc]"), function (b) { b.setAttribute("aria-pressed", String(on && b === sc)); });
      inp.hidden = !(on && FOUND_Q[v0]); if (!inp.hidden) { inp.placeholder = FOUND_Q[v0]; inp.setAttribute("aria-label", FOUND_Q[v0]); inp.focus(); }
      if (sbx) { var ssb = sbx.querySelector("[data-srcsend]"); ssb.hidden = inp.hidden; if (on && !FOUND_Q[v0]) srcSend(sbx, v0, ""); } return; }
    var ssd = e.target.closest && e.target.closest("[data-srcsend]");
    if (ssd) { var sbx2 = ssd.closest(".ps-src"), sel = sbx2.querySelector('[data-fbsrc][aria-pressed="true"]'); if (sel) srcSend(sbx2, sel.getAttribute("data-fbsrc"), sbx2.querySelector(".ps-fb-srct").value); return; }
    var fsb = e.target.closest && e.target.closest("[data-fbsend]"); if (!fsb) return;
    var bx = fsb.closest(".ps-fb"), r = +bx.getAttribute("data-r") || 0, msg = bx.querySelector(".ps-fb-msg");
    if (!r) { msg.textContent = "Bitte zuerst 1 bis 5 Sterne wählen."; var s1 = bx.querySelector("[data-fbstar]"); if (s1) s1.focus(); return; }
    fsb.disabled = true; msg.textContent = "";
    api("/print/api/order/" + encodeURIComponent(bx.getAttribute("data-id")) + "/feedback?t=" + encodeURIComponent(bx.getAttribute("data-t")), { stage: bx.getAttribute("data-fb"), rating: r, text: bx.querySelector("textarea").value }).then(function (j) {
      if (j.ok) { bx.className = "ps-fb done"; bx.removeAttribute("data-r"); bx.innerHTML = fbThanks(r, j.reviewUrl); if (LIVE.o) { LIVE.o.feedback = LIVE.o.feedback || {}; LIVE.o.feedback[bx.getAttribute("data-fb")] = true; } }
      else { msg.textContent = j.error || "Hat nicht geklappt – bitte später erneut versuchen."; fsb.disabled = false; }
    }).catch(function () { msg.textContent = "Hat nicht geklappt – bitte später erneut versuchen."; fsb.disabled = false; });
  });
  // Fortschritt der Bestellung als Zeitleiste – mit Datum je Schritt (bestellt am, Datencheck am, in Produktion seit, versendet am, zugestellt am / voraussichtlich)
  var TRACK_L = ["Bestellt", "Datencheck", "In Produktion", "Versendet", "Zugestellt"], TRACK_K = ["ordered", "check", "production", "shipped", "delivered"];
  var TRACK_AT = { paid: 1, invoice_requested: 1, ordered: 2, in_production: 2, problem: 2, shipped: 3, delivered: 4 };
  function trackHtml(st, sd) {
    var at = TRACK_AT[st]; if (at == null) return "";
    var fin = st === "delivered"; sd = sd || {};
    return '<ol class="ps-track" aria-label="Bestellfortschritt">' + TRACK_L.map(function (l, i) {
      var c = i < at || fin ? "done" : i === at ? "cur" + (st === "problem" ? " warn" : "") : "", v = sd[TRACK_K[i]], d = "";
      if (c === "cur warn") { l = "In Klärung"; v = ""; }   // wie in der Liste; kein „seit …“, solange etwas offen ist
      if (c === "done" && v) d = dNum(v);
      else if (i === 2 && c && v) d = "seit " + dNum(v);
      else if (c && v) d = dNum(v);
      else if (i === 4 && !fin && st !== "problem" && sd.expected && !dPast(sd.expected)) d = "ca. " + dNum(sd.expected);
      return '<li class="' + c + '"' + (c.indexOf("cur") === 0 ? ' aria-current="step"' : "") + '><i aria-hidden="true">' + (c === "done" ? "✓" : i + 1) + '</i><span class="l">' + l + "</span>" + (d ? "<small>" + nbsp(d) + "</small>" : "<small></small>") + "</li>"; }).join("") + "</ol>";
  }
  // Bestellliste im Konto: Link, Metazeile ohne hängende Trennpunkte, kompakter Fortschritt, einheitliche Knöpfe
  function ordUrl(o) { return "/print?bestellung=" + encodeURIComponent(o.id) + "&t=" + encodeURIComponent(o.token); }
  function ordMeta(o) { return '<span class="ps-meta"><span class="in"><span>' + esc(o.nr) + "</span><span>" + esc(new Date(o.createdAt).toLocaleDateString(LOC)) + "</span><span>" + stk(o.copies) + "</span></span></span>"; }
  var CHIP = { pending_payment: ["Zahlung offen", "warn"], payment_failed: ["Zahlung fehlgeschlagen", "bad"], paid: ["Datencheck", "run"], invoice_requested: ["Wird geprüft", "run"], ordered: ["In Produktion", "run"], in_production: ["In Produktion", "run"],
    problem: ["In Klärung", "warn"], shipped: ["Versendet", "ship"], delivered: ["Zugestellt", "ok"], rejected: ["Storniert", "bad"] };
  function miniTrack(o) {
    var c = CHIP[o.status] || [o.statusText || o.status, ""], at = TRACK_AT[o.status], fin = o.status === "delivered", sd = o.steps || {}, d = [];
    if (fin) { if (sd.delivered) d.push("am " + dNum(sd.delivered)); }
    else if (o.status === "shipped") { if (sd.shipped) d.push("am " + dNum(sd.shipped)); }
    else if ((o.status === "ordered" || o.status === "in_production") && sd.production) d.push("seit " + dNum(sd.production));
    if (o.status === "problem") d.push("wir melden uns bei dir");
    if (o.status === "rejected") { var pm = o.payment || {}; if (pm.refunded) d.push("Betrag wird erstattet"); else if (pm.method === "invoice") d.push("Rechnung entfällt"); }
    if (!fin && at != null && o.status !== "problem" && sd.expected && !dPast(sd.expected)) d.push((o.status === "shipped" ? "Zustellung" : "Lieferung") + " ca. " + dNum(sd.expected));
    var dots = at == null ? "" : '<span class="dots" aria-hidden="true">' + [0, 1, 2, 3, 4].map(function (i) { return "<i" + (i < at || fin ? ' class="done"' : i === at ? ' class="cur"' : "") + "></i>"; }).join("") + '</span><span class="ps-sr">Schritt ' + ((fin ? 4 : at) + 1) + " von 5: </span>";
    return '<div class="ps-mtrack' + (c[1] ? " st-" + c[1] : "") + '">' + dots + '<span class="ps-ost">' + esc(c[0]) + "</span>" + (d.length ? '<span class="ps-mtd">' + nbsp(d.join(" · ")) + "</span>" : "") + "</div>";
  }
  function ordActs(o, big) {
    var tr = o.tracks && o.tracks.length, ship = tr && o.status === "shipped";
    return '<div class="ps-oacts">' + (tr ? '<a class="ps-btn small' + (ship ? " primary" : "") + '" href="' + esc(o.tracks[0]) + '" target="_blank" rel="noopener">Sendung verfolgen ↗</a>' : "") +
      (o.probe && !o.probe.used && o.status !== "rejected" ? '<a class="ps-btn small primary" href="' + esc(o.probe.url) + '" title="Gutschrift für die Auflage: ' + eur(o.business ? o.probe.net : o.probe.gross) + '">Auflage bestellen</a>' : "") +
      (o.canReorder && !o.probe ? '<button type="button" class="ps-btn small' + (big && !ship ? " primary" : "") + '" data-act="reorder:' + esc(o.id) + '">Nochmal bestellen</button>' : "") +
      (o.files || []).map(function (f) { return '<a class="ps-btn small ghost" href="' + esc(f.url) + '" target="_blank" rel="noopener">📄 ' + esc(f.label) + "</a>"; }).join("") +   // Druck-PDF ansehen (Wunsch Simon 05.11.2026)
      '<a class="ps-btn small ghost" href="' + ordUrl(o) + '">Details</a></div>';
  }
  // Sendungsverfolgung: Paketdienst, Sendungsnummer mit Kopier-Knopf, Link; „Status aktualisieren“ fragt Print.com (höchstens alle 15 min)
  var COPY_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  function trackCard(o, id, t) {
    var ti = o.trackInfo || [], open = ["ordered", "in_production", "shipped", "problem"].indexOf(o.status) > -1, upd = open ? '<button type="button" class="ps-link" data-act="statusref:' + esc(id) + "|" + esc(t) + '">Status aktualisieren</button>' : "";
    var chk = o.checkedAt ? "<span>Stand " + esc(nbsp(new Date(o.checkedAt).toLocaleString(LOC, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }))) + "</span>" : "";
    var ft = chk || upd ? '<p class="ft">' + chk + upd + "</p>" : "";
    if (ti.length) return '<div class="ps-trackc"><h3><span aria-hidden="true">📦</span> Sendungsverfolgung</h3>' + ti.map(function (x) {
        return '<div class="row"><div class="tx"><b>' + esc(x.carrier || "Paketdienst") + "</b>" + (x.code ? '<span class="sn"><span class="k">Sendungsnummer</span><span class="cd"><code>' + esc(x.code) + '</code><button type="button" class="ps-copy" data-copy="' + esc(x.code) + '" aria-label="Sendungsnummer kopieren" title="Sendungsnummer kopieren">' + COPY_SVG + "</button></span></span>" : "") +
          '</div><a class="ps-btn small' + (o.status === "shipped" ? " primary" : "") + '" href="' + esc(x.url) + '" target="_blank" rel="noopener">Sendung verfolgen ↗</a></div>'; }).join("") +
      ft + "</div>";
    if (open && o.status !== "problem") return '<div class="ps-trackc wait"><h3><span aria-hidden="true">📦</span> Sendungsverfolgung</h3><p>Sobald dein Paket unterwegs ist, erscheint hier die Sendungsverfolgung – und du bekommst sie zusätzlich per <span class="ps-nw">E-Mail</span>.</p>' + ft + "</div>";
    return "";
  }
  // Status leise aktualisieren: alle ~2 min, nur bei sichtbarem Tab und offenen Bestellungen; wer gerade tippt oder bewertet, wird nicht gestört
  var LIVE = { at: 0 }, LIVE_OPEN = ["paid", "invoice_requested", "ordered", "in_production", "shipped", "problem"];
  function liveSig(o) { var f = o.feedback || {}; return [o.status, o.deliveryDate || "", (o.extras || []).length, o.extraOpen ? 1 : 0, o.redate ? 1 : 0, o.checkedAt || "", (o.tracks || []).join(","), JSON.stringify(o.steps || {}), f.order ? 1 : 0, f.product ? 1 : 0, o.proof ? o.proof.status + o.proof.sentAt : "", o.redo ? o.redo.status + o.redo.sentAt + o.redo.uploadedAt : ""].join("|"); }
  function liveBusy() {
    var a = document.activeElement; if (a && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    if (root.querySelector('.ps-fb[data-r], .ps-fb [aria-pressed="true"]')) return true;
    return [].some.call(root.querySelectorAll(".ps-status textarea, .ps-status input"), function (x) { return !!x.value; });
  }
  function liveTick(force) {
    if (document.visibilityState === "hidden" || (!force && Date.now() - LIVE.at < 115e3)) return;
    var sp = root.querySelector(".ps-status[data-oid]");
    if (sp) {
      if (LIVE_OPEN.indexOf(sp.getAttribute("data-st")) < 0) return;
      LIVE.at = Date.now(); var id = sp.getAttribute("data-oid"), t = sp.getAttribute("data-t");
      api("/print/api/order/" + encodeURIComponent(id) + "?t=" + encodeURIComponent(t)).then(function (j) {
        if (!j.ok || !root.contains(sp) || liveSig(j.order) === sp.getAttribute("data-sig")) return;
        if (liveBusy()) { LIVE.at = Date.now() - 85e3; return; }   // in ~30 s erneut versuchen
        var y = window.scrollY; renderStatus(j.order, id, t); window.scrollTo(0, y);
      }).catch(function () {});
      return;
    }
    if (S.view !== "konto" || !S.me || !root.querySelector(".ps-acct")) return;
    var open = S.orders.filter(function (o) { return LIVE_OPEN.indexOf(o.status) > -1 && o.token; }).slice(0, 5); if (!open.length) return;
    LIVE.at = Date.now();
    Promise.all(open.map(function (o) { return api("/print/api/order/" + encodeURIComponent(o.id) + "?t=" + encodeURIComponent(o.token)).catch(function () { return {}; }); })).then(function (rs) {
      var ch = false;
      rs.forEach(function (j, i) { var o = open[i]; if (!j || !j.ok || liveSig(j.order) === liveSig(o)) return; ["status", "statusText", "tracks", "trackInfo", "checkedAt", "steps", "feedback", "deliveryDate"].forEach(function (k) { o[k] = j.order[k]; }); ch = true; });
      if (!ch || S.view !== "konto") return;
      var tab = S.acct.tab || "start", a = document.activeElement;
      if ((tab === "start" || tab === "orders") && !(a && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { var y = window.scrollY; render0(); window.scrollTo(0, y); }
    });
  }
  setInterval(liveTick, 30e3);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") liveTick(); });
  function retryPay(v) { var p = v.split("|"); fetch("/print/api/order/" + encodeURIComponent(p[0]) + "/pay?t=" + encodeURIComponent(p[1]), { method: "POST", headers: H, body: "{}" }).then(function (r) { return r.json(); }).then(function (j) { if (j.ok && j.checkoutUrl) location.href = j.checkoutUrl; else toast(j.error || "Zahlung nicht möglich", true); }); }
})();
