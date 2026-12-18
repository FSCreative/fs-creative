/*! FS Consent 1.0.1 · Cookie- & Einwilligungs-Banner · FS Creative · fs-creative.at */
(function () {
  'use strict';
  if (window.FSConsent) return;
  var ME = document.currentScript;

  var KEY = 'fs-consent';
  var MAX_AGE = 365 * 24 * 60 * 60 * 1000; // nach 12 Monaten erneut fragen
  var OPTIONAL = ['media', 'analytics', 'marketing'];

  // ---------------------------------------------------------------- Texte
  var T = {
    sie: {
      title: 'Cookies & externe Inhalte',
      text: 'Wir verwenden technisch notwendige Cookies, damit diese Website funktioniert. Mit Ihrer Zustimmung laden wir zusätzlich {list}. Dabei können Daten wie Ihre IP-Adresse an die jeweiligen Anbieter übertragen werden. Ihre Auswahl können Sie jederzeit unter „Cookie-Einstellungen“ ändern.',
      infoTitle: 'Cookies',
      infoText: 'Diese Website verwendet ausschließlich technisch notwendige Cookies bzw. lokalen Speicher. Es werden keine Cookies zu Werbe- oder Analysezwecken gesetzt.',
      acceptAll: 'Alle akzeptieren',
      necessaryOnly: 'Nur notwendige',
      settings: 'Einstellungen',
      save: 'Auswahl speichern',
      ok: 'Verstanden',
      back: 'Zurück',
      privacy: 'Datenschutz',
      imprint: 'Impressum',
      settingsTitle: 'Cookie-Einstellungen',
      settingsText: 'Wählen Sie, welche Inhalte wir laden dürfen. Notwendige Cookies sind immer aktiv.',
      always: 'Immer aktiv',
      services: 'Anbieter',
      includes: 'Umfasst',
      phText: 'Hier wird ein Inhalt von {service} angezeigt. Beim Laden werden Daten wie Ihre IP-Adresse an {provider} übertragen.',
      phRemember: 'Externe Medien immer erlauben',
      loadMap: 'Karte laden',
      loadVideo: 'Video laden',
      loadForm: 'Formular aktivieren',
      loadOther: 'Inhalt laden',
      and: 'und',
      cat: {
        necessary: ['Notwendig', 'Damit die Website funktioniert, z. B. zum Speichern dieser Auswahl, für Formulare, Warenkorb oder Login.'],
        media: ['Externe Medien', 'Inhalte anderer Plattformen wie Karten, Videos oder Social-Media-Beiträge.'],
        analytics: ['Statistik', 'Hilft uns zu verstehen, wie Besucher die Website nutzen, damit wir sie verbessern können.'],
        marketing: ['Marketing', 'Wird verwendet, um den Erfolg unserer Werbung zu messen (z. B. ob eine Bestellung über Google kam) – keine personalisierte Werbung.']
      },
      listCat: { media: 'externe Medien', analytics: 'Statistik-Dienste', marketing: 'Marketing-Dienste' }
    },
    du: {
      title: 'Cookies & externe Inhalte',
      text: 'Wir verwenden technisch notwendige Cookies, damit diese Website funktioniert. Mit deiner Zustimmung laden wir zusätzlich {list}. Dabei können Daten wie deine IP-Adresse an die jeweiligen Anbieter übertragen werden. Deine Auswahl kannst du jederzeit unter „Cookie-Einstellungen“ ändern.',
      infoTitle: 'Cookies',
      infoText: 'Diese Website verwendet ausschließlich technisch notwendige Cookies bzw. lokalen Speicher. Es werden keine Cookies zu Werbe- oder Analysezwecken gesetzt.',
      settingsText: 'Wähle, welche Inhalte wir laden dürfen. Notwendige Cookies sind immer aktiv.',
      phText: 'Hier wird ein Inhalt von {service} angezeigt. Beim Laden werden Daten wie deine IP-Adresse an {provider} übertragen.'
    },
    en: {
      title: 'Cookies & external content',
      text: 'We use technically necessary cookies to make this website work. With your consent we also load {list}. In doing so, data such as your IP address may be transmitted to the respective providers. You can change your choice at any time under “Cookie settings”.',
      infoTitle: 'Cookies',
      infoText: 'This website only uses technically necessary cookies or local storage. No cookies are set for advertising or analytics purposes.',
      acceptAll: 'Accept all',
      necessaryOnly: 'Necessary only',
      settings: 'Settings',
      save: 'Save selection',
      ok: 'Got it',
      back: 'Back',
      privacy: 'Privacy',
      imprint: 'Legal notice',
      settingsTitle: 'Cookie settings',
      settingsText: 'Choose which content we may load. Necessary cookies are always active.',
      always: 'Always active',
      services: 'Providers',
      includes: 'Includes',
      phText: 'Content from {service} is shown here. Loading it transmits data such as your IP address to {provider}.',
      phRemember: 'Always allow external media',
      loadMap: 'Load map',
      loadVideo: 'Load video',
      loadForm: 'Enable form',
      loadOther: 'Load content',
      and: 'and',
      cat: {
        necessary: ['Necessary', 'Required for the website to work, e.g. to remember this choice, for forms, cart or login.'],
        media: ['External media', 'Content from other platforms such as maps, videos or social media posts.'],
        analytics: ['Statistics', 'Helps us understand how visitors use the website so we can improve it.'],
        marketing: ['Marketing', 'Used to measure the success of our advertising (e.g. whether an order came via Google) – no personalised advertising.']
      },
      listCat: { media: 'external media', analytics: 'statistics services', marketing: 'marketing services' }
    },
    nl: {
      title: 'Cookies & externe inhoud',
      text: 'Wij gebruiken technisch noodzakelijke cookies om deze website te laten werken. Met uw toestemming laden wij daarnaast {list}. Daarbij kunnen gegevens zoals uw IP-adres aan de betreffende aanbieders worden doorgegeven. U kunt uw keuze altijd wijzigen via „Cookie-instellingen”.',
      infoTitle: 'Cookies',
      infoText: 'Deze website gebruikt uitsluitend technisch noodzakelijke cookies of lokale opslag. Er worden geen cookies voor reclame- of analysedoeleinden geplaatst.',
      acceptAll: 'Alles accepteren',
      necessaryOnly: 'Alleen noodzakelijke',
      settings: 'Instellingen',
      save: 'Keuze opslaan',
      ok: 'Begrepen',
      back: 'Terug',
      privacy: 'Privacybeleid',
      imprint: 'Wettelijke vermeldingen',
      settingsTitle: 'Cookie-instellingen',
      settingsText: 'Kies welke inhoud wij mogen laden. Noodzakelijke cookies zijn altijd actief.',
      always: 'Altijd actief',
      services: 'Aanbieders',
      includes: 'Omvat',
      phText: 'Hier wordt inhoud van {service} getoond. Bij het laden worden gegevens zoals uw IP-adres aan {provider} doorgegeven.',
      phRemember: 'Externe media altijd toestaan',
      loadMap: 'Kaart laden',
      loadVideo: 'Video laden',
      loadForm: 'Formulier activeren',
      loadOther: 'Inhoud laden',
      and: 'en',
      cat: {
        necessary: ['Noodzakelijk', 'Nodig om de website te laten werken, bijv. om deze keuze te onthouden, voor formulieren, winkelwagen of login.'],
        media: ['Externe media', 'Inhoud van andere platforms zoals kaarten, video’s of berichten op sociale media.'],
        analytics: ['Statistieken', 'Helpt ons te begrijpen hoe bezoekers de website gebruiken, zodat wij deze kunnen verbeteren.'],
        marketing: ['Marketing', 'Wordt gebruikt om het succes van onze reclame te meten (bv. of een bestelling via Google binnenkwam) – geen gepersonaliseerde reclame.']
      },
      listCat: { media: 'externe media', analytics: 'statistiekdiensten', marketing: 'marketingdiensten' }
    },
    // Französisch (Druckshop /print/fr, 02.12.2026)
    fr: {
      title: 'Cookies & contenus externes',
      text: 'Nous utilisons des cookies techniquement nécessaires au fonctionnement de ce site. Avec votre accord, nous chargeons également {list}. Des données telles que votre adresse IP peuvent alors être transmises aux fournisseurs concernés. Vous pouvez modifier votre choix à tout moment via « Paramètres des cookies ».',
      infoTitle: 'Cookies',
      infoText: 'Ce site utilise uniquement des cookies techniquement nécessaires ou le stockage local. Aucun cookie publicitaire ou de mesure d’audience n’est déposé.',
      acceptAll: 'Tout accepter',
      necessaryOnly: 'Nécessaires uniquement',
      settings: 'Paramètres',
      save: 'Enregistrer la sélection',
      ok: 'Compris',
      back: 'Retour',
      privacy: 'Confidentialité',
      imprint: 'Mentions légales',
      settingsTitle: 'Paramètres des cookies',
      settingsText: 'Choisissez les contenus que nous pouvons charger. Les cookies nécessaires sont toujours actifs.',
      always: 'Toujours actif',
      services: 'Fournisseurs',
      includes: 'Comprend',
      phText: 'Un contenu de {service} s’affiche ici. Son chargement transmet des données telles que votre adresse IP à {provider}.',
      phRemember: 'Toujours autoriser les médias externes',
      loadMap: 'Charger la carte',
      loadVideo: 'Charger la vidéo',
      loadForm: 'Activer le formulaire',
      loadOther: 'Charger le contenu',
      and: 'et',
      cat: {
        necessary: ['Nécessaires', 'Indispensables au fonctionnement du site, p. ex. pour mémoriser ce choix, pour les formulaires, le panier ou la connexion.'],
        media: ['Médias externes', 'Contenus d’autres plateformes comme des cartes, des vidéos ou des publications de réseaux sociaux.'],
        analytics: ['Statistiques', 'Nous aide à comprendre comment les visiteurs utilisent le site afin de l’améliorer.'],
        marketing: ['Marketing', 'Sert à mesurer l’efficacité de notre publicité (par ex. si une commande provient de Google) – aucune publicité personnalisée.']
      },
      listCat: { media: 'des médias externes', analytics: 'des services de statistiques', marketing: 'des services marketing' }
    },
    // Tschechisch (Druckshop /print/cz, 16.12.2026)
    cs: {
      title: 'Cookies a externí obsah',
      text: 'Používáme technicky nezbytné cookies, aby tento web fungoval. S Vaším souhlasem načítáme také {list}. Přitom mohou být příslušným poskytovatelům předány údaje, jako je Vaše IP adresa. Svou volbu můžete kdykoli změnit v „Nastavení cookies“.',
      infoTitle: 'Cookies',
      infoText: 'Tento web používá pouze technicky nezbytné cookies nebo místní úložiště. Nepoužíváme žádné reklamní ani analytické cookies.',
      acceptAll: 'Přijmout vše',
      necessaryOnly: 'Pouze nezbytné',
      settings: 'Nastavení',
      save: 'Uložit výběr',
      ok: 'Rozumím',
      back: 'Zpět',
      privacy: 'Ochrana osobních údajů',
      imprint: 'Tiráž',
      settingsTitle: 'Nastavení cookies',
      settingsText: 'Vyberte, jaký obsah smíme načítat. Nezbytné cookies jsou vždy aktivní.',
      always: 'Vždy aktivní',
      services: 'Poskytovatelé',
      includes: 'Zahrnuje',
      phText: 'Zde se zobrazí obsah služby {service}. Jeho načtením se předají údaje, jako je Vaše IP adresa, společnosti {provider}.',
      phRemember: 'Externí média vždy povolit',
      loadMap: 'Načíst mapu',
      loadVideo: 'Načíst video',
      loadForm: 'Aktivovat formulář',
      loadOther: 'Načíst obsah',
      and: 'a',
      cat: {
        necessary: ['Nezbytné', 'Potřebné pro provoz webu, např. pro uložení této volby, formuláře, košík nebo přihlášení.'],
        media: ['Externí média', 'Obsah z jiných platforem, jako jsou mapy, videa nebo příspěvky ze sociálních sítí.'],
        analytics: ['Statistiky', 'Pomáhají nám pochopit, jak návštěvníci web používají, abychom ho mohli zlepšit.'],
        marketing: ['Marketing', 'Slouží k měření úspěšnosti naší reklamy (např. zda objednávka přišla přes Google) – žádná personalizovaná reklama.']
      },
      listCat: { media: 'externí média', analytics: 'statistické služby', marketing: 'marketingové služby' }
    },
    // Estnisch (Druckshop /print/ee, 16.12.2026)
    et: {
      title: 'Küpsised ja väline sisu',
      text: 'Kasutame tehniliselt vajalikke küpsiseid, et see veebisait toimiks. Teie nõusolekul laadime ka {list}. Seejuures võidakse vastavatele teenusepakkujatele edastada andmeid, näiteks Teie IP-aadress. Oma valikut saate igal ajal muuta jaotises „Küpsiste seaded“.',
      infoTitle: 'Küpsised',
      infoText: 'See veebisait kasutab ainult tehniliselt vajalikke küpsiseid või kohalikku salvestusruumi. Reklaami- ega analüüsiküpsiseid ei kasutata.',
      acceptAll: 'Nõustu kõigiga',
      necessaryOnly: 'Ainult vajalikud',
      settings: 'Seaded',
      save: 'Salvesta valik',
      ok: 'Selge',
      back: 'Tagasi',
      privacy: 'Privaatsuspoliitika',
      imprint: 'Ettevõtte andmed',
      settingsTitle: 'Küpsiste seaded',
      settingsText: 'Valige, millist sisu tohime laadida. Vajalikud küpsised on alati aktiivsed.',
      always: 'Alati aktiivne',
      services: 'Teenusepakkujad',
      includes: 'Hõlmab',
      phText: 'Siin kuvatakse teenuse {service} sisu. Selle laadimisel edastatakse andmed, näiteks Teie IP-aadress, ettevõttele {provider}.',
      phRemember: 'Luba väline meedia alati',
      loadMap: 'Laadi kaart',
      loadVideo: 'Laadi video',
      loadForm: 'Aktiveeri vorm',
      loadOther: 'Laadi sisu',
      and: 'ja',
      cat: {
        necessary: ['Vajalikud', 'Vajalikud veebisaidi toimimiseks, nt selle valiku meelespidamiseks, vormide, ostukorvi või sisselogimise jaoks.'],
        media: ['Väline meedia', 'Sisu teistelt platvormidelt, näiteks kaardid, videod või sotsiaalmeedia postitused.'],
        analytics: ['Statistika', 'Aitab meil mõista, kuidas külastajad veebisaiti kasutavad, et saaksime seda paremaks muuta.'],
        marketing: ['Turundus', 'Kasutatakse meie reklaami tulemuslikkuse mõõtmiseks (nt kas tellimus tuli Google’i kaudu) – isikustatud reklaami ei kuvata.']
      },
      listCat: { media: 'välist meediat', analytics: 'statistikateenuseid', marketing: 'turundusteenuseid' }
    },
    // Italienisch (Druckshop /print/it, 16.12.2026)
    it: {
      title: 'Cookie e contenuti esterni',
      text: 'Utilizziamo cookie tecnicamente necessari per il funzionamento di questo sito. Con il Suo consenso carichiamo anche {list}. In tal caso dati come il Suo indirizzo IP possono essere trasmessi ai rispettivi fornitori. Può modificare la Sua scelta in qualsiasi momento tramite «Impostazioni cookie».',
      infoTitle: 'Cookie',
      infoText: 'Questo sito utilizza esclusivamente cookie tecnicamente necessari o la memoria locale del browser. Non vengono installati cookie pubblicitari né di analisi.',
      acceptAll: 'Accetta tutto',
      necessaryOnly: 'Solo necessari',
      settings: 'Impostazioni',
      save: 'Salva selezione',
      ok: 'Ho capito',
      back: 'Indietro',
      privacy: 'Privacy',
      imprint: 'Note legali',
      settingsTitle: 'Impostazioni cookie',
      settingsText: 'Scelga quali contenuti possiamo caricare. I cookie necessari sono sempre attivi.',
      always: 'Sempre attivi',
      services: 'Fornitori',
      includes: 'Comprende',
      phText: 'Qui viene visualizzato un contenuto di {service}. Caricandolo, dati come il Suo indirizzo IP vengono trasmessi a {provider}.',
      phRemember: 'Consenti sempre i media esterni',
      loadMap: 'Carica la mappa',
      loadVideo: 'Carica il video',
      loadForm: 'Attiva il modulo',
      loadOther: 'Carica il contenuto',
      and: 'e',
      cat: {
        necessary: ['Necessari', 'Indispensabili per il funzionamento del sito, ad es. per memorizzare questa scelta, per i moduli, il carrello o l’accesso.'],
        media: ['Media esterni', 'Contenuti di altre piattaforme come mappe, video o post dei social network.'],
        analytics: ['Statistiche', 'Ci aiutano a capire come i visitatori utilizzano il sito, per poterlo migliorare.'],
        marketing: ['Marketing', 'Servono a misurare l’efficacia della nostra pubblicità (ad es. se un ordine è arrivato tramite Google) – nessuna pubblicità personalizzata.']
      },
      listCat: { media: 'media esterni', analytics: 'servizi statistici', marketing: 'servizi di marketing' }
    },
    // Spanisch (Druckshop /print/es, 17.12.2026)
    es: {
      title: 'Cookies y contenidos externos',
      text: 'Utilizamos cookies técnicamente necesarias para el funcionamiento de este sitio web. Con su consentimiento cargamos también {list}. En ese caso, datos como su dirección IP pueden transmitirse a los respectivos proveedores. Puede modificar su elección en cualquier momento a través de «Configuración de cookies».',
      infoTitle: 'Cookies',
      infoText: 'Este sitio web utiliza exclusivamente cookies técnicamente necesarias o el almacenamiento local del navegador. No se instalan cookies publicitarias ni de análisis.',
      acceptAll: 'Aceptar todo',
      necessaryOnly: 'Solo necesarias',
      settings: 'Configuración',
      save: 'Guardar selección',
      ok: 'Entendido',
      back: 'Volver',
      privacy: 'Privacidad',
      imprint: 'Aviso legal',
      settingsTitle: 'Configuración de cookies',
      settingsText: 'Elija qué contenidos podemos cargar. Las cookies necesarias están siempre activas.',
      always: 'Siempre activas',
      services: 'Proveedores',
      includes: 'Incluye',
      phText: 'Aquí se muestra un contenido de {service}. Al cargarlo, datos como su dirección IP se transmiten a {provider}.',
      phRemember: 'Permitir siempre los medios externos',
      loadMap: 'Cargar el mapa',
      loadVideo: 'Cargar el vídeo',
      loadForm: 'Activar el formulario',
      loadOther: 'Cargar el contenido',
      and: 'y',
      cat: {
        necessary: ['Necesarias', 'Imprescindibles para el funcionamiento del sitio web, p. ej., para guardar esta elección, para los formularios, el carrito o el inicio de sesión.'],
        media: ['Medios externos', 'Contenidos de otras plataformas como mapas, vídeos o publicaciones de redes sociales.'],
        analytics: ['Estadísticas', 'Nos ayudan a entender cómo utilizan los visitantes el sitio web, para poder mejorarlo.'],
        marketing: ['Marketing', 'Sirven para medir la eficacia de nuestra publicidad (p. ej., si un pedido llegó a través de Google), sin publicidad personalizada.']
      },
      listCat: { media: 'medios externos', analytics: 'servicios de estadísticas', marketing: 'servicios de marketing' }
    },
    // Polnisch (Druckshop /print/pl, 17.12.2026)
    pl: {
      title: 'Pliki cookies i treści zewnętrzne',
      text: 'Do działania tej strony używamy technicznie niezbędnych plików cookies. Za Państwa zgodą ładujemy również {list}. W takim przypadku dane, takie jak Państwa adres IP, mogą być przekazywane do odpowiednich dostawców. Swój wybór mogą Państwo w każdej chwili zmienić w „Ustawieniach cookies”.',
      infoTitle: 'Pliki cookies',
      infoText: 'Ta strona korzysta wyłącznie z technicznie niezbędnych plików cookies lub z pamięci lokalnej przeglądarki. Nie są zapisywane reklamowe ani analityczne pliki cookies.',
      acceptAll: 'Akceptuj wszystkie',
      necessaryOnly: 'Tylko niezbędne',
      settings: 'Ustawienia',
      save: 'Zapisz wybór',
      ok: 'Rozumiem',
      back: 'Wstecz',
      privacy: 'Polityka prywatności',
      imprint: 'Nota prawna',
      settingsTitle: 'Ustawienia cookies',
      settingsText: 'Proszę wybrać, jakie treści możemy ładować. Niezbędne pliki cookies są zawsze aktywne.',
      always: 'Zawsze aktywne',
      services: 'Dostawcy',
      includes: 'Obejmuje',
      phText: 'W tym miejscu wyświetlana jest treść z {service}. Po jej załadowaniu dane, takie jak Państwa adres IP, są przekazywane do {provider}.',
      phRemember: 'Zawsze zezwalaj na media zewnętrzne',
      loadMap: 'Załaduj mapę',
      loadVideo: 'Załaduj film',
      loadForm: 'Włącz formularz',
      loadOther: 'Załaduj treść',
      and: 'i',
      cat: {
        necessary: ['Niezbędne', 'Konieczne do działania strony, np. do zapisania tego wyboru, dla formularzy, koszyka lub logowania.'],
        media: ['Media zewnętrzne', 'Treści z innych platform, takie jak mapy, filmy lub posty z mediów społecznościowych.'],
        analytics: ['Statystyki', 'Pomagają nam zrozumieć, jak odwiedzający korzystają ze strony, abyśmy mogli ją ulepszać.'],
        marketing: ['Marketing', 'Służą do mierzenia skuteczności naszych reklam (np. czy zamówienie przyszło przez Google) – bez reklam spersonalizowanych.']
      },
      listCat: { media: 'media zewnętrzne', analytics: 'usługi statystyczne', marketing: 'usługi marketingowe' }
    },
    // Portugiesisch (pt-PT, Druckshop /print/pt, 17.12.2026)
    pt: {
      title: 'Cookies e conteúdos externos',
      text: 'Utilizamos cookies tecnicamente necessários para o funcionamento deste sítio web. Com o seu consentimento, carregamos também {list}. Nesse caso, dados como o seu endereço IP podem ser transmitidos aos respetivos fornecedores. Pode alterar a sua escolha a qualquer momento através de «Definições de cookies».',
      infoTitle: 'Cookies',
      infoText: 'Este sítio web utiliza exclusivamente cookies tecnicamente necessários ou o armazenamento local do navegador. Não são instalados cookies publicitários nem de análise.',
      acceptAll: 'Aceitar tudo',
      necessaryOnly: 'Apenas necessários',
      settings: 'Definições',
      save: 'Guardar seleção',
      ok: 'Compreendi',
      back: 'Voltar',
      privacy: 'Privacidade',
      imprint: 'Informação legal',
      settingsTitle: 'Definições de cookies',
      settingsText: 'Escolha que conteúdos podemos carregar. Os cookies necessários estão sempre ativos.',
      always: 'Sempre ativos',
      services: 'Fornecedores',
      includes: 'Inclui',
      phText: 'Aqui é apresentado um conteúdo de {service}. Ao carregá-lo, dados como o seu endereço IP são transmitidos a {provider}.',
      phRemember: 'Permitir sempre conteúdos multimédia externos',
      loadMap: 'Carregar o mapa',
      loadVideo: 'Carregar o vídeo',
      loadForm: 'Ativar o formulário',
      loadOther: 'Carregar o conteúdo',
      and: 'e',
      cat: {
        necessary: ['Necessários', 'Indispensáveis para o funcionamento do sítio web, p. ex., para guardar esta escolha, para os formulários, o carrinho ou o início de sessão.'],
        media: ['Conteúdos multimédia externos', 'Conteúdos de outras plataformas, como mapas, vídeos ou publicações de redes sociais.'],
        analytics: ['Estatísticas', 'Ajudam-nos a perceber como os visitantes utilizam o sítio web, para o podermos melhorar.'],
        marketing: ['Marketing', 'Servem para medir a eficácia da nossa publicidade (p. ex., se uma encomenda chegou através do Google) – sem publicidade personalizada.']
      },
      listCat: { media: 'conteúdos multimédia externos', analytics: 'serviços de estatística', marketing: 'serviços de marketing' }
    },
    // Schwedisch (Druckshop /print/se, 17.12.2026)
    sv: {
      title: 'Cookies och externt innehåll',
      text: 'Vi använder tekniskt nödvändiga cookies för att webbplatsen ska fungera. Med ditt samtycke laddar vi även {list}. Då kan uppgifter som din IP-adress överföras till respektive leverantör. Du kan när som helst ändra ditt val via ”Cookie-inställningar”.',
      infoTitle: 'Cookies',
      infoText: 'Den här webbplatsen använder endast tekniskt nödvändiga cookies eller webbläsarens lokala lagring. Inga reklam- eller analyscookies används.',
      acceptAll: 'Godkänn alla',
      necessaryOnly: 'Endast nödvändiga',
      settings: 'Inställningar',
      save: 'Spara val',
      ok: 'Jag förstår',
      back: 'Tillbaka',
      privacy: 'Integritetspolicy',
      imprint: 'Företagsinformation',
      settingsTitle: 'Cookie-inställningar',
      settingsText: 'Välj vilket innehåll vi får ladda. Nödvändiga cookies är alltid aktiva.',
      always: 'Alltid aktiva',
      services: 'Leverantörer',
      includes: 'Omfattar',
      phText: 'Här visas innehåll från {service}. När det laddas överförs uppgifter som din IP-adress till {provider}.',
      phRemember: 'Tillåt alltid externa medier',
      loadMap: 'Ladda kartan',
      loadVideo: 'Ladda videon',
      loadForm: 'Aktivera formuläret',
      loadOther: 'Ladda innehållet',
      and: 'och',
      cat: {
        necessary: ['Nödvändiga', 'Krävs för att webbplatsen ska fungera, t.ex. för att spara det här valet, för formulär, varukorgen eller inloggningen.'],
        media: ['Externa medier', 'Innehåll från andra plattformar som kartor, videor eller inlägg från sociala medier.'],
        analytics: ['Statistik', 'Hjälper oss att förstå hur besökare använder webbplatsen så att vi kan förbättra den.'],
        marketing: ['Marknadsföring', 'Används för att mäta effekten av vår annonsering (t.ex. om en beställning kom via Google) – ingen personanpassad reklam.']
      },
      listCat: { media: 'externa medier', analytics: 'statistiktjänster', marketing: 'marknadsföringstjänster' }
    },
    // Dänisch (Druckshop /print/dk, 17.12.2026)
    da: {
      title: 'Cookies og eksternt indhold',
      text: 'Vi bruger teknisk nødvendige cookies, for at denne hjemmeside kan fungere. Med dit samtykke indlæser vi også {list}. I så fald kan data som din IP-adresse blive overført til de pågældende udbydere. Du kan til enhver tid ændre dit valg via «Cookieindstillinger».',
      infoTitle: 'Cookies',
      infoText: 'Denne hjemmeside bruger udelukkende teknisk nødvendige cookies eller browserens lokale lager. Der sættes ingen reklame- eller analysecookies.',
      acceptAll: 'Accepter alle',
      necessaryOnly: 'Kun nødvendige',
      settings: 'Indstillinger',
      save: 'Gem valg',
      ok: 'Forstået',
      back: 'Tilbage',
      privacy: 'Privatlivspolitik',
      imprint: 'Virksomhedsoplysninger',
      settingsTitle: 'Cookieindstillinger',
      settingsText: 'Vælg, hvilket indhold vi må indlæse. Nødvendige cookies er altid aktive.',
      always: 'Altid aktive',
      services: 'Udbydere',
      includes: 'Omfatter',
      phText: 'Her vises indhold fra {service}. Når det indlæses, overføres data som din IP-adresse til {provider}.',
      phRemember: 'Tillad altid eksterne medier',
      loadMap: 'Indlæs kort',
      loadVideo: 'Indlæs video',
      loadForm: 'Aktivér formular',
      loadOther: 'Indlæs indhold',
      and: 'og',
      cat: {
        necessary: ['Nødvendige', 'Uundværlige for, at hjemmesiden fungerer, f.eks. til at gemme dette valg, til formularer, indkøbskurven eller login.'],
        media: ['Eksterne medier', 'Indhold fra andre platforme som kort, videoer eller opslag fra sociale netværk.'],
        analytics: ['Statistik', 'Hjælper os med at forstå, hvordan besøgende bruger hjemmesiden, så vi kan forbedre den.'],
        marketing: ['Marketing', 'Bruges til at måle effekten af vores annoncering (f.eks. om en bestilling kom via Google) – ingen personaliseret reklame.']
      },
      listCat: { media: 'eksterne medier', analytics: 'statistiktjenester', marketing: 'marketingtjenester' }
    },
    // Finnisch (Druckshop /print/fi, 17.12.2026)
    fi: {
      title: 'Evästeet ja ulkoinen sisältö',
      text: 'Käytämme teknisesti välttämättömiä evästeitä, jotta verkkosivusto toimii. Suostumuksellasi lataamme myös {list}. Tällöin tietoja, kuten IP-osoitteesi, voidaan välittää kyseisille palveluntarjoajille. Voit muuttaa valintaasi milloin tahansa kohdasta ”Evästeasetukset”.',
      infoTitle: 'Evästeet',
      infoText: 'Tämä verkkosivusto käyttää vain teknisesti välttämättömiä evästeitä tai selaimen paikallista tallennustilaa. Mainos- tai analytiikkaevästeitä ei käytetä.',
      acceptAll: 'Hyväksy kaikki',
      necessaryOnly: 'Vain välttämättömät',
      settings: 'Asetukset',
      save: 'Tallenna valinta',
      ok: 'Selvä',
      back: 'Takaisin',
      privacy: 'Tietosuojaseloste',
      imprint: 'Yritystiedot',
      settingsTitle: 'Evästeasetukset',
      settingsText: 'Valitse, mitä sisältöä saamme ladata. Välttämättömät evästeet ovat aina käytössä.',
      always: 'Aina käytössä',
      services: 'Palveluntarjoajat',
      includes: 'Sisältää',
      phText: 'Tässä näytetään sisältöä palvelusta {service}. Latauksen yhteydessä tietoja, kuten IP-osoitteesi, välitetään palveluntarjoajalle {provider}.',
      phRemember: 'Salli ulkoinen media aina',
      loadMap: 'Lataa kartta',
      loadVideo: 'Lataa video',
      loadForm: 'Ota lomake käyttöön',
      loadOther: 'Lataa sisältö',
      and: 'ja',
      cat: {
        necessary: ['Välttämättömät', 'Tarvitaan verkkosivuston toimintaan, esim. tämän valinnan tallentamiseen, lomakkeisiin, ostoskoriin tai kirjautumiseen.'],
        media: ['Ulkoinen media', 'Sisältöä muilta alustoilta, kuten karttoja, videoita tai sosiaalisen median julkaisuja.'],
        analytics: ['Tilastot', 'Auttaa meitä ymmärtämään, miten kävijät käyttävät verkkosivustoa, jotta voimme parantaa sitä.'],
        marketing: ['Markkinointi', 'Käytetään mainontamme tehon mittaamiseen (esim. tuliko tilaus Googlen kautta) – ei kohdennettua mainontaa.']
      },
      listCat: { media: 'ulkoista mediaa', analytics: 'tilastopalveluita', marketing: 'markkinointipalveluita' }
    },
    // Slowakisch (Druckshop /print/sk, 17.12.2026)
    sk: {
      title: 'Cookies a externý obsah',
      text: 'Na fungovanie tejto webovej stránky používame technicky nevyhnutné cookies. S Vaším súhlasom načítame aj {list}. Pritom sa môžu údaje, ako napríklad Vaša IP adresa, prenášať príslušným poskytovateľom. Svoju voľbu môžete kedykoľvek zmeniť v „Nastavenia cookies“.',
      infoTitle: 'Cookies',
      infoText: 'Táto webová stránka používa len technicky nevyhnutné cookies alebo lokálne úložisko prehliadača. Nepoužívajú sa žiadne reklamné ani analytické cookies.',
      acceptAll: 'Prijať všetko',
      necessaryOnly: 'Len nevyhnutné',
      settings: 'Nastavenia',
      save: 'Uložiť výber',
      ok: 'Rozumiem',
      back: 'Späť',
      privacy: 'Ochrana osobných údajov',
      imprint: 'Prevádzkovateľ',
      settingsTitle: 'Nastavenia cookies',
      settingsText: 'Vyberte, aký obsah môžeme načítať. Nevyhnutné cookies sú vždy aktívne.',
      always: 'Vždy aktívne',
      services: 'Poskytovatelia',
      includes: 'Zahŕňa',
      phText: 'Tu sa zobrazuje obsah zo služby {service}. Pri načítaní sa údaje, ako napríklad Vaša IP adresa, prenášajú poskytovateľovi {provider}.',
      phRemember: 'Vždy povoliť externé médiá',
      loadMap: 'Načítať mapu',
      loadVideo: 'Načítať video',
      loadForm: 'Aktivovať formulár',
      loadOther: 'Načítať obsah',
      and: 'a',
      cat: {
        necessary: ['Nevyhnutné', 'Potrebné na fungovanie webovej stránky, napr. na uloženie tejto voľby, pre formuláre, nákupný košík alebo prihlásenie.'],
        media: ['Externé médiá', 'Obsah z iných platforiem, napríklad mapy, videá alebo príspevky zo sociálnych sietí.'],
        analytics: ['Štatistika', 'Pomáha nám pochopiť, ako návštevníci používajú webovú stránku, aby sme ju mohli zlepšovať.'],
        marketing: ['Marketing', 'Používa sa na meranie úspešnosti našej reklamy (napr. či objednávka prišla cez Google) – žiadna personalizovaná reklama.']
      },
      listCat: { media: 'externé médiá', analytics: 'štatistické služby', marketing: 'marketingové služby' }
    },
    // Ungarisch (Druckshop /print/hu, 17.12.2026)
    hu: {
      title: 'Sütik és külső tartalmak',
      text: 'A weboldal működéséhez technikailag szükséges sütiket használunk. Az Ön hozzájárulásával betöltünk {list} is. Ilyenkor bizonyos adatok, például az Ön IP-címe, továbbításra kerülhetnek az érintett szolgáltatókhoz. Választását bármikor módosíthatja a „Cookie-beállítások” menüpontban.',
      infoTitle: 'Sütik',
      infoText: 'Ez a weboldal csak technikailag szükséges sütiket vagy a böngésző helyi tárolóját használja. Reklám- vagy elemző sütiket nem alkalmazunk.',
      acceptAll: 'Összes elfogadása',
      necessaryOnly: 'Csak a szükségesek',
      settings: 'Beállítások',
      save: 'Választás mentése',
      ok: 'Rendben',
      back: 'Vissza',
      privacy: 'Adatvédelem',
      imprint: 'Impresszum',
      settingsTitle: 'Cookie-beállítások',
      settingsText: 'Válassza ki, milyen tartalmakat tölthetünk be. A szükséges sütik mindig aktívak.',
      always: 'Mindig aktív',
      services: 'Szolgáltatók',
      includes: 'Tartalmazza',
      phText: 'Itt a(z) {service} tartalma jelenik meg. Betöltéskor bizonyos adatok, például az Ön IP-címe, a(z) {provider} részére továbbításra kerülnek.',
      phRemember: 'Külső médiatartalmak mindig engedélyezése',
      loadMap: 'Térkép betöltése',
      loadVideo: 'Videó betöltése',
      loadForm: 'Űrlap aktiválása',
      loadOther: 'Tartalom betöltése',
      and: 'és',
      cat: {
        necessary: ['Szükséges', 'A weboldal működéséhez szükséges, pl. ennek a választásnak a mentéséhez, űrlapokhoz, a kosárhoz vagy a bejelentkezéshez.'],
        media: ['Külső médiatartalmak', 'Más platformokról származó tartalmak, például térképek, videók vagy közösségimédia-bejegyzések.'],
        analytics: ['Statisztika', 'Segít megérteni, hogyan használják a látogatók a weboldalt, hogy fejleszthessük.'],
        marketing: ['Marketing', 'Hirdetéseink eredményességének mérésére szolgál (pl. hogy egy rendelés a Google-on keresztül érkezett-e) – személyre szabott hirdetések nélkül.']
      },
      listCat: { media: 'külső médiatartalmakat', analytics: 'statisztikai szolgáltatásokat', marketing: 'marketingszolgáltatásokat' }
    },
    // Slowenisch (Druckshop /print/si, 17.12.2026)
    sl: {
      title: 'Piškotki in zunanje vsebine',
      text: 'Za delovanje te strani uporabljamo tehnično nujne piškotke. Z vašo privolitvijo naložimo tudi {list}. Pri tem se lahko podatki, kot je vaš IP-naslov, posredujejo zadevnim ponudnikom. Svojo izbiro lahko kadar koli spremenite v »Nastavitvah piškotkov«.',
      infoTitle: 'Piškotki',
      infoText: 'Ta stran uporablja le tehnično nujne piškotke ali lokalni pomnilnik brskalnika. Oglaševalski ali analitični piškotki se ne shranjujejo.',
      acceptAll: 'Sprejmi vse',
      necessaryOnly: 'Samo nujni',
      settings: 'Nastavitve',
      save: 'Shrani izbiro',
      ok: 'Razumem',
      back: 'Nazaj',
      privacy: 'Varstvo osebnih podatkov',
      imprint: 'Pravno obvestilo',
      settingsTitle: 'Nastavitve piškotkov',
      settingsText: 'Izberite, katere vsebine lahko naložimo. Nujni piškotki so vedno aktivni.',
      always: 'Vedno aktivni',
      services: 'Ponudniki',
      includes: 'Vključuje',
      phText: 'Na tem mestu se prikaže vsebina storitve {service}. Ko jo naložite, se podatki, kot je vaš IP-naslov, posredujejo ponudniku {provider}.',
      phRemember: 'Vedno dovoli zunanje medije',
      loadMap: 'Naloži zemljevid',
      loadVideo: 'Naloži videoposnetek',
      loadForm: 'Omogoči obrazec',
      loadOther: 'Naloži vsebino',
      and: 'in',
      cat: {
        necessary: ['Nujni', 'Potrebni za delovanje strani, npr. za shranjevanje te izbire, za obrazce, košarico ali prijavo.'],
        media: ['Zunanji mediji', 'Vsebine z drugih platform, kot so zemljevidi, videoposnetki ali objave na družbenih omrežjih.'],
        analytics: ['Statistika', 'Pomaga nam razumeti, kako obiskovalci uporabljajo stran, da jo lahko izboljšamo.'],
        marketing: ['Trženje', 'Za merjenje uspešnosti našega oglaševanja (npr. ali je naročilo prišlo prek Googla) – brez prilagojenega oglaševanja.']
      },
      listCat: { media: 'zunanje medije', analytics: 'statistične storitve', marketing: 'storitve trženja' }
    },
    // Kroatisch (Druckshop /print/hr, 17.12.2026)
    hr: {
      title: 'Kolačići i vanjski sadržaji',
      text: 'Za rad ove stranice koristimo tehnički nužne kolačiće. Uz Vašu privolu učitavamo i {list}. Pritom se podaci poput Vaše IP adrese mogu prenijeti odgovarajućim pružateljima. Svoj odabir možete u bilo kojem trenutku promijeniti u »Postavkama kolačića«.',
      infoTitle: 'Kolačići',
      infoText: 'Ova stranica koristi samo tehnički nužne kolačiće ili lokalnu memoriju preglednika. Ne spremaju se reklamni ni analitički kolačići.',
      acceptAll: 'Prihvati sve',
      necessaryOnly: 'Samo nužni',
      settings: 'Postavke',
      save: 'Spremi odabir',
      ok: 'Razumijem',
      back: 'Natrag',
      privacy: 'Politika privatnosti',
      imprint: 'Impresum',
      settingsTitle: 'Postavke kolačića',
      settingsText: 'Odaberite koje sadržaje smijemo učitati. Nužni kolačići uvijek su aktivni.',
      always: 'Uvijek aktivni',
      services: 'Pružatelji',
      includes: 'Uključuje',
      phText: 'Na ovom mjestu prikazuje se sadržaj usluge {service}. Kada ga učitate, podaci poput Vaše IP adrese prenose se pružatelju {provider}.',
      phRemember: 'Uvijek dopusti vanjske medije',
      loadMap: 'Učitaj kartu',
      loadVideo: 'Učitaj videozapis',
      loadForm: 'Omogući obrazac',
      loadOther: 'Učitaj sadržaj',
      and: 'i',
      cat: {
        necessary: ['Nužni', 'Potrebni za rad stranice, npr. za spremanje ovog odabira, za obrasce, košaricu ili prijavu.'],
        media: ['Vanjski mediji', 'Sadržaji s drugih platformi, poput karata, videozapisa ili objava s društvenih mreža.'],
        analytics: ['Statistika', 'Pomaže nam razumjeti kako posjetitelji koriste stranicu kako bismo je mogli poboljšati.'],
        marketing: ['Marketing', 'Služi za mjerenje uspješnosti našeg oglašavanja (npr. je li narudžba stigla putem Googlea) – bez personaliziranih oglasa.']
      },
      listCat: { media: 'vanjske medije', analytics: 'usluge statistike', marketing: 'marketinške usluge' }
    },
    // Rumänisch (Druckshop /print/ro, 17.12.2026)
    ro: {
      title: 'Cookie-uri și conținut extern',
      text: 'Pentru funcționarea acestui site folosim cookie-uri strict necesare din punct de vedere tehnic. Cu consimțământul dumneavoastră încărcăm și {list}. În acest caz, date precum adresa dumneavoastră IP pot fi transmise furnizorilor respectivi. Vă puteți modifica oricând opțiunea în „Setări cookie”.',
      infoTitle: 'Cookie-uri',
      infoText: 'Acest site folosește doar cookie-uri strict necesare din punct de vedere tehnic sau memoria locală a browserului. Nu se salvează cookie-uri publicitare sau de analiză.',
      acceptAll: 'Accept toate',
      necessaryOnly: 'Doar cele necesare',
      settings: 'Setări',
      save: 'Salvează opțiunea',
      ok: 'Am înțeles',
      back: 'Înapoi',
      privacy: 'Politica de confidențialitate',
      imprint: 'Informații legale',
      settingsTitle: 'Setări cookie',
      settingsText: 'Alegeți ce conținut putem încărca. Cookie-urile necesare sunt întotdeauna active.',
      always: 'Întotdeauna active',
      services: 'Furnizori',
      includes: 'Include',
      phText: 'În acest loc este afișat conținut de la {service}. După încărcare, date precum adresa dumneavoastră IP sunt transmise către {provider}.',
      phRemember: 'Permite întotdeauna media externă',
      loadMap: 'Încarcă harta',
      loadVideo: 'Încarcă videoclipul',
      loadForm: 'Activează formularul',
      loadOther: 'Încarcă conținutul',
      and: 'și',
      cat: {
        necessary: ['Necesare', 'Indispensabile pentru funcționarea site-ului, de ex. pentru salvarea acestei opțiuni, pentru formulare, coșul de cumpărături sau autentificare.'],
        media: ['Media externă', 'Conținut de pe alte platforme, precum hărți, videoclipuri sau postări de pe rețelele sociale.'],
        analytics: ['Statistici', 'Ne ajută să înțelegem cum folosesc vizitatorii site-ul, pentru a-l putea îmbunătăți.'],
        marketing: ['Marketing', 'Folosite pentru măsurarea eficienței publicității noastre (de ex. dacă o comandă a venit prin Google) – fără publicitate personalizată.']
      },
      listCat: { media: 'media externă', analytics: 'servicii de statistică', marketing: 'servicii de marketing' }
    },
    // Bulgarisch (Druckshop /print/bg, 17.12.2026)
    bg: {
      title: 'Бисквитки и външно съдържание',
      text: 'За работата на този сайт използваме технически необходими бисквитки. С Вашето съгласие зареждаме и {list}. При това данни като Вашия IP адрес могат да бъдат предадени на съответните доставчици. Можете по всяко време да промените избора си в „Настройки за бисквитки“.',
      infoTitle: 'Бисквитки',
      infoText: 'Този сайт използва само технически необходими бисквитки или локалната памет на браузъра. Не се запазват рекламни или аналитични бисквитки.',
      acceptAll: 'Приемам всички',
      necessaryOnly: 'Само необходимите',
      settings: 'Настройки',
      save: 'Запази избора',
      ok: 'Разбрах',
      back: 'Назад',
      privacy: 'Поверителност',
      imprint: 'Правна информация',
      settingsTitle: 'Настройки за бисквитки',
      settingsText: 'Изберете какво съдържание можем да зареждаме. Необходимите бисквитки са винаги активни.',
      always: 'Винаги активни',
      services: 'Доставчици',
      includes: 'Включва',
      phText: 'На това място се показва съдържание от {service}. При зареждането му данни като Вашия IP адрес се предават на {provider}.',
      phRemember: 'Винаги разрешавай външни медии',
      loadMap: 'Зареди картата',
      loadVideo: 'Зареди видеото',
      loadForm: 'Активирай формуляра',
      loadOther: 'Зареди съдържанието',
      and: 'и',
      cat: {
        necessary: ['Необходими', 'Нужни за работата на сайта, напр. за запазване на този избор, за формуляри, количка или вход.'],
        media: ['Външни медии', 'Съдържание от други платформи, като карти, видеоклипове или публикации в социални мрежи.'],
        analytics: ['Статистика', 'Помага ни да разберем как посетителите използват сайта, за да можем да го подобрим.'],
        marketing: ['Маркетинг', 'Служи за измерване на ефективността на нашата реклама (напр. дали поръчката е дошла чрез Google) – без персонализирана реклама.']
      },
      listCat: { media: 'външни медии', analytics: 'услуги за статистика', marketing: 'маркетингови услуги' }
    },
    // Griechisch (Druckshop /print/gr, 17.12.2026)
    el: {
      title: 'Cookies και εξωτερικό περιεχόμενο',
      text: 'Χρησιμοποιούμε τεχνικά απαραίτητα cookies για τη λειτουργία του παρόντος ιστότοπου. Με τη συγκατάθεσή σας φορτώνουμε επιπλέον {list}. Στην περίπτωση αυτή, δεδομένα όπως η διεύθυνση IP σας μπορεί να διαβιβαστούν στους αντίστοιχους παρόχους. Μπορείτε να αλλάξετε την επιλογή σας ανά πάσα στιγμή μέσω των «Ρυθμίσεων cookies».',
      infoTitle: 'Cookies',
      infoText: 'Ο παρών ιστότοπος χρησιμοποιεί αποκλειστικά τεχνικά απαραίτητα cookies ή την τοπική αποθήκευση του προγράμματος περιήγησης. Δεν τοποθετούνται cookies για διαφημιστικούς σκοπούς ή για σκοπούς ανάλυσης.',
      acceptAll: 'Αποδοχή όλων',
      necessaryOnly: 'Μόνο τα απαραίτητα',
      settings: 'Ρυθμίσεις',
      save: 'Αποθήκευση επιλογής',
      ok: 'Εντάξει',
      back: 'Πίσω',
      privacy: 'Απόρρητο',
      imprint: 'Νομική σημείωση',
      settingsTitle: 'Ρυθμίσεις cookies',
      settingsText: 'Επιλέξτε ποιο περιεχόμενο επιτρέπεται να φορτώνουμε. Τα απαραίτητα cookies είναι πάντα ενεργά.',
      always: 'Πάντα ενεργά',
      services: 'Πάροχοι',
      includes: 'Περιλαμβάνει',
      phText: 'Εδώ εμφανίζεται περιεχόμενο από {service}. Κατά τη φόρτωση, δεδομένα όπως η διεύθυνση IP σας διαβιβάζονται στην {provider}.',
      phRemember: 'Να επιτρέπονται πάντα τα εξωτερικά μέσα',
      loadMap: 'Φόρτωση χάρτη',
      loadVideo: 'Φόρτωση βίντεο',
      loadForm: 'Ενεργοποίηση φόρμας',
      loadOther: 'Φόρτωση περιεχομένου',
      and: 'και',
      cat: {
        necessary: ['Απαραίτητα', 'Απαραίτητα για τη λειτουργία του ιστότοπου, π.χ. για την αποθήκευση αυτής της επιλογής, για τις φόρμες, το καλάθι ή τη σύνδεση.'],
        media: ['Εξωτερικά μέσα', 'Περιεχόμενο από άλλες πλατφόρμες, όπως χάρτες, βίντεο ή αναρτήσεις μέσων κοινωνικής δικτύωσης.'],
        analytics: ['Στατιστικά', 'Μας βοηθούν να κατανοήσουμε πώς χρησιμοποιούν οι επισκέπτες τον ιστότοπο, ώστε να μπορούμε να τον βελτιώσουμε.'],
        marketing: ['Μάρκετινγκ', 'Χρησιμεύουν για τη μέτρηση της αποτελεσματικότητας της διαφήμισής μας (π.χ. αν μια παραγγελία ήρθε μέσω Google) – χωρίς εξατομικευμένη διαφήμιση.']
      },
      listCat: { media: 'εξωτερικά μέσα', analytics: 'υπηρεσίες στατιστικών', marketing: 'υπηρεσίες μάρκετινγκ' }
    },
    // Lettisch (Druckshop /print/lv, 17.12.2026)
    lv: {
      title: 'Sīkdatnes un ārējais saturs',
      text: 'Mēs izmantojam tehniski nepieciešamas sīkdatnes, lai šī tīmekļa vietne darbotos. Ar Jūsu piekrišanu mēs papildus ielādējam {list}. Šādā gadījumā tādi dati kā Jūsu IP adrese var tikt nosūtīti attiecīgajiem pakalpojumu sniedzējiem. Savu izvēli Jūs jebkurā laikā varat mainīt sadaļā „Sīkdatņu iestatījumi“.',
      infoTitle: 'Sīkdatnes',
      infoText: 'Šī tīmekļa vietne izmanto tikai tehniski nepieciešamas sīkdatnes vai pārlūkprogrammas lokālo krātuvi. Reklāmas vai analītikas sīkdatnes netiek iestatītas.',
      acceptAll: 'Pieņemt visas',
      necessaryOnly: 'Tikai nepieciešamās',
      settings: 'Iestatījumi',
      save: 'Saglabāt izvēli',
      ok: 'Sapratu',
      back: 'Atpakaļ',
      privacy: 'Privātums',
      imprint: 'Juridiskā informācija',
      settingsTitle: 'Sīkdatņu iestatījumi',
      settingsText: 'Izvēlieties, kādu saturu mēs drīkstam ielādēt. Nepieciešamās sīkdatnes vienmēr ir aktīvas.',
      always: 'Vienmēr aktīvas',
      services: 'Pakalpojumu sniedzēji',
      includes: 'Ietver',
      phText: 'Šeit tiek rādīts {service} saturs. Ielādējot to, tādi dati kā Jūsu IP adrese tiek nosūtīti {provider}.',
      phRemember: 'Vienmēr atļaut ārējos medijus',
      loadMap: 'Ielādēt karti',
      loadVideo: 'Ielādēt video',
      loadForm: 'Aktivizēt veidlapu',
      loadOther: 'Ielādēt saturu',
      and: 'un',
      cat: {
        necessary: ['Nepieciešamās', 'Nepieciešamas tīmekļa vietnes darbībai, piem., lai saglabātu šo izvēli, veidlapām, iepirkumu grozam vai pieteikšanās vajadzībām.'],
        media: ['Ārējie mediji', 'Saturs no citām platformām, piemēram, kartes, video vai sociālo tīklu ieraksti.'],
        analytics: ['Statistika', 'Palīdz mums saprast, kā apmeklētāji izmanto tīmekļa vietni, lai mēs to varētu uzlabot.'],
        marketing: ['Mārketings', 'Tiek izmantotas, lai mērītu mūsu reklāmas efektivitāti (piem., vai pasūtījums ienācis caur Google) – bez personalizētas reklāmas.']
      },
      listCat: { media: 'ārējos medijus', analytics: 'statistikas pakalpojumus', marketing: 'mārketinga pakalpojumus' }
    },
    // Litauisch (Druckshop /print/lt, 17.12.2026)
    lt: {
      title: 'Slapukai ir išorinis turinys',
      text: 'Naudojame techniškai būtinus slapukus, kad ši svetainė veiktų. Gavę Jūsų sutikimą papildomai įkeliame {list}. Tokiu atveju tokie duomenys kaip Jūsų IP adresas gali būti perduoti atitinkamiems paslaugų teikėjams. Savo pasirinkimą bet kada galite pakeisti skiltyje „Slapukų nustatymai“.',
      infoTitle: 'Slapukai',
      infoText: 'Ši svetainė naudoja tik techniškai būtinus slapukus arba vietinę naršyklės saugyklą. Reklamos ar analizės tikslais slapukai nenaudojami.',
      acceptAll: 'Priimti visus',
      necessaryOnly: 'Tik būtinieji',
      settings: 'Nustatymai',
      save: 'Išsaugoti pasirinkimą',
      ok: 'Supratau',
      back: 'Atgal',
      privacy: 'Privatumas',
      imprint: 'Teisinė informacija',
      settingsTitle: 'Slapukų nustatymai',
      settingsText: 'Pasirinkite, kokį turinį galime įkelti. Būtinieji slapukai visada aktyvūs.',
      always: 'Visada aktyvūs',
      services: 'Paslaugų teikėjai',
      includes: 'Apima',
      phText: 'Čia rodomas {service} turinys. Jį įkeliant tokie duomenys kaip Jūsų IP adresas perduodami {provider}.',
      phRemember: 'Visada leisti išorinę mediją',
      loadMap: 'Įkelti žemėlapį',
      loadVideo: 'Įkelti vaizdo įrašą',
      loadForm: 'Įjungti formą',
      loadOther: 'Įkelti turinį',
      and: 'ir',
      cat: {
        necessary: ['Būtinieji', 'Būtini svetainei veikti, pvz., šiam pasirinkimui išsaugoti, formoms, krepšeliui ar prisijungimui.'],
        media: ['Išorinė medija', 'Kitų platformų turinys, pavyzdžiui, žemėlapiai, vaizdo įrašai ar socialinių tinklų įrašai.'],
        analytics: ['Statistika', 'Padeda mums suprasti, kaip lankytojai naudojasi svetaine, kad galėtume ją tobulinti.'],
        marketing: ['Rinkodara', 'Naudojami mūsų reklamos veiksmingumui matuoti (pvz., ar užsakymas gautas per Google) – be suasmenintos reklamos.']
      },
      listCat: { media: 'išorinę mediją', analytics: 'statistikos paslaugas', marketing: 'rinkodaros paslaugas' }
    }
  };

  var PROVIDERS = {
    'google maps': 'Google', 'google ads': 'Google', 'google analytics': 'Google', 'youtube': 'Google (YouTube)', 'google recaptcha': 'Google', 'recaptcha': 'Google',
    'vimeo': 'Vimeo', 'instagram': 'Meta', 'facebook': 'Meta', 'openstreetmap': 'die OpenStreetMap Foundation',
    'spotify': 'Spotify', 'komoot': 'komoot', 'outdooractive': 'Outdooractive', 'calendly': 'Calendly'
  };

  // ---------------------------------------------------------------- Konfiguration
  function readConfig() {
    var cfg = {};
    var el = document.getElementById('fs-consent-config');
    if (el) { try { cfg = JSON.parse(el.textContent || '{}'); } catch (e) { console.warn('[FSConsent] Konfiguration ungültig', e); } }
    var win = window.FS_CONSENT || {};
    for (var k in win) if (Object.prototype.hasOwnProperty.call(win, k)) cfg[k] = win[k];
    return cfg;
  }

  var cfg = readConfig();
  var htmlLang = (document.documentElement.lang || 'de').slice(0, 2).toLowerCase();
  var lang = cfg.lang || (htmlLang !== 'de' && Object.prototype.hasOwnProperty.call(T, htmlLang) ? htmlLang : 'de');   // alle Sprachen mit eigenem Textblock in T (en, nl, fr, cs, et, it, es, pl, pt, sv, da)
  var txt = {};
  (function () {
    var k;
    for (k in T.sie) txt[k] = T.sie[k];               // Fallback für fehlende Schlüssel
    if (lang !== 'de' && T[lang]) for (k in T[lang]) txt[k] = T[lang][k];
    else if (cfg.tone === 'du') for (k in T.du) txt[k] = T.du[k];
    var over = cfg.texts || {};
    for (k in over) txt[k] = over[k];
  })();

  // categories: { media: ['Google Maps', 'YouTube'], analytics: ['Google Analytics'] }
  var cats = {};
  (function () {
    var c = cfg.categories || {};
    if (Array.isArray(c)) c.forEach(function (n) { cats[n] = []; });
    else for (var n in c) cats[n] = c[n] || [];
  })();
  var catNames = OPTIONAL.filter(function (n) { return n in cats; });
  var infoMode = catNames.length === 0;

  // ---------------------------------------------------------------- Speicher
  var memory = null; // Fallback, falls localStorage gesperrt ist
  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = memory; }
    if (!raw) return null;
    try {
      var s = JSON.parse(raw);
      if (!s || !s.ts || Date.now() - s.ts > MAX_AGE) return null;
      return s;
    } catch (e) { return null; }
  }
  function store(choices) {
    var s = JSON.stringify({ v: 1, ts: Date.now(), c: choices });
    memory = s;
    try { window.localStorage.setItem(KEY, s); } catch (e) { /* privater Modus */ }
  }

  var saved = load();
  var state = {};
  catNames.forEach(function (n) { state[n] = !!(saved && saved.c && saved.c[n]); });
  var decided = !!saved && catNames.every(function (n) { return saved.c && n in saved.c; });

  // ---------------------------------------------------------------- Helfer
  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) for (var a in attrs) {
      if (a === 'text') el.textContent = attrs[a];
      else if (a === 'html') el.innerHTML = attrs[a];
      else if (a.slice(0, 2) === 'on') el.addEventListener(a.slice(2), attrs[a]);
      else if (attrs[a] !== false && attrs[a] != null) el.setAttribute(a, attrs[a] === true ? '' : attrs[a]);
    }
    (children || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function joinList(items) {
    if (items.length <= 1) return items.join('');
    return items.slice(0, -1).join(', ') + ' ' + txt.and + ' ' + items[items.length - 1];
  }
  function emit(name, detail) {
    var ev;
    try { ev = new CustomEvent(name, { detail: detail }); } catch (e) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent(name, false, false, detail); }
    window.dispatchEvent(ev);
  }
  function snapshot() { var o = {}; for (var k in state) o[k] = state[k]; return o; }

  // ---------------------------------------------------------------- Theme
  var THEME_VARS = {
    bg: '--fsc-bg', fg: '--fsc-fg', muted: '--fsc-muted', accent: '--fsc-accent', accentFg: '--fsc-accent-fg',
    border: '--fsc-border', radius: '--fsc-radius', buttonRadius: '--fsc-btn-radius', font: '--fsc-font',
    headingFont: '--fsc-heading-font', headingWeight: '--fsc-heading-weight', headingTransform: '--fsc-heading-transform',
    headingSpacing: '--fsc-heading-spacing', buttonTransform: '--fsc-btn-transform', buttonWeight: '--fsc-btn-weight',
    buttonSpacing: '--fsc-btn-spacing', shadow: '--fsc-shadow', link: '--fsc-link', toggleOff: '--fsc-toggle-off',
    phBg: '--fsc-ph-bg', phFg: '--fsc-ph-fg', fontSize: '--fsc-font-size', zIndex: '--fsc-z'
  };
  function applyTheme(el) {
    var t = cfg.theme || {};
    for (var k in t) if (THEME_VARS[k]) el.style.setProperty(THEME_VARS[k], t[k]);
  }

  function ensureCss() {
    if (cfg.cssHref === false || cssReady) return;
    // CSS schon da (per <link> oder gebündelt, z. B. in Next.js)? Dann nichts nachladen.
    var probe = h('div', { 'class': 'fsc-root' });
    probe.style.display = 'none';
    document.body.appendChild(probe);
    var present = window.getComputedStyle(probe).position === 'fixed';
    document.body.removeChild(probe);
    cssReady = true;
    if (present) return;
    var src = cfg.cssHref;
    if (!src) {
      var me = ME || document.querySelector('script[src*="fs-consent"]');
      src = me && me.src ? me.src.replace(/\.js(\?.*)?$/, '.css$1') : '/fs-consent.css';
    }
    document.head.appendChild(h('link', { rel: 'stylesheet', href: src }));
  }

  // ---------------------------------------------------------------- Banner
  var root = null;
  var lastFocus = null;
  var cssReady = false;
  var hidden = false;
  var fab = null;

  // Optional: kleiner runder Button zum Wiederöffnen (für Seiten ohne passenden Footer-Link)
  function showFab() {
    if (!cfg.reopenButton || fab || hidden || !document.body) return;
    ensureCss();
    fab = h('button', { type: 'button', 'class': 'fsc-fab fsc-fab-' + (cfg.reopenButton === 'right' ? 'right' : 'left'), 'aria-label': txt.settingsTitle, title: txt.settingsTitle, onclick: function () { open(); },
      html: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5Zm-3.5 7a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm-7 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/></svg>' });
    applyTheme(fab);
    document.body.appendChild(fab);
  }

  function linksRow() {
    var row = h('p', { 'class': 'fsc-links' });
    if (cfg.privacyUrl !== false) row.appendChild(h('a', { href: cfg.privacyUrl || '/datenschutz', text: txt.privacy }));
    if (cfg.imprintUrl) row.appendChild(h('a', { href: cfg.imprintUrl, text: txt.imprint }));
    return row.childNodes.length ? row : null;
  }

  function btn(label, cls, onclick) {
    return h('button', { type: 'button', 'class': 'fsc-btn ' + (cls || ''), onclick: onclick, text: label });
  }

  function mainView() {
    if (infoMode) {
      return h('div', { 'class': 'fsc-view' }, [
        h('p', { 'class': 'fsc-title', id: 'fsc-title', text: cfg.title || txt.infoTitle }),
        h('p', { 'class': 'fsc-text', text: cfg.text || txt.infoText }),
        h('div', { 'class': 'fsc-actions' }, [btn(txt.ok, 'fsc-btn-primary', function () { decide({}); })]),
        linksRow()
      ]);
    }
    var listItems = catNames.map(function (n) {
      var svc = cats[n] || [];
      return txt.listCat[n] + (svc.length ? ' (' + svc.join(', ') + ')' : '');
    });
    var text = (cfg.text || txt.text).replace('{list}', joinList(listItems));
    return h('div', { 'class': 'fsc-view' }, [
      h('p', { 'class': 'fsc-title', id: 'fsc-title', text: cfg.title || txt.title }),
      h('p', { 'class': 'fsc-text', text: text }),
      h('div', { 'class': 'fsc-actions' }, [
        btn(txt.acceptAll, 'fsc-btn-primary', function () { decide(allChoices(true)); }),
        btn(txt.necessaryOnly, 'fsc-btn-primary', function () { decide(allChoices(false)); }),
        btn(txt.settings, 'fsc-btn-ghost', function () { render('settings'); })
      ]),
      linksRow()
    ]);
  }

  function settingsView() {
    var draft = snapshot();
    var list = h('div', { 'class': 'fsc-cats' });
    ['necessary'].concat(catNames).forEach(function (n) {
      var info = txt.cat[n] || [n, ''];
      var id = 'fsc-cat-' + n;
      var control;
      if (n === 'necessary') {
        control = h('span', { 'class': 'fsc-always', text: txt.always });
      } else {
        var input = h('input', { type: 'checkbox', id: id, role: 'switch', 'class': 'fsc-switch-input', onchange: function (e) { draft[n] = e.target.checked; } });
        input.checked = !!draft[n];
        control = h('span', { 'class': 'fsc-switch' }, [input, h('span', { 'class': 'fsc-switch-ui', 'aria-hidden': 'true' })]);
      }
      var svc = n === 'necessary' ? (cats.necessary || []) : (cats[n] || []);
      list.appendChild(h('div', { 'class': 'fsc-cat' }, [
        h('div', { 'class': 'fsc-cat-head' }, [
          h('label', { 'class': 'fsc-cat-name', 'for': n === 'necessary' ? false : id, text: info[0] }),
          control
        ]),
        h('p', { 'class': 'fsc-cat-desc', text: info[1] }),
        svc.length ? h('p', { 'class': 'fsc-cat-svc', text: (n === 'necessary' ? txt.includes : txt.services) + ': ' + svc.join(', ') }) : null
      ]));
    });
    return h('div', { 'class': 'fsc-view fsc-view-settings' }, [
      h('p', { 'class': 'fsc-title', id: 'fsc-title', text: txt.settingsTitle }),
      h('p', { 'class': 'fsc-text', text: txt.settingsText }),
      list,
      h('div', { 'class': 'fsc-actions' }, [
        btn(txt.save, 'fsc-btn-primary', function () { decide(draft); }),
        btn(txt.acceptAll, 'fsc-btn-primary', function () { decide(allChoices(true)); }),
        decided ? null : btn(txt.back, 'fsc-btn-ghost', function () { render('main'); })
      ]),
      linksRow()
    ]);
  }

  function allChoices(v) { var o = {}; catNames.forEach(function (n) { o[n] = v; }); return o; }

  function render(view) {
    if (!document.body || hidden) return;
    if (!root) {
      ensureCss();
      root = h('div', { 'class': 'fsc-root fsc-pos-' + (cfg.position || 'bottom-left'), role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'fsc-title' });
      applyTheme(root);
      root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && decided) close(); });
      document.body.appendChild(root);
    }
    root.innerHTML = '';
    var card = h('div', { 'class': 'fsc-card', tabindex: '-1' }, [view === 'settings' && !infoMode ? settingsView() : mainView()]);
    root.appendChild(card);
    // Reflow erzwingen, damit die Einblend-Animation läuft
    void card.offsetWidth;
    root.classList.add('fsc-open');
    return card;
  }

  function close() {
    if (!root) return;
    root.classList.remove('fsc-open');
    var r = root;
    root = null;
    setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 250);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* egal */ } }
    lastFocus = null;
  }

  function decide(choices) {
    var revoked = catNames.some(function (n) { return state[n] && !choices[n]; });
    catNames.forEach(function (n) { state[n] = !!choices[n]; });
    decided = true;
    store(snapshot());
    close();
    showFab();
    // Widerruf: bereits geladene Dienste lassen sich nur durch Neuladen stoppen
    if (revoked) { window.location.reload(); return; }
    apply();
    emit('fs-consent:change', snapshot());
  }

  function open(view) {
    lastFocus = document.activeElement;
    var card = render(view || (infoMode ? 'main' : 'settings'));
    if (card) setTimeout(function () { var f = card.querySelector('input, button'); (f || card).focus(); }, 30);
  }

  // ---------------------------------------------------------------- Inhalte freischalten
  var listeners = [];

  function kindOf(el, service) {
    var k = el.getAttribute('data-kind');
    if (k) return k;
    var s = (service + ' ' + (el.getAttribute('data-src') || '')).toLowerCase();
    if (/map|karte|openstreetmap|leaflet/.test(s)) return 'map';
    if (/youtube|vimeo|video/.test(s)) return 'video';
    if (/recaptcha|captcha|\bform(ular)?\b/.test(s)) return 'form';
    return 'other';
  }

  function placeholder(el, cat, onLoad) {
    var service = el.getAttribute('data-service') || 'externen Anbietern';
    var provider = el.getAttribute('data-provider') || PROVIDERS[service.toLowerCase()] || service;
    if (lang !== 'de') provider = provider.replace(/^die /, lang === 'nl' ? 'de ' : lang === 'fr' ? 'la ' : lang === 'cs' || lang === 'et' || lang === 'pl' || lang === 'sv' || lang === 'da' || /^(fi|sk|hu|sl|hr|ro|bg|el|lv|lt)$/.test(lang) ? '' : lang === 'it' || lang === 'es' ? 'la ' : lang === 'pt' ? 'a ' : 'the ');
    var kind = kindOf(el, service);
    var label = { map: txt.loadMap, video: txt.loadVideo, form: txt.loadForm }[kind] || txt.loadOther;
    var remember = h('input', { type: 'checkbox' });
    var ph = h('div', { 'class': 'fsc-ph fsc-ph-' + kind, 'data-fsc-ph': '' }, [
      h('div', { 'class': 'fsc-ph-inner' }, [
        h('p', { 'class': 'fsc-ph-title', text: el.getAttribute('data-title') || service }),
        h('p', { 'class': 'fsc-ph-text', html: esc(txt.phText).replace('{service}', '<strong>' + esc(service) + '</strong>').replace('{provider}', esc(provider)) + (cfg.privacyUrl === false ? '' : ' <a href="' + esc(cfg.privacyUrl || '/datenschutz') + '">' + esc(txt.privacy) + '</a>') }),
        h('button', { type: 'button', 'class': 'fsc-btn fsc-btn-primary', text: label, onclick: function () {
          if (remember.checked) FSConsent.allow(cat); else onLoad();
        } }),
        cat === 'media' ? h('label', { 'class': 'fsc-ph-remember' }, [remember, ' ' + txt.phRemember]) : null
      ])
    ]);
    applyTheme(ph);
    return ph;
  }

  function activateScript(el) {
    var s = document.createElement('script');
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i];
      if (a.name === 'type' || a.name === 'data-consent' || a.name === 'data-type') continue;
      s.setAttribute(a.name, a.value);
    }
    s.type = el.getAttribute('data-type') || 'text/javascript';
    if (!el.src) s.text = el.text;
    el.parentNode.replaceChild(s, el);
  }

  function activateFrame(el) {
    var ph = el.__fscPh;
    if (ph && ph.parentNode) ph.parentNode.removeChild(ph);
    el.__fscPh = null;
    el.style.display = el.__fscDisplay || '';
    if (el.tagName === 'IFRAME') {
      el.setAttribute('src', el.getAttribute('data-src'));
    } else {
      // <div data-consent-embed> → iframe hineinsetzen
      el.innerHTML = '';
      var f = h('iframe', {
        src: el.getAttribute('data-src'), title: el.getAttribute('data-title') || el.getAttribute('data-service') || '',
        loading: 'lazy', allow: el.getAttribute('data-allow') || false, allowfullscreen: el.hasAttribute('data-allowfullscreen'),
        referrerpolicy: el.getAttribute('data-referrerpolicy') || 'strict-origin-when-cross-origin'
      });
      f.className = 'fsc-frame';
      el.appendChild(f);
    }
    el.setAttribute('data-consent-loaded', '');
  }

  function blockFrame(el, cat) {
    if (el.__fscPh || el.hasAttribute('data-consent-loaded')) return;
    var load = function () { activateFrame(el); };
    var ph = placeholder(el, cat, load);
    if (el.tagName === 'IFRAME') {
      // Platzhalter übernimmt Größe & Klassen des iframes
      var cs = window.getComputedStyle(el);
      var hgt = el.getBoundingClientRect().height || parseInt(el.getAttribute('height'), 10) || 0;
      if (el.className) ph.className += ' ' + el.className;
      ph.style.minHeight = Math.max(hgt, 220) + 'px';
      ph.style.borderRadius = cs.borderRadius || '0px';
      var w = el.getAttribute('width');
      if (w && /^\d+$/.test(w)) ph.style.maxWidth = w + 'px';
      el.__fscDisplay = el.style.display;
      el.style.display = 'none';
      el.parentNode.insertBefore(ph, el);
    } else {
      el.innerHTML = '';
      el.appendChild(ph);
    }
    el.__fscPh = ph;
  }

  function scan(scope) {
    scope = scope || document;
    if (!scope.querySelectorAll) return;
    var nodes = scope.querySelectorAll('[data-consent]:not([data-consent-loaded]), [data-consent-embed]:not([data-consent-loaded])');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var cat = el.getAttribute('data-consent') || el.getAttribute('data-consent-embed');
      var ok = cat === 'necessary' || !!state[cat];
      if (el.tagName === 'SCRIPT') { if (ok && el.type === 'text/plain') activateScript(el); continue; }
      if (!el.hasAttribute('data-src')) continue;
      if (ok) activateFrame(el); else blockFrame(el, cat);
    }
  }

  function apply() {
    scan(document);
    listeners.forEach(function (fn) { try { fn(snapshot()); } catch (e) { console.error(e); } });
  }

  // ---------------------------------------------------------------- Öffentliche API
  var FSConsent = {
    version: '1.0.1',
    has: function (cat) { return cat === 'necessary' || !!state[cat]; },
    get: snapshot,
    decided: function () { return decided; },
    open: function () { open(); },
    allow: function (cat) {
      if (OPTIONAL.indexOf(cat) >= 0 && catNames.indexOf(cat) < 0) { cats[cat] = cats[cat] || []; catNames = OPTIONAL.filter(function (n) { return n in cats; }); infoMode = false; }
      var c = snapshot(); c[cat] = true; decide(c);
    },
    set: function (choices) { decide(choices || {}); },
    reset: function () {
      try { window.localStorage.removeItem(KEY); } catch (e) { /* egal */ }
      memory = null; decided = false;
      catNames.forEach(function (n) { state[n] = false; });
      render('main');
    },
    hide: function () { hidden = true; if (root) { root.parentNode && root.parentNode.removeChild(root); root = null; } if (fab) fab.style.display = 'none'; },
    show: function () { hidden = false; if (fab) fab.style.display = ''; if (!decided) render('main'); else showFab(); },
    onChange: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
    scan: scan
  };
  window.FSConsent = FSConsent;

  // Links „Cookie-Einstellungen“: <a href="#cookie-einstellungen"> oder [data-consent-open]
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-consent-open], a[href="#cookie-einstellungen"], a[href="#cookies"], a[href="#cookie-settings"]') : null;
    if (!t) return;
    e.preventDefault();
    open();
  });

  // Sicherheitsnetz: blockierte Inhalte, deren Kategorie nicht konfiguriert ist, trotzdem im Banner nennen
  function registerFromDom() {
    var nodes = document.querySelectorAll('[data-consent], [data-consent-embed]');
    for (var i = 0; i < nodes.length; i++) {
      var cat = nodes[i].getAttribute('data-consent') || nodes[i].getAttribute('data-consent-embed');
      if (OPTIONAL.indexOf(cat) < 0) continue;
      if (!(cat in cats)) { cats[cat] = []; console.warn('[FSConsent] Kategorie "' + cat + '" fehlt in der Konfiguration'); }
      var svc = nodes[i].getAttribute('data-service');
      if (svc && cats[cat].indexOf(svc) < 0) cats[cat].push(svc);
    }
    catNames = OPTIONAL.filter(function (n) { return n in cats; });
    infoMode = catNames.length === 0;
    catNames.forEach(function (n) { if (!(n in state)) state[n] = !!(saved && saved.c && saved.c[n]); });
    decided = !!saved && catNames.every(function (n) { return saved.c && n in saved.c; });
  }

  function excluded() {
    var ex = cfg.exclude || [];
    for (var i = 0; i < ex.length; i++) if (window.location.pathname.indexOf(ex[i]) === 0) return true;
    return false;
  }

  function start() {
    if (excluded()) hidden = true;
    if (cfg.exclude && window.history && history.pushState) {
      // Client-Navigation (Next.js & Co.): beim Wechsel in ausgeschlossene Bereiche ausblenden
      var check = function () { var ex = excluded(); if (ex && !hidden) FSConsent.hide(); else if (!ex && hidden) FSConsent.show(); };
      ['pushState', 'replaceState'].forEach(function (m) {
        var orig = history[m];
        history[m] = function () { var r = orig.apply(this, arguments); setTimeout(check, 0); return r; };
      });
      window.addEventListener('popstate', check);
    }
    registerFromDom();
    scan(document);
    if (window.MutationObserver) {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) for (var j = 0; j < muts[i].addedNodes.length; j++) {
          var n = muts[i].addedNodes[j];
          if (n.nodeType !== 1 || (root && root.contains(n)) || (n.hasAttribute && n.hasAttribute('data-fsc-ph'))) continue;
          if (n.hasAttribute('data-consent') || n.hasAttribute('data-consent-embed')) scan(n.parentNode || document);
          else scan(n);
        }
      }).observe(document.documentElement, { childList: true, subtree: true });
    }
    if (!decided && !cfg.silent) render('main'); else showFab();
    emit('fs-consent:ready', snapshot());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
