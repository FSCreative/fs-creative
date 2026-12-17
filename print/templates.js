/* Vorlagen für den Druckshop-Designer. Jede Vorlage = Stil (Farben, Schriften, Dekor) + Layout, berechnet für das gewählte Format.
   Koordinaten in mm relativ zum Endformat (0,0 = linke obere Ecke des Endformats; negative Werte = Beschnitt).
   Elemente: bg, rect, circle, line, text, img (Platzhalter für Bild/Logo), qr. Alle Texte sind editierbare Platzhalter. */
(function () {
  "use strict";
  var TXT = {
    visitenkarten: { H: "Maria Muster", S: "Inhaberin · Gestalterin", O: "Muster Atelier", B: "", F: "+43 664 123 45 67\nmaria@muster-atelier.at\nwww.muster-atelier.at", A: "Dorfstraße 1 · 6793 Gaschurn", W: "www.muster-atelier.at", logo: true },
    flyer: { H: "Sommerfest", S: "Musik · Kulinarik · gute Leute", O: "Samstag, 12. Juni · ab 17 Uhr", B: "Feiere mit uns den Sommer: Live-Musik, regionale Schmankerl und ein buntes Programm für die ganze Familie.", F: "Dorfplatz Gaschurn\nwww.muster-verein.at", A: "Eintritt frei", W: "www.muster-verein.at", img: true, logo: true },
    plakate: { H: "Konzert im Park", S: "Open Air · Live · Regional", O: "Freitag, 18. Juli · 19:30 Uhr", B: "Drei Bands, ein Abend unter freiem Himmel. Für Essen und Getränke ist gesorgt.", F: "Kurpark Schruns\nTickets: www.muster-kultur.at", A: "Vorverkauf 15 €", W: "www.muster-kultur.at", img: true, logo: true },
    folder: { H: "Speisekarte", S: "Gasthaus Muster", O: "Regional & saisonal", B: "Vorspeisen\nHausgemachte Suppe des Tages · 5,90 €\nSalat vom Markt · 7,50 €\n\nHauptspeisen\nKäsknöpfle mit Röstzwiebeln · 14,90 €\nWiener Schnitzel vom Kalb · 21,50 €\n\nDesserts\nApfelstrudel mit Vanilleeis · 6,90 €", F: "Dorfstraße 1 · 6793 Gaschurn\n+43 5558 1234 · www.gasthaus-muster.at", A: "Täglich 11–22 Uhr", W: "www.gasthaus-muster.at", img: true, logo: true },
    aufkleber: { H: "Handmade", S: "in Vorarlberg", O: "", B: "", F: "www.muster-atelier.at", A: "", W: "www.muster-atelier.at", logo: true },
    rollups: { H: "Ihr Partner für Druck & Design", S: "Persönlich. Regional. Schnell.", O: "", B: "• Beratung vor Ort\n• Gestaltung aus einer Hand\n• Lieferung in ganz Österreich", F: "+43 664 123 45 67\nwww.muster-firma.at", A: "", W: "www.muster-firma.at", img: true, logo: true },
  };
  // französischer Shop (Simon 03.12.2026): Beispieltexte auf Französisch
  if (typeof window !== "undefined" && window.PS_LANG === "fr") TXT = {
    visitenkarten: { H: "Marie Exemple", S: "Gérante · Graphiste", O: "Atelier Exemple", B: "", F: "+33 6 12 34 56 78\ncontact" + String.fromCharCode(64) + "atelier-exemple.fr\nwww.atelier-exemple.fr", A: "1 rue de l'Exemple · 74000 Annecy", W: "www.atelier-exemple.fr", logo: true },
    flyer: { H: "Fête d'été", S: "Musique · Gastronomie · Convivialité", O: "Samedi 12 juin · dès 17 h", B: "Fêtez l'été avec nous : musique live, spécialités régionales et un programme varié pour toute la famille.", F: "Place du village\nwww.association-exemple.fr", A: "Entrée libre", W: "www.association-exemple.fr", img: true, logo: true },
    plakate: { H: "Concert au parc", S: "Plein air · Live · Local", O: "Vendredi 18 juillet · 19 h 30", B: "Trois groupes, une soirée en plein air. Boissons et restauration sur place.", F: "Parc municipal\nBillets : www.culture-exemple.fr", A: "Prévente 15 €", W: "www.culture-exemple.fr", img: true, logo: true },
    folder: { H: "Menu", S: "Restaurant Exemple", O: "Local & de saison", B: "Entrées\nSoupe maison du jour · 5,90 €\nSalade du marché · 7,50 €\n\nPlats\nTartiflette maison · 14,90 €\nEscalope de veau à la viennoise · 21,50 €\n\nDesserts\nStrudel aux pommes et glace vanille · 6,90 €", F: "1 rue du Village · 74000 Annecy\n+33 4 50 00 00 00 · www.restaurant-exemple.fr", A: "Tous les jours 11 h–22 h", W: "www.restaurant-exemple.fr", img: true, logo: true },
    aufkleber: { H: "Fait main", S: "en France", O: "", B: "", F: "www.atelier-exemple.fr", A: "", W: "www.atelier-exemple.fr", logo: true },
    rollups: { H: "Votre partenaire impression & design", S: "Personnel. Local. Rapide.", O: "", B: "• Conseil personnalisé\n• Création sur mesure\n• Livraison partout en France", F: "+33 6 12 34 56 78\nwww.entreprise-exemple.fr", A: "", W: "www.entreprise-exemple.fr", img: true, logo: true },
  };
  // tschechischer Shop (Simon 16.12.2026): Beispieltexte auf Tschechisch
  if (typeof window !== "undefined" && window.PS_LANG === "cs") TXT = {
    visitenkarten: { H: "Jana Příkladová", S: "Jednatelka · Grafická designérka", O: "Ateliér Příklad", B: "", F: "+420 601 234 567\ninfo" + String.fromCharCode(64) + "atelier-priklad.cz\nwww.atelier-priklad.cz", A: "Náměstí 1 · 602 00 Brno", W: "www.atelier-priklad.cz", logo: true },
    flyer: { H: "Letní slavnost", S: "Hudba · Jídlo · Pohoda", O: "Sobota 12. června · od 17 h", B: "Oslavte s námi léto: živá hudba, regionální speciality a pestrý program pro celou rodinu.", F: "Náves\nwww.spolek-priklad.cz", A: "Vstup zdarma", W: "www.spolek-priklad.cz", img: true, logo: true },
    plakate: { H: "Koncert v parku", S: "Pod širým nebem · Živě · Místně", O: "Pátek 18. července · 19:30", B: "Tři kapely, jeden večer pod širým nebem. Občerstvení na místě.", F: "Městský park\nVstupenky: www.kultura-priklad.cz", A: "Předprodej 350 Kč", W: "www.kultura-priklad.cz", img: true, logo: true },
    folder: { H: "Jídelní lístek", S: "Restaurace Příklad", O: "Místní & sezónní", B: "Předkrmy\nDomácí polévka dne · 5,90 €\nTržní salát · 7,50 €\n\nHlavní jídla\nSvíčková na smetaně · 14,90 €\nVídeňský řízek · 21,50 €\n\nDezerty\nJablečný štrúdl se zmrzlinou · 6,90 €", F: "Náměstí 1 · 602 00 Brno\n+420 541 000 000 · www.restaurace-priklad.cz", A: "Denně 11–22 h", W: "www.restaurace-priklad.cz", img: true, logo: true },
    aufkleber: { H: "Ruční výroba", S: "z Moravy", O: "", B: "", F: "www.atelier-priklad.cz", A: "", W: "www.atelier-priklad.cz", logo: true },
    rollups: { H: "Váš partner pro tisk & design", S: "Osobně. Regionálně. Rychle.", O: "", B: "• Osobní poradenství\n• Grafika z jedné ruky\n• Doprava po celé ČR", F: "+420 601 234 567\nwww.firma-priklad.cz", A: "", W: "www.firma-priklad.cz", img: true, logo: true },
  };
  // estnischer Shop (Simon 16.12.2026): Beispieltexte auf Estnisch
  if (typeof window !== "undefined" && window.PS_LANG === "et") TXT = {
    visitenkarten: { H: "Mari Näide", S: "Juhataja · Graafiline disainer", O: "Stuudio Näide", B: "", F: "+372 5123 4567\ninfo" + String.fromCharCode(64) + "stuudio-naide.ee\nwww.stuudio-naide.ee", A: "Näidise 1 · 10111 Tallinn", W: "www.stuudio-naide.ee", logo: true },
    flyer: { H: "Suvepidu", S: "Muusika · Toit · Hea seltskond", O: "Laupäev, 12. juuni · algusega kell 17", B: "Tähistage suve koos meiega: elav muusika, kohalikud hõrgutised ja mitmekesine kava kogu perele.", F: "Küla plats\nwww.selts-naide.ee", A: "Tasuta sissepääs", W: "www.selts-naide.ee", img: true, logo: true },
    plakate: { H: "Kontsert pargis", S: "Vabaõhus · Elav · Kohalik", O: "Reede, 18. juuli · kell 19.30", B: "Kolm bändi, üks õhtu vabas õhus. Söök ja jook kohapeal.", F: "Linnapark, Tartu\nPiletid: www.kultuur-naide.ee", A: "Eelmüük 15 €", W: "www.kultuur-naide.ee", img: true, logo: true },
    folder: { H: "Menüü", S: "Restoran Näide", O: "Kohalik & hooajaline", B: "Eelroad\nPäeva supp · 5,90 €\nTurusalat · 7,50 €\n\nPearoad\nVerivorst pohlamoosiga · 14,90 €\nViini šnitsel · 21,50 €\n\nMagustoidud\nKama vahukoorega · 6,90 €", F: "Rüütli 1 · 51007 Tartu\n+372 7 123 456 · www.restoran-naide.ee", A: "Iga päev 11–22", W: "www.restoran-naide.ee", img: true, logo: true },
    aufkleber: { H: "Käsitöö", S: "Eestist", O: "", B: "", F: "www.stuudio-naide.ee", A: "", W: "www.stuudio-naide.ee", logo: true },
    rollups: { H: "Teie partner trükis & disainis", S: "Isiklikult. Kohalikult. Kiiresti.", O: "", B: "• Isiklik nõustamine\n• Kujundus ühest kohast\n• Tarne üle Eesti", F: "+372 5123 4567\nwww.firma-naide.ee", A: "", W: "www.firma-naide.ee", img: true, logo: true },
  };
  // italienischer Shop (Simon 16.12.2026): Beispieltexte auf Italienisch
  if (typeof window !== "undefined" && window.PS_LANG === "it") TXT = {
    visitenkarten: { H: "Giulia Esempio", S: "Titolare · Graphic designer", O: "Atelier Esempio", B: "", F: "+39 333 123 4567\ninfo" + String.fromCharCode(64) + "atelier-esempio.it\nwww.atelier-esempio.it", A: "Via Roma 1 · 39100 Bolzano", W: "www.atelier-esempio.it", logo: true },
    flyer: { H: "Festa d'estate", S: "Musica · Cucina · Buona compagnia", O: "Sabato 12 giugno · dalle 17", B: "Festeggia l'estate con noi: musica dal vivo, specialità locali e un ricco programma per tutta la famiglia.", F: "Piazza del Paese\nwww.associazione-esempio.it", A: "Ingresso libero", W: "www.associazione-esempio.it", img: true, logo: true },
    plakate: { H: "Concerto nel parco", S: "All'aperto · Live · Locale", O: "Venerdì 18 luglio · ore 19:30", B: "Tre band, una serata sotto le stelle. Cibo e bevande sul posto.", F: "Parco comunale\nBiglietti: www.cultura-esempio.it", A: "Prevendita 15 €", W: "www.cultura-esempio.it", img: true, logo: true },
    folder: { H: "Menù", S: "Trattoria Esempio", O: "Locale & di stagione", B: "Antipasti\nZuppa del giorno fatta in casa · 5,90 €\nInsalata del mercato · 7,50 €\n\nPrimi e secondi\nRisotto ai funghi porcini · 14,90 €\nCotoletta alla milanese · 21,50 €\n\nDolci\nStrudel di mele con gelato alla vaniglia · 6,90 €", F: "Via Dante 1 · 20121 Milano\n+39 02 1234 5678 · www.trattoria-esempio.it", A: "Tutti i giorni 11–22", W: "www.trattoria-esempio.it", img: true, logo: true },
    aufkleber: { H: "Fatto a mano", S: "in Italia", O: "", B: "", F: "www.atelier-esempio.it", A: "", W: "www.atelier-esempio.it", logo: true },
    rollups: { H: "Il Suo partner per stampa & design", S: "Personale. Locale. Veloce.", O: "", B: "• Consulenza personalizzata\n• Grafica su misura\n• Consegna in tutta Italia", F: "+39 333 123 4567\nwww.azienda-esempio.it", A: "", W: "www.azienda-esempio.it", img: true, logo: true },
  };
  // spanischer Shop (17.12.2026): Beispieltexte auf Spanisch (fiktive Daten)
  if (typeof window !== "undefined" && window.PS_LANG === "es") TXT = {
    visitenkarten: { H: "Lucía Ejemplo", S: "Gerente · Diseñadora gráfica", O: "Estudio Ejemplo", B: "", F: "+34 600 123 456\ninfo" + String.fromCharCode(64) + "estudio-ejemplo.es\nwww.estudio-ejemplo.es", A: "Calle Mayor 1 · 28013 Madrid", W: "www.estudio-ejemplo.es", logo: true },
    flyer: { H: "Fiesta de verano", S: "Música · Gastronomía · Buen ambiente", O: "Sábado 12 de junio · desde las 17 h", B: "Celebre el verano con nosotros: música en directo, especialidades locales y un amplio programa para toda la familia.", F: "Plaza del Pueblo\nwww.asociacion-ejemplo.es", A: "Entrada libre", W: "www.asociacion-ejemplo.es", img: true, logo: true },
    plakate: { H: "Concierto en el parque", S: "Al aire libre · En directo · Local", O: "Viernes 18 de julio · 19:30 h", B: "Tres bandas, una noche bajo las estrellas. Comida y bebida en el recinto.", F: "Parque municipal\nEntradas: www.cultura-ejemplo.es", A: "Venta anticipada 15 €", W: "www.cultura-ejemplo.es", img: true, logo: true },
    folder: { H: "Carta", S: "Restaurante Ejemplo", O: "Local y de temporada", B: "Entrantes\nSopa del día casera · 5,90 €\nEnsalada del mercado · 7,50 €\n\nPrincipales\nArroz con setas · 14,90 €\nSecreto ibérico a la brasa · 21,50 €\n\nPostres\nTarta de queso casera con helado de vainilla · 6,90 €", F: "Calle Mayor 1 · 28013 Madrid\n+34 910 123 456 · www.restaurante-ejemplo.es", A: "Todos los días 12–23 h", W: "www.restaurante-ejemplo.es", img: true, logo: true },
    aufkleber: { H: "Hecho a mano", S: "en España", O: "", B: "", F: "www.estudio-ejemplo.es", A: "", W: "www.estudio-ejemplo.es", logo: true },
    rollups: { H: "Su socio para impresión y diseño", S: "Cercano. Local. Rápido.", O: "", B: "• Asesoramiento personalizado\n• Diseño a medida\n• Entrega en toda España", F: "+34 600 123 456\nwww.empresa-ejemplo.es", A: "", W: "www.empresa-ejemplo.es", img: true, logo: true },
  };
  // polnischer Shop (Simon 17.12.2026): Beispieltexte auf Polnisch
  if (typeof window !== "undefined" && window.PS_LANG === "pl") TXT = {
    visitenkarten: { H: "Anna Przykładowa", S: "Właścicielka · Projektantka graficzna", O: "Pracownia Przykładowa", B: "", F: "+48 600 123 456\ninfo" + String.fromCharCode(64) + "przyklad.pl\nwww.przyklad.pl", A: "ul. Przykładowa 1 · 00-001 Warszawa", W: "www.przyklad.pl", logo: true },
    flyer: { H: "Letni festyn", S: "Muzyka · Kuchnia · Dobre towarzystwo", O: "Sobota, 12 czerwca · od 17:00", B: "Świętuj z nami lato: muzyka na żywo, lokalne specjały i bogaty program dla całej rodziny.", F: "Rynek Główny\nwww.stowarzyszenie-przyklad.pl", A: "Wstęp wolny", W: "www.stowarzyszenie-przyklad.pl", img: true, logo: true },
    plakate: { H: "Koncert w parku", S: "Plener · Na żywo · Lokalnie", O: "Piątek, 18 lipca · godz. 19:30", B: "Trzy zespoły, jeden wieczór pod gwiazdami. Jedzenie i napoje na miejscu.", F: "Park Miejski\nBilety: www.kultura-przyklad.pl", A: "Przedsprzedaż 60 zł", W: "www.kultura-przyklad.pl", img: true, logo: true },
    folder: { H: "Menu", S: "Restauracja Przykładowa", O: "Lokalnie i sezonowo", B: "Przystawki\nDomowa zupa dnia · 18 zł\nSałatka z targu · 29 zł\n\nDania główne\nPierogi z grzybami · 39 zł\nKotlet schabowy z ziemniakami · 49 zł\n\nDesery\nSzarlotka z lodami waniliowymi · 22 zł", F: "ul. Przykładowa 1 · 00-001 Warszawa\n+48 22 123 45 67 · www.restauracja-przyklad.pl", A: "Codziennie 11–22", W: "www.restauracja-przyklad.pl", img: true, logo: true },
    aufkleber: { H: "Ręcznie robione", S: "w Polsce", O: "", B: "", F: "www.przyklad.pl", A: "", W: "www.przyklad.pl", logo: true },
    rollups: { H: "Państwa partner w druku i projektowaniu", S: "Osobiście. Lokalnie. Szybko.", O: "", B: "• Indywidualne doradztwo\n• Projekty na miarę\n• Dostawa w całej Polsce", F: "+48 600 123 456\nwww.firma-przyklad.pl", A: "", W: "www.firma-przyklad.pl", img: true, logo: true },
  };
  // portugiesischer Shop (pt-PT, 17.12.2026): Beispieltexte auf Portugiesisch (fiktive Daten)
  if (typeof window !== "undefined" && window.PS_LANG === "pt") TXT = {
    visitenkarten: { H: "Ana Exemplo", S: "Gerente · Designer gráfica", O: "Atelier Exemplo", B: "", F: "+351 912 345 678\ninfo" + String.fromCharCode(64) + "atelier-exemplo.pt\nwww.atelier-exemplo.pt", A: "Rua Augusta 1 · 1100-048 Lisboa", W: "www.atelier-exemplo.pt", logo: true },
    flyer: { H: "Festa de verão", S: "Música · Gastronomia · Boa companhia", O: "Sábado, 12 de junho · a partir das 17h", B: "Celebre o verão connosco: música ao vivo, especialidades regionais e um programa variado para toda a família.", F: "Largo da Aldeia\nwww.associacao-exemplo.pt", A: "Entrada livre", W: "www.associacao-exemplo.pt", img: true, logo: true },
    plakate: { H: "Concerto no parque", S: "Ao ar livre · Ao vivo · Local", O: "Sexta-feira, 18 de julho · 19h30", B: "Três bandas, uma noite sob as estrelas. Comida e bebida no local.", F: "Parque municipal\nBilhetes: www.cultura-exemplo.pt", A: "Pré-venda 15 €", W: "www.cultura-exemplo.pt", img: true, logo: true },
    folder: { H: "Ementa", S: "Restaurante Exemplo", O: "Local e da época", B: "Entradas\nSopa do dia caseira · 5,90 €\nSalada do mercado · 7,50 €\n\nPratos principais\nArroz de cogumelos · 14,90 €\nBacalhau à Brás · 21,50 €\n\nSobremesas\nPastel de nata com gelado de baunilha · 6,90 €", F: "Rua Augusta 1 · 1100-048 Lisboa\n+351 210 123 456 · www.restaurante-exemplo.pt", A: "Todos os dias 12h–23h", W: "www.restaurante-exemplo.pt", img: true, logo: true },
    aufkleber: { H: "Feito à mão", S: "em Portugal", O: "", B: "", F: "www.atelier-exemplo.pt", A: "", W: "www.atelier-exemplo.pt", logo: true },
    rollups: { H: "O seu parceiro para impressão e design", S: "Próximo. Local. Rápido.", O: "", B: "• Aconselhamento personalizado\n• Design à medida\n• Entrega em todo o Portugal", F: "+351 912 345 678\nwww.empresa-exemplo.pt", A: "", W: "www.empresa-exemplo.pt", img: true, logo: true },
  };
  // schwedischer Shop (Simon 17.12.2026): Beispieltexte auf Schwedisch
  if (typeof window !== "undefined" && window.PS_LANG === "sv") TXT = {
    visitenkarten: { H: "Anna Exempel", S: "Grundare · Grafisk formgivare", O: "Ateljé Exempel", B: "", F: "+46 70 123 45 67\ninfo" + String.fromCharCode(64) + "ateljeexempel.se\nwww.ateljeexempel.se", A: "Exempelgatan 1 · 111 22 Stockholm", W: "www.ateljeexempel.se", logo: true },
    flyer: { H: "Sommarfest", S: "Musik · Mat · Gott sällskap", O: "Lördag 12 juni · från kl. 17", B: "Fira sommaren med oss: livemusik, lokala specialiteter och ett fullspäckat program för hela familjen.", F: "Torget\nwww.foreningexempel.se", A: "Fri entré", W: "www.foreningexempel.se", img: true, logo: true },
    plakate: { H: "Konsert i parken", S: "Utomhus · Live · Lokalt", O: "Fredag 18 juli · kl. 19.30", B: "Tre band, en kväll under stjärnorna. Mat och dryck finns på plats.", F: "Stadsparken\nBiljetter: www.kulturexempel.se", A: "Förköp 150 kr", W: "www.kulturexempel.se", img: true, logo: true },
    folder: { H: "Meny", S: "Restaurang Exempel", O: "Lokalt & säsongsbetonat", B: "Förrätter\nDagens hemlagade soppa · 95 kr\nSallad från marknaden · 125 kr\n\nVarmrätter\nKöttbullar med potatismos och lingon · 189 kr\nUgnsbakad lax med dillsås · 229 kr\n\nEfterrätter\nÄppelpaj med vaniljsås · 85 kr", F: "Exempelgatan 1 · 111 22 Stockholm\n+46 8 123 456 78 · www.restaurangexempel.se", A: "Öppet alla dagar 11–22", W: "www.restaurangexempel.se", img: true, logo: true },
    aufkleber: { H: "Handgjort", S: "i Sverige", O: "", B: "", F: "www.ateljeexempel.se", A: "", W: "www.ateljeexempel.se", logo: true },
    rollups: { H: "Din partner för tryck & design", S: "Personligt. Lokalt. Snabbt.", O: "", B: "• Personlig rådgivning\n• Skräddarsydd design\n• Leverans i hela Sverige", F: "+46 70 123 45 67\nwww.foretag-exempel.se", A: "", W: "www.foretag-exempel.se", img: true, logo: true },
  };
  // dänischer Shop (Simon 17.12.2026): Beispieltexte auf Dänisch
  if (typeof window !== "undefined" && window.PS_LANG === "da") TXT = {
    visitenkarten: { H: "Anna Eksempel", S: "Indehaver · Grafisk designer", O: "Atelier Eksempel", B: "", F: "+45 12 34 56 78\ninfo" + String.fromCharCode(64) + "atelier-eksempel.dk\nwww.atelier-eksempel.dk", A: "Eksempelvej 1 · 1000 København K", W: "www.atelier-eksempel.dk", logo: true },
    flyer: { H: "Sommerfest", S: "Musik · Mad · Godt selskab", O: "Lørdag 12. juni · fra kl. 17", B: "Fejr sommeren med os: livemusik, lokale specialiteter og et stort program for hele familien.", F: "Byens torv\nwww.forening-eksempel.dk", A: "Gratis adgang", W: "www.forening-eksempel.dk", img: true, logo: true },
    plakate: { H: "Koncert i parken", S: "Udendørs · Live · Lokalt", O: "Fredag 18. juli · kl. 19.30", B: "Tre bands, én aften under stjernerne. Mad og drikke på stedet.", F: "Byparken\nBilletter: www.kultur-eksempel.dk", A: "Forsalg 110 kr.", W: "www.kultur-eksempel.dk", img: true, logo: true },
    folder: { H: "Menu", S: "Restaurant Eksempel", O: "Lokalt & sæsonens råvarer", B: "Forretter\nHjemmelavet dagens suppe · 65 kr.\nSalat fra markedet · 85 kr.\n\nHovedretter\nStegt flæsk med persillesovs · 159 kr.\nWienerschnitzel · 189 kr.\n\nDesserter\nÆblekage med vaniljeis · 69 kr.", F: "Eksempelgade 1 · 8000 Aarhus C\n+45 12 34 56 78 · www.restaurant-eksempel.dk", A: "Alle dage 11–22", W: "www.restaurant-eksempel.dk", img: true, logo: true },
    aufkleber: { H: "Håndlavet", S: "i Danmark", O: "", B: "", F: "www.atelier-eksempel.dk", A: "", W: "www.atelier-eksempel.dk", logo: true },
    rollups: { H: "Din partner for tryk & design", S: "Personligt. Lokalt. Hurtigt.", O: "", B: "• Personlig rådgivning\n• Skræddersyet grafik\n• Levering i hele Danmark", F: "+45 12 34 56 78\nwww.firma-eksempel.dk", A: "", W: "www.firma-eksempel.dk", img: true, logo: true },
  };
  // belgischer Shop (Simon 17.12.2026): Beispieltexte auf Niederländisch (Belgien)
  if (typeof window !== "undefined" && window.PS_LANG === "nl") TXT = {
    visitenkarten: { H: "Lotte Voorbeeld", S: "Zaakvoerder · Grafisch ontwerper", O: "Atelier Voorbeeld", B: "", F: "+32 470 12 34 56\ninfo" + String.fromCharCode(64) + "ateliervoorbeeld.be\nwww.ateliervoorbeeld.be", A: "Voorbeeldstraat 1 · 2000 Antwerpen", W: "www.ateliervoorbeeld.be", logo: true },
    flyer: { H: "Zomerfeest", S: "Muziek · Eten · Gezelligheid", O: "Zaterdag 12 juni · vanaf 17 uur", B: "Vier de zomer met ons: livemuziek, lokale specialiteiten en een gevarieerd programma voor het hele gezin.", F: "Marktplein\nwww.verenigingvoorbeeld.be", A: "Gratis toegang", W: "www.verenigingvoorbeeld.be", img: true, logo: true },
    plakate: { H: "Concert in het park", S: "Openlucht · Live · Lokaal", O: "Vrijdag 18 juli · 19.30 uur", B: "Drie bands, één avond onder de sterren. Eten en drinken ter plaatse.", F: "Stadspark\nTickets: www.cultuurvoorbeeld.be", A: "Voorverkoop € 15", W: "www.cultuurvoorbeeld.be", img: true, logo: true },
    folder: { H: "Menu", S: "Restaurant Voorbeeld", O: "Lokaal & seizoensgebonden", B: "Voorgerechten\nHuisgemaakte soep van de dag · € 7,50\nGarnaalkroketten · € 14,50\n\nHoofdgerechten\nStoofvlees met frietjes · € 21,00\nVol-au-vent met frietjes · € 19,50\n\nDesserts\nDame blanche · € 8,50", F: "Voorbeeldstraat 1 · 2000 Antwerpen\n+32 3 123 45 67 · www.restaurantvoorbeeld.be", A: "Elke dag open van 11 tot 22 uur", W: "www.restaurantvoorbeeld.be", img: true, logo: true },
    aufkleber: { H: "Handgemaakt", S: "in België", O: "", B: "", F: "www.ateliervoorbeeld.be", A: "", W: "www.ateliervoorbeeld.be", logo: true },
    rollups: { H: "Uw partner voor druk & design", S: "Persoonlijk. Lokaal. Snel.", O: "", B: "• Persoonlijk advies\n• Ontwerp op maat\n• Levering in heel België", F: "+32 470 12 34 56\nwww.bedrijf-voorbeeld.be", A: "", W: "www.bedrijf-voorbeeld.be", img: true, logo: true },
  };
  // finnischer Shop (Simon 17.12.2026): Beispieltexte auf Finnisch
  if (typeof window !== "undefined" && window.PS_LANG === "fi") TXT = {
    visitenkarten: { H: "Anna Esimerkki", S: "Perustaja · Graafinen suunnittelija", O: "Ateljee Esimerkki", B: "", F: "+358 40 123 4567\ninfo" + String.fromCharCode(64) + "ateljee-esimerkki.fi\nwww.ateljee-esimerkki.fi", A: "Esimerkkikatu 1 · 00100 Helsinki", W: "www.ateljee-esimerkki.fi", logo: true },
    flyer: { H: "Kesäjuhla", S: "Musiikkia · Ruokaa · Hyvää seuraa", O: "Lauantai 12.6. · klo 17 alkaen", B: "Juhli kesää kanssamme: elävää musiikkia, paikallisia herkkuja ja monipuolinen ohjelma koko perheelle.", F: "Kauppatori\nwww.yhdistys-esimerkki.fi", A: "Vapaa pääsy", W: "www.yhdistys-esimerkki.fi", img: true, logo: true },
    plakate: { H: "Konsertti puistossa", S: "Ulkoilma · Live · Paikallinen", O: "Perjantai 18.7. · klo 19.30", B: "Kolme bändiä, yksi ilta tähtitaivaan alla. Ruokaa ja juomaa paikan päällä.", F: "Kaupunginpuisto\nLiput: www.kulttuuri-esimerkki.fi", A: "Ennakkoliput 15 €", W: "www.kulttuuri-esimerkki.fi", img: true, logo: true },
    folder: { H: "Ruokalista", S: "Ravintola Esimerkki", O: "Paikallista & sesongin mukaan", B: "Alkuruoat\nPäivän keitto · 9 €\nTorin salaatti · 12 €\n\nPääruoat\nLohikeitto ja ruisleipä · 18 €\nPoronkäristys ja perunamuusi · 28 €\n\nJälkiruoat\nMustikkapiirakka ja vaniljakastike · 9 €", F: "Esimerkkikatu 1 · 00100 Helsinki\n+358 9 123 4567 · www.ravintola-esimerkki.fi", A: "Avoinna joka päivä 11–22", W: "www.ravintola-esimerkki.fi", img: true, logo: true },
    aufkleber: { H: "Käsintehty", S: "Suomessa", O: "", B: "", F: "www.ateljee-esimerkki.fi", A: "", W: "www.ateljee-esimerkki.fi", logo: true },
    rollups: { H: "Kumppanisi painoon & suunnitteluun", S: "Henkilökohtaisesti. Paikallisesti. Nopeasti.", O: "", B: "• Henkilökohtainen neuvonta\n• Räätälöity suunnittelu\n• Toimitus koko Suomeen", F: "+358 40 123 4567\nwww.yritys-esimerkki.fi", A: "", W: "www.yritys-esimerkki.fi", img: true, logo: true },
  };
  // slowakischer Shop (Simon 17.12.2026): Beispieltexte auf Slowakisch
  if (typeof window !== "undefined" && window.PS_LANG === "sk") TXT = {
    visitenkarten: { H: "Jana Príkladná", S: "Zakladateľka · Grafická dizajnérka", O: "Ateliér Príklad", B: "", F: "+421 905 123 456\ninfo" + String.fromCharCode(64) + "atelierpriklad.sk\nwww.atelierpriklad.sk", A: "Príkladná 1 · 811 01 Bratislava", W: "www.atelierpriklad.sk", logo: true },
    flyer: { H: "Letná slávnosť", S: "Hudba · Jedlo · Dobrá nálada", O: "Sobota 12. júna · od 17.00 h", B: "Oslávte s nami leto: živá hudba, miestne špeciality a pestrý program pre celú rodinu.", F: "Hlavné námestie\nwww.zdruzeniepriklad.sk", A: "Vstup voľný", W: "www.zdruzeniepriklad.sk", img: true, logo: true },
    plakate: { H: "Koncert v parku", S: "Pod holým nebom · Naživo · Lokálne", O: "Piatok 18. júla · 19.30 h", B: "Tri kapely, jeden večer pod hviezdami. Jedlo a nápoje na mieste.", F: "Mestský park\nVstupenky: www.kulturapriklad.sk", A: "Predpredaj 15 €", W: "www.kulturapriklad.sk", img: true, logo: true },
    folder: { H: "Jedálny lístok", S: "Reštaurácia Príklad", O: "Lokálne & sezónne", B: "Predjedlá\nDomáca polievka dňa · 3,90 €\nSalát z trhu · 6,50 €\n\nHlavné jedlá\nBryndzové halušky so slaninou · 9,90 €\nPečená kačica s lokšami · 15,90 €\n\nDezerty\nŠúľance s makom · 5,50 €", F: "Príkladná 1 · 811 01 Bratislava\n+421 2 123 456 78 · www.restauraciapriklad.sk", A: "Otvorené denne 11.00 – 22.00", W: "www.restauraciapriklad.sk", img: true, logo: true },
    aufkleber: { H: "Ručná práca", S: "zo Slovenska", O: "", B: "", F: "www.atelierpriklad.sk", A: "", W: "www.atelierpriklad.sk", logo: true },
    rollups: { H: "Váš partner pre tlač & dizajn", S: "Osobne. Lokálne. Rýchlo.", O: "", B: "• Osobné poradenstvo\n• Dizajn na mieru\n• Doručenie po celom Slovensku", F: "+421 905 123 456\nwww.firma-priklad.sk", A: "", W: "www.firma-priklad.sk", img: true, logo: true },
  };
  // ungarischer Shop (Simon 17.12.2026): Beispieltexte auf Ungarisch
  if (typeof window !== "undefined" && window.PS_LANG === "hu") TXT = {
    visitenkarten: { H: "Minta Anna", S: "Alapító · Grafikus", O: "Minta Műhely", B: "", F: "+36 30 123 4567\ninfo" + String.fromCharCode(64) + "mintamuhely.hu\nwww.mintamuhely.hu", A: "Minta utca 1. · 1052 Budapest", W: "www.mintamuhely.hu", logo: true },
    flyer: { H: "Nyári fesztivál", S: "Zene · Gasztronómia · Jó hangulat", O: "Június 12., szombat · 17 órától", B: "Ünnepelje velünk a nyarat: élőzene, helyi különlegességek és változatos program az egész családnak.", F: "Fő tér\nwww.mintaegyesulet.hu", A: "A belépés ingyenes", W: "www.mintaegyesulet.hu", img: true, logo: true },
    plakate: { H: "Koncert a parkban", S: "Szabadtéri · Élő · Helyi", O: "Július 18., péntek · 19.30", B: "Három zenekar, egy este a csillagok alatt. Étel és ital a helyszínen.", F: "Városliget\nJegyek: www.mintakultura.hu", A: "Elővétel 4 500 Ft", W: "www.mintakultura.hu", img: true, logo: true },
    folder: { H: "Étlap", S: "Minta Étterem", O: "Helyi & szezonális", B: "Előételek\nA nap levese · 1 900 Ft\nPiaci saláta · 2 900 Ft\n\nFőételek\nGulyásleves csipetkével · 3 900 Ft\nPaprikás csirke galuskával · 4 900 Ft\n\nDesszertek\nSomlói galuska · 2 200 Ft", F: "Minta utca 1. · 1052 Budapest\n+36 1 123 4567 · www.mintaetterem.hu", A: "Nyitva minden nap 11–22 óráig", W: "www.mintaetterem.hu", img: true, logo: true },
    aufkleber: { H: "Kézzel készült", S: "Magyarországon", O: "", B: "", F: "www.mintamuhely.hu", A: "", W: "www.mintamuhely.hu", logo: true },
    rollups: { H: "Partnere a nyomtatásban & a tervezésben", S: "Személyesen. Helyben. Gyorsan.", O: "", B: "• Személyes tanácsadás\n• Egyedi tervezés\n• Szállítás egész Magyarországon", F: "+36 30 123 4567\nwww.mintaceg.hu", A: "", W: "www.mintaceg.hu", img: true, logo: true },
  };
  // slowenischer Shop (Simon 17.12.2026): Beispieltexte auf Slowenisch
  if (typeof window !== "undefined" && window.PS_LANG === "sl") TXT = {
    visitenkarten: { H: "Ana Primer", S: "Lastnica · Grafična oblikovalka", O: "Studio Primer", B: "", F: "+386 41 123 456\ninfo" + String.fromCharCode(64) + "primer.si\nwww.primer.si", A: "Primerna ulica 1 · 1000 Ljubljana", W: "www.primer.si", logo: true },
    flyer: { H: "Poletni piknik", S: "Glasba · Kulinarika · Dobra družba", O: "Sobota, 12. junij · od 17. ure", B: "Praznujte poletje z nami: glasba v živo, lokalne dobrote in pester program za vso družino.", F: "Glavni trg\nwww.drustvo-primer.si", A: "Vstop prost", W: "www.drustvo-primer.si", img: true, logo: true },
    plakate: { H: "Koncert v parku", S: "Na prostem · V živo · Lokalno", O: "Petek, 18. julij · ob 19.30", B: "Tri skupine, en večer pod zvezdami. Hrana in pijača na prizorišču.", F: "Mestni park\nVstopnice: www.kultura-primer.si", A: "Predprodaja 15 €", W: "www.kultura-primer.si", img: true, logo: true },
    folder: { H: "Jedilni list", S: "Restavracija Primer", O: "Lokalno in sezonsko", B: "Predjedi\nDomača dnevna juha · 4,50 €\nSolata s tržnice · 7,90 €\n\nGlavne jedi\nŽlikrofi z bakalco · 13,90 €\nDunajski zrezek s krompirjem · 14,50 €\n\nSladice\nPrekmurska gibanica · 5,50 €", F: "Primerna ulica 1 · 1000 Ljubljana\n+386 1 123 45 67 · www.restavracija-primer.si", A: "Vsak dan 11–22", W: "www.restavracija-primer.si", img: true, logo: true },
    aufkleber: { H: "Ročno izdelano", S: "v Sloveniji", O: "", B: "", F: "www.primer.si", A: "", W: "www.primer.si", logo: true },
    rollups: { H: "Vaš partner za tisk in oblikovanje", S: "Osebno. Lokalno. Hitro.", O: "", B: "• Individualno svetovanje\n• Oblikovanje po meri\n• Dostava po vsej Sloveniji", F: "+386 41 123 456\nwww.podjetje-primer.si", A: "", W: "www.podjetje-primer.si", img: true, logo: true },
  };
  // kroatischer Shop (Simon 17.12.2026): Beispieltexte auf Kroatisch
  if (typeof window !== "undefined" && window.PS_LANG === "hr") TXT = {
    visitenkarten: { H: "Ana Primjer", S: "Vlasnica · Grafička dizajnerica", O: "Studio Primjer", B: "", F: "+385 91 123 4567\ninfo" + String.fromCharCode(64) + "primjer.hr\nwww.primjer.hr", A: "Ulica primjera 1 · 10000 Zagreb", W: "www.primjer.hr", logo: true },
    flyer: { H: "Ljetna fešta", S: "Glazba · Gastronomija · Dobro društvo", O: "Subota, 12. lipnja · od 17 sati", B: "Proslavite ljeto s nama: glazba uživo, domaći specijaliteti i bogat program za cijelu obitelj.", F: "Glavni trg\nwww.udruga-primjer.hr", A: "Ulaz slobodan", W: "www.udruga-primjer.hr", img: true, logo: true },
    plakate: { H: "Koncert u parku", S: "Na otvorenom · Uživo · Lokalno", O: "Petak, 18. srpnja · u 19:30", B: "Tri benda, jedna večer pod zvijezdama. Hrana i piće na licu mjesta.", F: "Gradski park\nUlaznice: www.kultura-primjer.hr", A: "Pretprodaja 15 €", W: "www.kultura-primjer.hr", img: true, logo: true },
    folder: { H: "Jelovnik", S: "Restoran Primjer", O: "Lokalno i sezonski", B: "Predjela\nDomaća juha dana · 4,50 €\nSalata s tržnice · 7,90 €\n\nGlavna jela\nPašticada s njokima · 16,90 €\nBečki odrezak s krumpirom · 14,50 €\n\nDeserti\nRožata · 5,50 €", F: "Ulica primjera 1 · 10000 Zagreb\n+385 1 234 5678 · www.restoran-primjer.hr", A: "Svaki dan 11–22", W: "www.restoran-primjer.hr", img: true, logo: true },
    aufkleber: { H: "Ručni rad", S: "iz Hrvatske", O: "", B: "", F: "www.primjer.hr", A: "", W: "www.primjer.hr", logo: true },
    rollups: { H: "Vaš partner za tisak i dizajn", S: "Osobno. Lokalno. Brzo.", O: "", B: "• Individualno savjetovanje\n• Dizajn po mjeri\n• Dostava diljem Hrvatske", F: "+385 91 123 4567\nwww.tvrtka-primjer.hr", A: "", W: "www.tvrtka-primjer.hr", img: true, logo: true },
  };
  // rumänischer Shop (Simon 17.12.2026): Beispieltexte auf Rumänisch
  if (typeof window !== "undefined" && window.PS_LANG === "ro") TXT = {
    visitenkarten: { H: "Ana Exemplu", S: "Proprietar · Designer grafic", O: "Studio Exemplu", B: "", F: "+40 721 123 456\ninfo" + String.fromCharCode(64) + "exemplu.ro\nwww.exemplu.ro", A: "Str. Exemplului 1 · 010011 București", W: "www.exemplu.ro", logo: true },
    flyer: { H: "Festivalul de vară", S: "Muzică · Gastronomie · Companie bună", O: "Sâmbătă, 12 iunie · de la ora 17:00", B: "Sărbătoriți vara alături de noi: muzică live, specialități locale și un program bogat pentru întreaga familie.", F: "Piața Centrală\nwww.asociatia-exemplu.ro", A: "Intrare liberă", W: "www.asociatia-exemplu.ro", img: true, logo: true },
    plakate: { H: "Concert în parc", S: "În aer liber · Live · Local", O: "Vineri, 18 iulie · ora 19:30", B: "Trei trupe, o seară sub cerul înstelat. Mâncare și băuturi la fața locului.", F: "Parcul Central\nBilete: www.cultura-exemplu.ro", A: "Bilete în avans: 60 lei", W: "www.cultura-exemplu.ro", img: true, logo: true },
    folder: { H: "Meniu", S: "Restaurantul Exemplu", O: "Local și de sezon", B: "Aperitive\nCiorbă de casă · 22 lei\nSalată de la piață · 35 lei\n\nFeluri principale\nSarmale cu mămăliguță · 45 lei\nȘnițel cu cartofi · 52 lei\n\nDeserturi\nPapanași cu smântână și dulceață · 28 lei", F: "Str. Exemplului 1 · 010011 București\n+40 21 123 45 67 · www.restaurant-exemplu.ro", A: "Zilnic 11–22", W: "www.restaurant-exemplu.ro", img: true, logo: true },
    aufkleber: { H: "Lucrat manual", S: "în România", O: "", B: "", F: "www.exemplu.ro", A: "", W: "www.exemplu.ro", logo: true },
    rollups: { H: "Partenerul dumneavoastră pentru tipar și design", S: "Personal. Local. Rapid.", O: "", B: "• Consultanță individuală\n• Design personalizat\n• Livrare în toată România", F: "+40 721 123 456\nwww.firma-exemplu.ro", A: "", W: "www.firma-exemplu.ro", img: true, logo: true },
  };
  // bulgarischer Shop (Simon 17.12.2026): Beispieltexte auf Bulgarisch
  if (typeof window !== "undefined" && window.PS_LANG === "bg") TXT = {
    visitenkarten: { H: "Анна Примерова", S: "Собственик · Графичен дизайнер", O: "Студио Пример", B: "", F: "+359 88 123 4567\ninfo" + String.fromCharCode(64) + "primer.bg\nwww.primer.bg", A: "ул. „Примерна“ 1 · 1000 София", W: "www.primer.bg", logo: true },
    flyer: { H: "Летен фестивал", S: "Музика · Кухня · Добра компания", O: "Събота, 12 юни · от 17:00 ч.", B: "Празнувайте лятото с нас: музика на живо, местни специалитети и богата програма за цялото семейство.", F: "Централен площад\nwww.sdruzhenie-primer.bg", A: "Вход свободен", W: "www.sdruzhenie-primer.bg", img: true, logo: true },
    plakate: { H: "Концерт в парка", S: "На открито · На живо · Местно", O: "Петък, 18 юли · 19:30 ч.", B: "Три групи, една вечер под звездите. Храна и напитки на място.", F: "Градската градина\nБилети: www.kultura-primer.bg", A: "Предварителна продажба 15 €", W: "www.kultura-primer.bg", img: true, logo: true },
    folder: { H: "Меню", S: "Ресторант „Пример“", O: "Местно и сезонно", B: "Предястия\nДомашна супа на деня · 3,50 €\nШопска салата · 5,90 €\n\nОсновни ястия\nКавърма в гювече · 11,90 €\nПилешка пържола с картофи · 10,50 €\n\nДесерти\nБаница с тиква · 4,50 €", F: "ул. „Примерна“ 1 · 1000 София\n+359 2 123 4567 · www.restorant-primer.bg", A: "Всеки ден 11–22 ч.", W: "www.restorant-primer.bg", img: true, logo: true },
    aufkleber: { H: "Ръчна изработка", S: "от България", O: "", B: "", F: "www.primer.bg", A: "", W: "www.primer.bg", logo: true },
    rollups: { H: "Вашият партньор за печат и дизайн", S: "Лично. Местно. Бързо.", O: "", B: "• Индивидуална консултация\n• Дизайн по поръчка\n• Доставка в цяла България", F: "+359 88 123 4567\nwww.firma-primer.bg", A: "", W: "www.firma-primer.bg", img: true, logo: true },
  };
  // griechischer Shop (17.12.2026): Beispieltexte auf Griechisch (fiktive Daten)
  if (typeof window !== "undefined" && window.PS_LANG === "el") TXT = {
    visitenkarten: { H: "Ελένη Παράδειγμα", S: "Διευθύνουσα σύμβουλος · Γραφίστρια", O: "Στούντιο Παράδειγμα", B: "", F: "+30 690 123 4567\ninfo" + String.fromCharCode(64) + "studio-paradeigma.gr\nwww.studio-paradeigma.gr", A: "Οδός Ερμού 1 · 105 63 Αθήνα", W: "www.studio-paradeigma.gr", logo: true },
    flyer: { H: "Καλοκαιρινή γιορτή", S: "Μουσική · Γεύσεις · Καλή παρέα", O: "Σάββατο 12 Ιουνίου · από τις 17:00", B: "Γιορτάστε μαζί μας το καλοκαίρι: ζωντανή μουσική, τοπικές λιχουδιές και πλούσιο πρόγραμμα για όλη την οικογένεια.", F: "Κεντρική πλατεία\nwww.syllogos-paradeigma.gr", A: "Είσοδος ελεύθερη", W: "www.syllogos-paradeigma.gr", img: true, logo: true },
    plakate: { H: "Συναυλία στο πάρκο", S: "Υπαίθρια · Ζωντανά · Τοπικά", O: "Παρασκευή 18 Ιουλίου · 19:30", B: "Τρία συγκροτήματα, μία βραδιά κάτω από τα αστέρια. Φαγητό και ποτό επί τόπου.", F: "Δημοτικό πάρκο\nΕισιτήρια: www.politismos-paradeigma.gr", A: "Προπώληση 15 €", W: "www.politismos-paradeigma.gr", img: true, logo: true },
    folder: { H: "Μενού", S: "Εστιατόριο Παράδειγμα", O: "Τοπικά και εποχικά", B: "Ορεκτικά\nΣπιτική σούπα ημέρας · 5,90 €\nΣαλάτα εποχής · 7,50 €\n\nΚυρίως πιάτα\nΜουσακάς σπιτικός · 14,90 €\nΜπριζόλα μοσχαρίσια στα κάρβουνα · 21,50 €\n\nΕπιδόρπια\nΣπιτικό γαλακτομπούρεκο με παγωτό βανίλια · 6,90 €", F: "Οδός Ερμού 1 · 105 63 Αθήνα\n+30 210 123 4567 · www.estiatorio-paradeigma.gr", A: "Καθημερινά 12:00–23:00", W: "www.estiatorio-paradeigma.gr", img: true, logo: true },
    aufkleber: { H: "Χειροποίητο", S: "στην Ελλάδα", O: "", B: "", F: "www.studio-paradeigma.gr", A: "", W: "www.studio-paradeigma.gr", logo: true },
    rollups: { H: "Ο συνεργάτης σας για εκτύπωση και σχεδιασμό", S: "Προσωπικά. Αξιόπιστα. Γρήγορα.", O: "", B: "• Προσωπική εξυπηρέτηση\n• Σχεδιασμός κατά παραγγελία\n• Παράδοση σε όλη την Ελλάδα", F: "+30 690 123 4567\nwww.etaireia-paradeigma.gr", A: "", W: "www.etaireia-paradeigma.gr", img: true, logo: true },
  };
  // lettischer Shop (17.12.2026): Beispieltexte auf Lettisch (fiktive Daten)
  if (typeof window !== "undefined" && window.PS_LANG === "lv") TXT = {
    visitenkarten: { H: "Līga Paraugs", S: "Valdes locekle · Grafiskā dizainere", O: "Studija Paraugs", B: "", F: "+371 21 234 567\ninfo" + String.fromCharCode(64) + "studija-paraugs.lv\nwww.studija-paraugs.lv", A: "Brīvības iela 1 · Rīga, LV-1010", W: "www.studija-paraugs.lv", logo: true },
    flyer: { H: "Vasaras svētki", S: "Mūzika · Gardumi · Laba kompānija", O: "Sestdien, 12. jūnijā · no plkst. 17.00", B: "Sagaidiet vasaru kopā ar mums: dzīvā mūzika, vietējie gardumi un daudzveidīga programma visai ģimenei.", F: "Centra laukums\nwww.biedriba-paraugs.lv", A: "Ieeja brīva", W: "www.biedriba-paraugs.lv", img: true, logo: true },
    plakate: { H: "Koncerts parkā", S: "Brīvdabā · Dzīvajā · Vietējie", O: "Piektdien, 18. jūlijā · plkst. 19.30", B: "Trīs grupas, viens vakars zem zvaigznēm. Ēdieni un dzērieni uz vietas.", F: "Pilsētas parks\nBiļetes: www.kultura-paraugs.lv", A: "Iepriekšpārdošanā 15 €", W: "www.kultura-paraugs.lv", img: true, logo: true },
    folder: { H: "Ēdienkarte", S: "Restorāns Paraugs", O: "Vietējais un sezonālais", B: "Uzkodas\nMājas dienas zupa · 5,90 €\nTirgus salāti · 7,50 €\n\nPamatēdieni\nPelēkie zirņi ar speķi · 14,90 €\nGrilēts liellopa steiks · 21,50 €\n\nDeserti\nMājas rupjmaizes kārtojums ar vaniļas saldējumu · 6,90 €", F: "Brīvības iela 1 · Rīga, LV-1010\n+371 67 123 456 · www.restorans-paraugs.lv", A: "Katru dienu 12.00–23.00", W: "www.restorans-paraugs.lv", img: true, logo: true },
    aufkleber: { H: "Roku darbs", S: "Latvijā", O: "", B: "", F: "www.studija-paraugs.lv", A: "", W: "www.studija-paraugs.lv", logo: true },
    rollups: { H: "Jūsu partneris drukā un dizainā", S: "Personiski. Uzticami. Ātri.", O: "", B: "• Personiska konsultācija\n• Individuāls dizains\n• Piegāde visā Latvijā", F: "+371 21 234 567\nwww.uznemums-paraugs.lv", A: "", W: "www.uznemums-paraugs.lv", img: true, logo: true },
  };
  // litauischer Shop (17.12.2026): Beispieltexte auf Litauisch (fiktive Daten)
  if (typeof window !== "undefined" && window.PS_LANG === "lt") TXT = {
    visitenkarten: { H: "Rūta Pavyzdytė", S: "Direktorė · Grafikos dizainerė", O: "Studija Pavyzdys", B: "", F: "+370 612 34567\ninfo" + String.fromCharCode(64) + "studija-pavyzdys.lt\nwww.studija-pavyzdys.lt", A: "Gedimino pr. 1 · LT-01103 Vilnius", W: "www.studija-pavyzdys.lt", logo: true },
    flyer: { H: "Vasaros šventė", S: "Muzika · Skanumynai · Gera kompanija", O: "Šeštadienį, birželio 12 d. · nuo 17 val.", B: "Švęskite vasarą kartu su mumis: gyva muzika, vietiniai skanėstai ir įvairi programa visai šeimai.", F: "Centrinė aikštė\nwww.bendruomene-pavyzdys.lt", A: "Įėjimas nemokamas", W: "www.bendruomene-pavyzdys.lt", img: true, logo: true },
    plakate: { H: "Koncertas parke", S: "Po atviru dangumi · Gyvai · Vietiniai", O: "Penktadienį, liepos 18 d. · 19.30 val.", B: "Trys grupės, vienas vakaras po žvaigždėmis. Maistas ir gėrimai vietoje.", F: "Miesto parkas\nBilietai: www.kultura-pavyzdys.lt", A: "Išankstinė prekyba 15 €", W: "www.kultura-pavyzdys.lt", img: true, logo: true },
    folder: { H: "Meniu", S: "Restoranas Pavyzdys", O: "Vietiniai ir sezoniniai patiekalai", B: "Užkandžiai\nNaminė dienos sriuba · 5,90 €\nTurgaus salotos · 7,50 €\n\nPagrindiniai patiekalai\nCepelinai su spirgučiais · 14,90 €\nJautienos kepsnys ant grotelių · 21,50 €\n\nDesertai\nNaminis šakotis su vanilės ledais · 6,90 €", F: "Gedimino pr. 1 · LT-01103 Vilnius\n+370 5 212 3456 · www.restoranas-pavyzdys.lt", A: "Kasdien 12–23 val.", W: "www.restoranas-pavyzdys.lt", img: true, logo: true },
    aufkleber: { H: "Rankų darbas", S: "Lietuvoje", O: "", B: "", F: "www.studija-pavyzdys.lt", A: "", W: "www.studija-pavyzdys.lt", logo: true },
    rollups: { H: "Jūsų partneris spaudai ir dizainui", S: "Asmeniškai. Patikimai. Greitai.", O: "", B: "• Asmeninė konsultacija\n• Individualus dizainas\n• Pristatymas visoje Lietuvoje", F: "+370 612 34567\nwww.imone-pavyzdys.lt", A: "", W: "www.imone-pavyzdys.lt", img: true, logo: true },
  };
  // englischer Shop (Irland, Malta, Zypern + Estland, Lettland, Litauen, Bulgarien, Kroatien, Slowenien, 17.12.2026): Beispieltexte auf Englisch (fiktive Daten)
  if (typeof window !== "undefined" && window.PS_LANG === "en") TXT = {
    visitenkarten: { H: "Aoife Example", S: "Managing Director · Graphic Designer", O: "Example Studio", B: "", F: "+353 1 234 5678\ninfo" + String.fromCharCode(64) + "example-studio.ie\nwww.example-studio.ie", A: "1 Main Street · Dublin D02 XY12", W: "www.example-studio.ie", logo: true },
    flyer: { H: "Summer Festival", S: "Music · Food · Good company", O: "Saturday 12 June · from 5 pm", B: "Celebrate the summer with us: live music, local specialities and a varied programme for the whole family.", F: "Village Square\nwww.example-club.ie", A: "Free admission", W: "www.example-club.ie", img: true, logo: true },
    plakate: { H: "Concert in the Park", S: "Open air · Live · Local", O: "Friday 18 July · 7.30 pm", B: "Three bands, one night under the stars. Food and drink on site.", F: "Town Park\nTickets: www.example-arts.ie", A: "Advance tickets €15", W: "www.example-arts.ie", img: true, logo: true },
    folder: { H: "Menu", S: "Example Restaurant", O: "Local and seasonal", B: "Starters\nHomemade soup of the day · €5.90\nMarket salad · €7.50\n\nMains\nSeafood chowder · €14.90\nChargrilled sirloin steak · €21.50\n\nDesserts\nHomemade apple tart with vanilla ice cream · €6.90", F: "1 Main Street · Dublin D02 XY12\n+353 1 234 5678 · www.example-restaurant.ie", A: "Open daily 12–11 pm", W: "www.example-restaurant.ie", img: true, logo: true },
    aufkleber: { H: "Handmade", S: "with care", O: "", B: "", F: "www.example-studio.ie", A: "", W: "www.example-studio.ie", logo: true },
    rollups: { H: "Your partner for print and design", S: "Personal. Reliable. Fast.", O: "", B: "• Personal advice\n• Bespoke design\n• Delivery included", F: "+353 1 234 5678\nwww.example-company.ie", A: "", W: "www.example-company.ie", img: true, logo: true },
  };

  // Grundgrößen (pt) bei Referenzmaß (kürzere Seite bzw. Paneelbreite in mm)
  var SIZE = { visitenkarten: [55, 13, 7.5, 7, 6.6], flyer: [148, 40, 15, 10.5, 9.5], plakate: [420, 118, 40, 26, 22], folder: [99, 26, 11, 8.6, 8], aufkleber: [50, 15, 8, 7, 6.5], rollups: [850, 150, 64, 54, 46] };
  var STYLES = {
    klar: { name: "Klar", bg: "#ffffff", fg: "#1d1d1f", mute: "#6e6e73", ac: "#0a84ff", ac2: "#5ac8fa", fh: "Montserrat", hb: true, fb: "Inter", lay: "left" },
    nacht: { name: "Nachtblau", bg: "#0a0a0f", fg: "#f5f5f7", mute: "#a1a1aa", ac: "#0a84ff", ac2: "#9d4eff", fh: "Poppins", hb: true, fb: "Inter", lay: "left", glow: true },
    elegant: { name: "Elegant", bg: "#f7f3ec", fg: "#2b2622", mute: "#7a6f64", ac: "#b08d57", ac2: "#d9c3a0", fh: "Playfair Display", hb: false, fb: "Lora", lay: "frame" },
    akzent: { name: "Akzentband", bg: "#ffffff", fg: "#1d1d1f", mute: "#6e6e73", ac: "#0a84ff", ac2: "#003a75", fh: "Raleway", hb: true, fb: "Open Sans", lay: "band" },
    bold: { name: "Plakativ", bg: "#ffe600", fg: "#111111", mute: "#3a3a3a", ac: "#111111", ac2: "#ffffff", fh: "Bebas Neue", hb: false, fb: "Montserrat", lay: "bold", upper: true },
    natur: { name: "Natur", bg: "#eef2e6", fg: "#26352a", mute: "#5d6b5f", ac: "#5c7f4f", ac2: "#c9d8b6", fh: "Lora", hb: true, fb: "Nunito", lay: "center", leaves: true },
    split: { name: "Bild & Text", bg: "#ffffff", fg: "#1d1d1f", mute: "#6e6e73", ac: "#ff6b35", ac2: "#ffd2bf", fh: "Oswald", hb: true, fb: "Lato", lay: "split", upper: true },
    kreise: { name: "Kreise", bg: "#101820", fg: "#ffffff", mute: "#b8c2cc", ac: "#ffb703", ac2: "#fb8500", fh: "Montserrat", hb: true, fb: "Nunito", lay: "center", circles: true },
    pastell: { name: "Pastell", bg: "#fdf1ec", fg: "#3b2f36", mute: "#8a7a80", ac: "#e07a8f", ac2: "#f6c9d0", fh: "Poppins", hb: true, fb: "Nunito", lay: "center", blobs: true },
    retro: { name: "Retro", bg: "#f4e9d8", fg: "#2d1e12", mute: "#6b5444", ac: "#d9541e", ac2: "#f2a541", fh: "Bebas Neue", hb: false, fb: "Lato", lay: "bold", upper: true, stripes: true },
    mono: { name: "Minimal", bg: "#ffffff", fg: "#000000", mute: "#5a5a5a", ac: "#000000", ac2: "#d9d9d9", fh: "Inter", hb: true, fb: "Inter", lay: "left" },
    business: { name: "Business", bg: "#ffffff", fg: "#0f2742", mute: "#5b6b7f", ac: "#0f2742", ac2: "#2fb3a0", fh: "Montserrat", hb: true, fb: "Open Sans", lay: "band" },
    neon: { name: "Neon", bg: "#0b0b1a", fg: "#ffffff", mute: "#b3b3d1", ac: "#ff2fb9", ac2: "#00e5ff", fh: "Poppins", hb: true, fb: "Inter", lay: "left", glow: true },
    terracotta: { name: "Terracotta", bg: "#f3e6da", fg: "#3a2a20", mute: "#7d6556", ac: "#c0583a", ac2: "#e9b49a", fh: "Playfair Display", hb: true, fb: "Lato", lay: "split" },
    ozean: { name: "Ozean", bg: "#eaf6fb", fg: "#0b3954", mute: "#4f6d7a", ac: "#087e8b", ac2: "#bfd7ea", fh: "Raleway", hb: true, fb: "Nunito", lay: "center", waves: true },
    kreide: { name: "Kreidetafel", bg: "#22262a", fg: "#f2efe6", mute: "#bdb8ab", ac: "#e8c468", ac2: "#8fb996", fh: "Bebas Neue", hb: false, fb: "Lora", lay: "frame", upper: true },
    festlich: { name: "Festlich", bg: "#5a0f1b", fg: "#fbf3e4", mute: "#e2cfae", ac: "#d4af37", ac2: "#8c1c2c", fh: "Playfair Display", hb: false, fb: "Lora", lay: "frame", dots: true },
    sport: { name: "Sportlich", bg: "#111111", fg: "#ffffff", mute: "#c7c7c7", ac: "#ff3b30", ac2: "#ffd60a", fh: "Oswald", hb: true, fb: "Inter", lay: "split", upper: true },
    frisch: { name: "Frisch", bg: "#ffffff", fg: "#1b1b1b", mute: "#5f6b62", ac: "#1f9d55", ac2: "#c7f5d3", fh: "Poppins", hb: true, fb: "Inter", lay: "left", blobs: true },
    handmade: { name: "Handgemacht", bg: "#e8dcc4", fg: "#3b3326", mute: "#6d624f", ac: "#6b8e23", ac2: "#cbbf9c", fh: "Pacifico", hb: false, fb: "Lora", lay: "center", leaves: true },
    editorial: { name: "Editorial", bg: "#fafafa", fg: "#141414", mute: "#6b6b6b", ac: "#e63946", ac2: "#f1faee", fh: "Merriweather", hb: true, fb: "Open Sans", lay: "band" },
    // Erweiterung 03.11.2026: neue Stile mit den zusätzlichen Schriften
    klassik: { name: "Klassisch", bg: "#fffdf8", fg: "#1f1b16", mute: "#6f665c", ac: "#8b1e3f", ac2: "#e9dccb", fh: "EB Garamond", hb: true, fb: "Source Sans 3", lay: "frame" },
    modern: { name: "Modern", bg: "#ffffff", fg: "#111827", mute: "#6b7280", ac: "#4f46e5", ac2: "#c7d2fe", fh: "DM Sans", hb: true, fb: "DM Sans", lay: "left" },
    vintage: { name: "Vintage", bg: "#f1e4c9", fg: "#3e2c1c", mute: "#6e5a44", ac: "#a3472f", ac2: "#d9b77e", fh: "Abril Fatface", hb: false, fb: "Libre Baskerville", lay: "center", stripes: true },
    hochzeit: { name: "Hochzeit", bg: "#fbf7f2", fg: "#4a3f35", mute: "#85776a", ac: "#c9a227", ac2: "#eadfcf", fh: "Great Vibes", hb: false, fb: "Cormorant Garamond", lay: "frame", dots: true },
    notiz: { name: "Handschrift", bg: "#fffdf3", fg: "#2c2c2c", mute: "#6a6a6a", ac: "#e76f51", ac2: "#f4a261", fh: "Caveat", hb: true, fb: "Work Sans", lay: "left", blobs: true },
    street: { name: "Street", bg: "#1b1b1b", fg: "#ffffff", mute: "#bdbdbd", ac: "#ff4d00", ac2: "#ffd400", fh: "Permanent Marker", hb: false, fb: "Barlow", lay: "bold" },
    markt: { name: "Marktstand", bg: "#fff4e0", fg: "#3b2a1a", mute: "#77624d", ac: "#2a9d8f", ac2: "#e9c46a", fh: "Amatic SC", hb: true, fb: "Josefin Sans", lay: "center", leaves: true },
    alpin: { name: "Alpin", bg: "#f4f7f5", fg: "#1e3a2f", mute: "#5b6f66", ac: "#2f6f4f", ac2: "#a7c4b5", fh: "Roboto Slab", hb: true, fb: "Rubik", lay: "band", waves: true },
    kunterbunt: { name: "Kunterbunt", bg: "#fffbea", fg: "#2d2a32", mute: "#6b6672", ac: "#ff595e", ac2: "#1982c4", fh: "Comfortaa", hb: true, fb: "Quicksand", lay: "center", circles: true, dots: true },
    impact: { name: "Impact", bg: "#e63946", fg: "#ffffff", mute: "#ffe3e5", ac: "#ffffff", ac2: "#1d3557", fh: "Anton", hb: false, fb: "Roboto", lay: "bold", upper: true },
    diner: { name: "Diner", bg: "#fdf0d5", fg: "#1d3557", mute: "#4d6280", ac: "#c1121f", ac2: "#669bbc", fh: "Lobster", hb: false, fb: "Work Sans", lay: "split" },
    tech: { name: "Tech", bg: "#0d1117", fg: "#e6edf3", mute: "#9aa4ae", ac: "#39d353", ac2: "#2f81f7", fh: "Righteous", hb: false, fb: "DM Sans", lay: "left", glow: true },
    kanzlei: { name: "Kanzlei", bg: "#ffffff", fg: "#1c2b39", mute: "#5d6b78", ac: "#8c6d3f", ac2: "#e8dfd0", fh: "Libre Baskerville", hb: true, fb: "Source Sans 3", lay: "band" },
    werkstatt: { name: "Werkstatt", bg: "#ececec", fg: "#222222", mute: "#5a5a5a", ac: "#f77f00", ac2: "#003049", fh: "Alfa Slab One", hb: false, fb: "Barlow", lay: "split", upper: true },
    verspielt: { name: "Verspielt", bg: "#fff8e1", fg: "#2b2b2b", mute: "#6d6d6d", ac: "#7b2ff7", ac2: "#ffcc00", fh: "Dancing Script", hb: true, fb: "Poppins", lay: "center", circles: true, dots: true },
    huelle: { name: "Gutscheinhülle (Stanzform)", bg: "#ffffff", fg: "#1d1d1f", mute: "#6e6e73", ac: "#0a84ff", ac2: "#5ac8fa", fh: "Montserrat", hb: true, fb: "Inter", lay: "left" },
  };
  /* Gutscheinhülle A4 mit Lasche, Einsteckschlitz und Kartenfach (Simon 10.12.2026, Vorbild Esszimmer-Hülle): Stanzform als EINE Thrucut-Form
     (Außenkontur + Schlitze als 1 mm schmale geschlossene Langlöcher – Print.com: „maximal eine komplexe Form“), Falzlinien als Creasing.
     Maße in mm ab Endformat-Ecke links oben. Geschlossen 210 × 102 mm; Klappe A faltet nach unten, Feld C nach oben (Lasche steckt in den Schlitz). */
  var HUELLE = { F1: 97.5, F2: 199.5, slitY: 211.6, slitL: 46, card: { cx: 144.8, cy: 251.4, w: 86.6, h: 55 }, cardIn: 12, slotW: 1 };
  function huelleGeo() {
    var f = function (v) { return Math.round(v * 1000) / 1000; }, d = "";
    var mv = function (x, y) { d += "M " + f(x) + " " + f(y) + " "; }, ln = function (x, y) { d += "L " + f(x) + " " + f(y) + " "; }, cv = function (a, b, c) { d += "C " + [a[0], a[1], b[0], b[1], c[0], c[1]].map(f).join(" ") + " "; };
    var pts = [[0, 10.5], [80.6, 10.5], [86.8, 1], [123.2, 1], [129.4, 10.5], [210, 10.5], [210, 297], [0, 297]], rad = [0, 2, 1.5, 1.5, 2, 0, 0, 0], first = true;
    pts.forEach(function (p, i) { var a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], r = rad[i];
      if (!r) { if (first) mv(p[0], p[1]); else ln(p[0], p[1]); first = false; return; }
      var la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), p1 = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], p2 = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r];
      if (first) mv(p1[0], p1[1]); else ln(p1[0], p1[1]); first = false;
      cv([p1[0] + (p[0] - p1[0]) * 0.552, p1[1] + (p[1] - p1[1]) * 0.552], [p2[0] + (p[0] - p2[0]) * 0.552, p2[1] + (p[1] - p2[1]) * 0.552], p2); });
    d += "Z ";
    var slot = function (c, dir, L) { var n = Math.hypot(dir[0], dir[1]), ux = dir[0] / n, uy = dir[1] / n, nx = -uy, ny = ux, r = HUELLE.slotW / 2, h = L / 2 - r, k = 0.552 * r;
      var a = [c[0] - ux * h, c[1] - uy * h], b = [c[0] + ux * h, c[1] + uy * h];
      mv(a[0] + nx * r, a[1] + ny * r); ln(b[0] + nx * r, b[1] + ny * r);
      cv([b[0] + nx * r + ux * k, b[1] + ny * r + uy * k], [b[0] + ux * r + nx * k, b[1] + uy * r + ny * k], [b[0] + ux * r, b[1] + uy * r]);
      cv([b[0] + ux * r - nx * k, b[1] + uy * r - ny * k], [b[0] - nx * r + ux * k, b[1] - ny * r + uy * k], [b[0] - nx * r, b[1] - ny * r]);
      ln(a[0] - nx * r, a[1] - ny * r);
      cv([a[0] - nx * r - ux * k, a[1] - ny * r - uy * k], [a[0] - ux * r - nx * k, a[1] - uy * r - ny * k], [a[0] - ux * r, a[1] - uy * r]);
      cv([a[0] - ux * r + nx * k, a[1] - uy * r + ny * k], [a[0] + nx * r - ux * k, a[1] + ny * r - uy * k], [a[0] + nx * r, a[1] + ny * r]); d += "Z "; };
    var C = HUELLE.card, a = HUELLE.cardIn, x1 = C.cx - C.w / 2, x2 = C.cx + C.w / 2, y1 = C.cy - C.h / 2, y2 = C.cy + C.h / 2, L = a * Math.SQRT2 + 7;
    slot([105, HUELLE.slitY], [1, 0], HUELLE.slitL);
    slot([x2 - a / 2, y1 + a / 2], [1, 1], L); slot([x1 + a / 2, y2 - a / 2], [1, 1], L);
    return { cut: d.trim(), crease: "M -3 " + HUELLE.F1 + " L 213 " + HUELLE.F1 + " M -3 " + HUELLE.F2 + " L 213 " + HUELLE.F2, card: { x: x1, y: y1, w: C.w, h: C.h } };
  }
  function huellePages(st, ctx) {
    var g = huelleGeo(), F1 = HUELLE.F1, F2 = HUELLE.F2, ph = function (x, y, w, h, label, rot) { var e = { t: "img", x: x, y: y, w: w, h: h, label: label }; if (rot) { e.rot = 180; e.x = x + w; e.y = y + h; } return e; };
    var out = [ { t: "bg", fill: st.bg }, { t: "spot", spot: "Thrucut", d: g.cut, name: "Stanzform (fest)" }, { t: "spot", spot: "Creasing", d: g.crease, name: "Falzlinien (fest)" },
      ph(25, 22, 160, 62, "Klappe (Kopf)", true),
      ph(12, F1 + 8, 186, F2 - F1 - 16, "Rückseite"),
      ph(8, F2 + 18, 86, 70, "Für / Von", true),
      ph(g.card.x, g.card.y, g.card.w, g.card.h, "Kartenfach", true) ];
    var inn = [ { t: "bg", fill: st.bg }, ph(10, 16, 190, F1 - 24, "Innen oben"), ph(10, F1 + 6, 190, F2 - F1 - 12, "Innen Mitte"), ph(10, F2 + 6, 190, 297 - F2 - 14, "Innen unten") ];
    return ctx.sides > 1 ? [out, inn] : [out];
  }
  // dunkler Hintergrund? (für Logo-/QR-Farbe und Rückseiten)
  function dk(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "")); if (!m) return false; var n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, bl = n & 255; return (0.299 * r + 0.587 * g + 0.114 * bl) < 110; }
  var PER = {
    visitenkarten: ["klar", "nacht", "elegant", "akzent", "bold", "natur", "kreise", "mono", "business", "neon", "pastell", "kreide", "festlich", "frisch", "handmade", "editorial", "verspielt", "ozean", "retro", "klassik", "modern", "kanzlei", "hochzeit", "notiz", "alpin", "tech", "street", "vintage", "werkstatt"],
    flyer: ["klar", "split", "nacht", "bold", "elegant", "natur", "retro", "terracotta", "sport", "neon", "pastell", "business", "kreide", "festlich", "ozean", "frisch", "handmade", "editorial", "verspielt", "kreise", "modern", "vintage", "street", "markt", "alpin", "kunterbunt", "impact", "diner", "tech", "klassik", "hochzeit", "werkstatt"],
    plakate: ["bold", "split", "nacht", "klar", "elegant", "kreise", "retro", "sport", "neon", "terracotta", "kreide", "festlich", "pastell", "ozean", "editorial", "verspielt", "mono", "impact", "street", "vintage", "modern", "markt", "diner", "tech", "alpin", "kunterbunt", "werkstatt", "hochzeit"],
    folder: ["klar", "nacht", "natur", "elegant", "akzent", "kreise", "business", "kreide", "festlich", "terracotta", "ozean", "pastell", "mono", "editorial", "klassik", "modern", "kanzlei", "alpin", "markt", "diner", "vintage", "hochzeit"],
    aufkleber: ["klar", "nacht", "bold", "natur", "elegant", "kreise", "retro", "neon", "pastell", "handmade", "verspielt", "festlich", "frisch", "sport", "street", "vintage", "markt", "kunterbunt", "impact", "diner", "tech", "notiz", "modern"],
    rollups: ["klar", "split", "nacht", "bold", "akzent", "natur", "business", "sport", "neon", "terracotta", "ozean", "editorial", "frisch", "mono", "modern", "impact", "alpin", "tech", "kanzlei", "street", "werkstatt"],
    gutscheinhuelle: ["huelle"],
  };
  var ALIAS = { postcards: "flyer", karten: "flyer", "postcards-with-envelopes": "flyer", "pvc-banner": "plakate", "mesh-banner": "plakate", bauzaun: "plakate", "garden-poster": "plakate", "framed-posters": "plakate", "plano-printsheets": "plakate" };
  function upper(st, s) { return st.upper ? String(s).toUpperCase() : s; }
  // grobe Höhe eines Textblocks (mm) – für das Stapeln der Elemente
  function textH(text, pt, w, lh, font) {
    var mmPt = 0.3528, cw = pt * mmPt * (/Bebas|Oswald|Anton|Amatic/.test(font) ? 0.42 : /Abril|Alfa|Lobster|Righteous|Permanent/.test(font) ? 0.6 : 0.54), per = Math.max(1, Math.floor(w / cw)), n = 0;
    String(text).split("\n").forEach(function (l) { n += Math.max(1, Math.ceil(l.length / per)); });
    return n * pt * mmPt * (lh || 1.16);
  }
  function T(x, y, w, text, pt, o) { o = o || {}; return { t: "text", x: x, y: y, w: w, text: text, size: pt, font: o.font, bold: !!o.bold, italic: !!o.italic, color: o.color, align: o.align || "left", ls: o.ls || 0, lh: o.lh || 1.16, role: o.role || "" }; }

  function build(id, ctx) {
    var st = STYLES[id] || STYLES.klar, k = ctx.product, folded = !!(ctx.cells && ctx.cells[0] && ctx.cells[0].length > 1), fk = folded && !TXT[k] && !ALIAS[k] ? "folder" : k, tx = TXT[fk] || TXT.flyer, sz = SIZE[fk] || SIZE.flyer;
    if (ctx.noImg && tx.img) tx = Object.assign({}, tx, { img: false });   // KI-Vorschlag ohne eigenes Foto: kein leerer Bildrahmen
    if (ctx.texts) { tx = Object.assign({}, tx); Object.keys(ctx.texts).forEach(function (x) { if (typeof ctx.texts[x] === "string" && "HSOBFAW".indexOf(x) > -1 && x.length === 1) tx[x] = ctx.texts[x]; }); }
    if (ctx.pal) { st = Object.assign({}, st); ["bg", "fg", "mute", "ac", "ac2"].forEach(function (x) { if (/^#[0-9a-f]{6}$/i.test(ctx.pal[x] || "")) st[x] = ctx.pal[x]; }); if (ctx.pal.fh) st.fh = ctx.pal.fh; if (ctx.pal.fb) st.fb = ctx.pal.fb; }
    if (k === "gutscheinhuelle") return huellePages(STYLES[id] || STYLES.huelle, ctx);
    var pages = [];
    /* gefalzt (egal welches Produkt: Folder, Klappkarten, Menükarten, Pläne, gefalzte Visitenkarten): Inhalte je Feld nach seiner Rolle – sonst läuft die Vorlage über die Falz */
    for (var side = 0; side < ctx.sides; side++) pages.push(folded ? foldPage(st, tx, sz, ctx, side) : k === "folder" ? folderPage(st, tx, sz, ctx, side) : page(st, tx, sz, ctx, side));
    return pages;
  }
  function deco(st, w, h, b, els, strong) {
    var m = Math.min(w, h);
    if (st.glow) { els.push({ t: "circle", cx: w * 0.92, cy: h * 0.05, r: m * 0.55, fill: st.ac, opacity: strong ? 0.35 : 0.22 }); els.push({ t: "circle", cx: w * 0.05, cy: h * 1.02, r: m * 0.42, fill: st.ac2, opacity: 0.22 }); }
    if (st.circles) { els.push({ t: "circle", cx: w * 0.98, cy: h * 0.02, r: m * 0.42, fill: st.ac, opacity: 0.95 }); els.push({ t: "circle", cx: w * 0.86, cy: h * 0.2, r: m * 0.2, fill: st.ac2, opacity: 0.9 }); els.push({ t: "circle", cx: -m * 0.05, cy: h * 1.0, r: m * 0.3, fill: st.ac2, opacity: 0.55 }); }
    if (st.blobs) { els.push({ t: "circle", cx: w * 0.95, cy: h * 0.08, r: m * 0.3, fill: st.ac2, opacity: 0.75 }); els.push({ t: "circle", cx: w * 0.06, cy: h * 0.96, r: m * 0.24, fill: st.ac2, opacity: 0.55 }); els.push({ t: "circle", cx: w * 0.82, cy: h * 0.2, r: m * 0.07, fill: st.ac, opacity: 0.5 }); }
    if (st.waves) { els.push({ t: "circle", cx: w * 0.2, cy: h * 1.18, r: m * 0.55, fill: st.ac2, opacity: 0.9 }); els.push({ t: "circle", cx: w * 0.85, cy: h * 1.22, r: m * 0.6, fill: st.ac, opacity: 0.22 }); }
    if (st.dots) { var ds = m * 0.022, gp = m * 0.06; for (var di = 0; di < 4; di++) for (var dj = 0; dj < 4; dj++) els.push({ t: "circle", cx: w - gp * (1.2 + di), cy: gp * (1.2 + dj), r: ds, fill: st.ac, opacity: 0.55 }); }
    if (st.stripes) { [0, 1, 2].forEach(function (i) { els.push({ t: "rect", x: -b, y: h * 0.06 + i * m * 0.035, w: w * 0.18 + b, h: m * 0.018, fill: i === 1 ? st.ac2 : st.ac }); }); }
    if (st.leaves) { els.push({ t: "circle", cx: w * 1.0, cy: h * 1.0, r: m * 0.5, fill: st.ac2, opacity: 0.9 }); els.push({ t: "circle", cx: w * 0.9, cy: h * 1.05, r: m * 0.28, fill: st.ac, opacity: 0.35 }); }
  }
  function page(st, tx, sz, ctx, side) {
    var w = ctx.w, h = ctx.h, b = ctx.bleed, land = w > h * 1.05, mn = Math.min(w, h), f = mn / sz[0];
    var m = Math.max(ctx.safe + mn * 0.02, mn * 0.08), cw = w - 2 * m;
    var pH = sz[1] * f, pS = sz[2] * f, pB = sz[3] * f, pF = sz[4] * f;
    var card = ctx.product === "visitenkarten" || ctx.product === "aufkleber";
    var els = [{ t: "bg", fill: st.bg }];
    var H = upper(st, tx.H), fh = st.fh, fb = st.fb;
    if (ctx.product === "aufkleber" && ctx.round) { // runder Aufkleber: alles zentriert
      deco(st, w, h, b, els);
      els.push({ t: "circle", cx: w / 2, cy: h / 2, r: mn / 2 - m * 0.55, fill: "", stroke: st.ac, sw: mn * 0.012 });
      if (tx.logo) els.push({ t: "img", x: w / 2 - mn * 0.15, y: h * 0.18, w: mn * 0.3, h: mn * 0.18, label: "Logo" });
      els.push(T(m, h * 0.42, cw, H, pH, { font: fh, bold: st.hb, color: st.fg, align: "center" }));
      els.push(T(m, h * 0.42 + pH * 0.3528 * 1.25, cw, tx.S, pS, { font: fb, italic: true, color: st.mute, align: "center" }));
      els.push(T(m, h * 0.76, cw, tx.W, pF, { font: fb, color: st.ac, align: "center" }));
      return els;
    }
    if (side === 1) return backPage(st, tx, sz, ctx, els, m, cw, pH, pS, pB, pF);
    if (st.lay === "band") {
      if (land) { var bw = w * 0.36; els.push({ t: "rect", x: -b, y: -b, w: bw + b, h: h + 2 * b, fill: st.ac }); els.push({ t: "rect", x: bw, y: -b, w: mn * 0.012, h: h + 2 * b, fill: st.ac2 });
        var tw = bw - m * 1.4, y0 = m;
        if (tx.logo) { els.push({ t: "img", x: m, y: y0, w: tw * 0.7, h: mn * 0.18, label: "Logo", dark: true }); }
        els.push(T(m, h - m - textH(tx.S, pS * 0.9, tw, 1.2, fb) - textH(H, pH * 0.8, tw, 1.1, fh), tw, H, pH * 0.8, { font: fh, bold: st.hb, color: "#ffffff", lh: 1.1 }));
        els.push(T(m, h - m - textH(tx.S, pS * 0.9, tw, 1.2, fb), tw, tx.S, pS * 0.9, { font: fb, color: "#e6f0ff", lh: 1.2 }));
        var x2 = bw + m, w2 = w - x2 - m, y = m;
        if (!card && tx.img) { els.push({ t: "img", x: x2, y: y, w: w2, h: h * 0.38, label: "Bild" }); y += h * 0.38 + m * 0.6; }
        if (tx.O) { els.push(T(x2, y, w2, tx.O, pS, { font: fh, bold: true, color: st.fg })); y += textH(tx.O, pS, w2, 1.16, fh) + m * 0.35; }
        if (tx.B) { els.push(T(x2, y, w2, tx.B, pB, { font: fb, color: st.mute, lh: 1.35 })); }
        els.push(T(x2, h - m - textH(tx.F, pF, w2, 1.4, fb), w2, tx.F, pF, { font: fb, color: st.fg, lh: 1.4 }));
      } else { var bh = h * 0.4; els.push({ t: "rect", x: -b, y: -b, w: w + 2 * b, h: bh + b, fill: st.ac }); els.push({ t: "rect", x: -b, y: bh, w: w + 2 * b, h: mn * 0.012, fill: st.ac2 });
        if (tx.logo) els.push({ t: "img", x: m, y: m, w: cw * 0.35, h: bh * 0.22, label: "Logo", dark: true });
        var hh = textH(H, pH, cw, 1.05, fh), shh = textH(tx.S, pS, cw, 1.2, fb);
        els.push(T(m, bh - m * 0.6 - shh - hh, cw, H, pH, { font: fh, bold: st.hb, color: "#ffffff", lh: 1.05 }));
        els.push(T(m, bh - m * 0.6 - shh, cw, tx.S, pS, { font: fb, color: "#e6f0ff", lh: 1.2 }));
        var yy = bh + m;
        if (!card && tx.img) { els.push({ t: "img", x: m, y: yy, w: cw, h: h * 0.22, label: "Bild" }); yy += h * 0.22 + m * 0.6; }
        if (tx.O) { els.push(T(m, yy, cw, tx.O, pS, { font: fh, bold: true, color: st.fg })); yy += textH(tx.O, pS, cw, 1.16, fh) + m * 0.4; }
        if (tx.B) els.push(T(m, yy, cw, tx.B, pB, { font: fb, color: st.mute, lh: 1.35 }));
        els.push(T(m, h - m - textH(tx.F, pF, cw, 1.4, fb), cw, tx.F, pF, { font: fb, color: st.fg, lh: 1.4 }));
      }
      return els;
    }
    if (st.lay === "split" && tx.img) {
      if (land) { els.push({ t: "img", x: -b, y: -b, w: w * 0.48 + b, h: h + 2 * b, label: "Bild" }); var xs = w * 0.48 + m, ws = w - xs - m, ys = m;
        els.push({ t: "rect", x: xs, y: ys, w: mn * 0.12, h: mn * 0.02, fill: st.ac }); ys += mn * 0.06;
        els.push(T(xs, ys, ws, H, pH * 0.85, { font: fh, bold: st.hb, color: st.fg, lh: 1.02 })); ys += textH(H, pH * 0.85, ws, 1.02, fh) + m * 0.3;
        els.push(T(xs, ys, ws, tx.S, pS, { font: fb, color: st.ac, lh: 1.2 })); ys += textH(tx.S, pS, ws, 1.2, fb) + m * 0.5;
        if (tx.B) els.push(T(xs, ys, ws, tx.B, pB, { font: fb, color: st.mute, lh: 1.35 }));
        els.push(T(xs, h - m - textH(tx.O + "\n" + tx.F, pF, ws, 1.4, fb), ws, tx.O + "\n" + tx.F, pF, { font: fb, color: st.fg, lh: 1.4 }));
      } else { var ih = h * 0.46; els.push({ t: "img", x: -b, y: -b, w: w + 2 * b, h: ih + b, label: "Bild" });
        els.push({ t: "rect", x: m, y: ih - pS * 0.3528 * 1.6, w: Math.min(cw, textH(tx.A || tx.S, pS, 999, 1, fb) ? cw * 0.55 : cw), h: pS * 0.3528 * 2.2, fill: st.ac });
        els.push(T(m + mn * 0.02, ih - pS * 0.3528 * 1.25, cw * 0.55, upper(st, tx.A || tx.S), pS, { font: fh, bold: st.hb, color: "#ffffff", ls: 60 }));
        var y2 = ih + m * 0.9;
        els.push(T(m, y2, cw, H, pH, { font: fh, bold: st.hb, color: st.fg, lh: 1.0 })); y2 += textH(H, pH, cw, 1.0, fh) + m * 0.35;
        if (tx.O) { els.push(T(m, y2, cw, tx.O, pS, { font: fb, bold: true, color: st.ac })); y2 += textH(tx.O, pS, cw, 1.16, fb) + m * 0.35; }
        if (tx.B) els.push(T(m, y2, cw, tx.B, pB, { font: fb, color: st.mute, lh: 1.35 }));
        els.push(T(m, h - m - textH(tx.F, pF, cw, 1.4, fb), cw, tx.F, pF, { font: fb, color: st.fg, lh: 1.4 }));
      }
      return els;
    }
    if (st.lay === "bold") {
      var bh2 = textH(H, pH * 1.35, cw, 0.92, fh);
      els.push({ t: "rect", x: -b, y: h - m - pF * 0.3528 * 5.2, w: w + 2 * b, h: pF * 0.3528 * 5.2 + m + b, fill: st.ac });
      var yb = m;
      if (tx.logo && !card) { els.push({ t: "img", x: w - m - mn * 0.22, y: m, w: mn * 0.22, h: mn * 0.12, label: "Logo" }); }
      if (tx.O) { els.push(T(m, yb, cw * 0.7, upper(st, tx.O), pS, { font: fb, bold: true, color: st.fg, ls: 40 })); yb += textH(tx.O, pS, cw * 0.7, 1.2, fb) + m * 0.4; }
      els.push(T(m, yb, cw, H, pH * 1.35, { font: fh, color: st.fg, lh: 0.92 })); yb += bh2 + m * 0.4;
      els.push(T(m, yb, cw, tx.S, pS, { font: fb, bold: true, color: st.fg, lh: 1.2 })); yb += textH(tx.S, pS, cw, 1.2, fb) + m * 0.5;
      if (!card && tx.img && h - yb - m - pF * 0.3528 * 6 > h * 0.18) els.push({ t: "img", x: m, y: yb, w: cw, h: h - yb - m * 1.6 - pF * 0.3528 * 5.2, label: "Bild" });
      else if (tx.B && !card) els.push(T(m, yb, cw, tx.B, pB, { font: fb, color: st.mute, lh: 1.35 }));
      els.push(T(m, h - m - pF * 0.3528 * 3.6, cw, (card ? tx.F.split("\n").slice(0, 2).join("   ") : tx.F.replace(/\n/g, "   ")), pF, { font: fb, bold: true, color: st.ac2, lh: 1.3 }));
      return els;
    }
    if (st.lay === "center" || st.lay === "frame") {
      deco(st, w, h, b, els);
      if (st.lay === "frame") els.push({ t: "rect", x: m * 0.6, y: m * 0.6, w: w - m * 1.2, h: h - m * 1.2, fill: "", stroke: st.ac, sw: Math.max(0.25, mn * 0.006) });
      var items = [];
      if (tx.logo) items.push({ img: true, h: card ? mn * 0.16 : mn * 0.12 });
      if (tx.O && !card) items.push({ text: upper(st, tx.O), pt: pS * 0.85, font: fb, bold: true, color: st.ac, ls: 120 });
      items.push({ text: H, pt: pH, font: fh, bold: st.hb, color: st.fg, lh: 1.05 });
      items.push({ rule: true, h: mn * 0.04 });
      items.push({ text: tx.S, pt: pS, font: st.lay === "frame" ? fh : fb, italic: st.lay === "frame", color: st.mute, lh: 1.2 });
      if (!card && tx.img) items.push({ img: true, ph: true, h: h * 0.24 });
      if (!card && tx.B) items.push({ text: tx.B, pt: pB, font: fb, color: st.fg, lh: 1.35, w: cw * 0.86 });
      var gap = mn * (card ? 0.035 : 0.03), tot = 0;
      items.forEach(function (it) { it.hh = it.text != null ? textH(it.text, it.pt, it.w || cw, it.lh || 1.16, it.font) : it.h; tot += it.hh + gap; });
      var fH = textH(tx.F, pF, cw, 1.4, fb), avail = h - 2 * m - fH - gap, yc = m + Math.max(0, (avail - tot) / (card ? 2 : 3));
      items.forEach(function (it) {
        var ww = it.w || cw, xx = (w - ww) / 2;
        if (it.img) els.push({ t: "img", x: it.ph ? m : w / 2 - (it.ph ? cw : mn * 0.3) / 2, y: yc, w: it.ph ? cw : mn * 0.3, h: it.hh, label: it.ph ? "Bild" : "Logo", dark: dk(st.bg) });
        else if (it.rule) els.push({ t: "rect", x: w / 2 - mn * 0.06, y: yc + it.hh * 0.4, w: mn * 0.12, h: Math.max(0.3, mn * 0.008), fill: st.ac });
        else els.push(T(xx, yc, ww, it.text, it.pt, { font: it.font, bold: it.bold, italic: it.italic, color: it.color, align: "center", lh: it.lh, ls: it.ls }));
        yc += it.hh + gap;
      });
      els.push(T(m, h - m - fH, cw, card ? tx.F.split("\n").join("  ·  ") : tx.F, card ? pF * 0.95 : pF, { font: fb, color: st.lay === "frame" ? st.fg : st.mute, align: "center", lh: 1.4 }));
      return els;
    }
    // „left“
    deco(st, w, h, b, els, true);
    var yl = m, isDark = dk(st.bg);
    if (tx.logo) els.push({ t: "img", x: w - m - (card ? mn * 0.26 : mn * 0.22), y: m, w: card ? mn * 0.26 : mn * 0.22, h: card ? mn * 0.16 : mn * 0.12, label: "Logo", dark: isDark });
    if (card) {
      var nh = textH(H, pH, cw * 0.7, 1.1, fh);
      yl = h * 0.36;
      els.push(T(m, yl, cw * 0.75, H, pH, { font: fh, bold: st.hb, color: st.fg, lh: 1.1 })); yl += nh + mn * 0.015;
      els.push(T(m, yl, cw * 0.75, tx.S, pS, { font: fb, color: st.ac, lh: 1.2 }));
      els.push({ t: "rect", x: m, y: yl - mn * 0.02 - nh - mn * 0.05, w: mn * 0.1, h: Math.max(0.35, mn * 0.012), fill: st.ac });
      els.push(T(m, h - m - textH(tx.F, pF, cw, 1.4, fb), cw, tx.F, pF, { font: fb, color: st.mute, lh: 1.4 }));
      return els;
    }
    if (tx.O) { els.push(T(m, yl, cw * 0.7, upper(st, tx.O), pS * 0.85, { font: fb, bold: true, color: st.ac, ls: 80 })); yl += textH(tx.O, pS * 0.85, cw * 0.7, 1.16, fb) + m * 0.5; }
    var hw = tx.logo ? cw * 0.72 : cw, typo = tx.img === false, pHl = typo ? pH * 1.25 : pH;   // Platz für das Logo rechts oben; ohne Foto größere Überschrift
    els.push(T(m, yl, hw, H, pHl, { font: fh, bold: st.hb, color: st.fg, lh: 1.02 })); yl += textH(H, pHl, hw, 1.02, fh) + m * 0.25;
    els.push({ t: "rect", x: m, y: yl, w: mn * 0.12, h: Math.max(0.5, mn * 0.01), fill: st.ac }); yl += m * 0.45;
    els.push(T(m, yl, cw, tx.S, pS, { font: fb, color: st.mute, lh: 1.2 })); yl += textH(tx.S, pS, cw, 1.2, fb) + m * 0.6;
    var fH2 = textH(tx.F, pF, cw, 1.4, fb), badge = tx.A && ctx.product !== "rollups", r = Math.min(w, h) * 0.13, bw = badge ? cw - 2 * r - m * 0.5 : cw;   // Fließtext neben dem Störer, nie darunter
    if (tx.img) { var ih2 = Math.max(h * 0.12, (h - m - fH2 - m * 0.8) - yl - (tx.B ? textH(tx.B, pB, bw, 1.35, fb) + m * 0.6 : 0)); els.push({ t: "img", x: m, y: yl, w: cw, h: ih2, label: "Bild" }); yl += ih2 + m * 0.6; }
    if (typo) {   // Typo-Layout: Infos nach unten, dazwischen ruhiges Kreis-Dekor in den Stilfarben (kein Bildrahmen)
      var yB = Math.max(yl, h - m - fH2 - m * 0.9 - (tx.B ? textH(tx.B, pB, bw, 1.35, fb) : 0)), gp = yB - yl;
      if (gp > h * 0.16) { var R = Math.min(gp * 0.42, cw * 0.32), cx = w - m - R * 0.8, cy = yl + gp / 2;
        els.splice(1, 0, { t: "circle", cx: cx, cy: cy, r: R, fill: st.ac2, opacity: 0.55 }, { t: "circle", cx: cx - R * 0.75, cy: cy + R * 0.55, r: R * 0.32, fill: st.ac, opacity: 0.9 }); }
      yl = yB;
    }
    if (tx.B) els.push(T(m, yl, bw, tx.B, pB, { font: fb, color: st.fg, lh: 1.35 }));
    els.push(T(m, h - m - fH2, cw, tx.F, pF, { font: fb, color: st.mute, lh: 1.4 }));
    if (badge) { var by = tx.img ? yl - m * 0.6 : h - m - fH2 - r * 1.3; els.push({ t: "circle", cx: w - m - r * 0.9, cy: by, r: r, fill: st.ac }); els.push(T(w - m - r * 1.9, by - pS * 0.3528 * 0.7, 2 * r, tx.A, pS * 0.8, { font: fh, bold: true, color: "#ffffff", align: "center", lh: 1.1 })); }
    return els;
  }
  function backPage(st, tx, sz, ctx, els, m, cw, pH, pS, pB, pF) {
    var w = ctx.w, h = ctx.h, b = ctx.bleed, mn = Math.min(w, h), fb = st.fb, card = ctx.product === "visitenkarten";
    var dark = st.lay === "bold" ? st.ac : (!dk(st.bg) ? st.ac : st.bg);
    if (card) {
      els[0] = { t: "bg", fill: dark };
      deco(st, w, h, b, els);
      els.push({ t: "img", x: w / 2 - mn * 0.22, y: h / 2 - mn * 0.2, w: mn * 0.44, h: mn * 0.26, label: "Logo", dark: true });
      els.push(T(m, h / 2 + mn * 0.12, cw, tx.W, pF * 1.05, { font: fb, color: st.lay === "bold" ? st.ac2 : "#ffffff", align: "center", ls: 60 }));
      return els;
    }
    deco(st, w, h, b, els);
    var y = m;
    els.push(T(m, y, cw, upper(st, tx.H), pS * 1.4, { font: st.fh, bold: st.hb, color: st.fg })); y += textH(tx.H, pS * 1.4, cw, 1.16, st.fh) + m * 0.5;
    if (tx.B) { els.push(T(m, y, cw, tx.B, pB, { font: fb, color: st.fg, lh: 1.4 })); y += textH(tx.B, pB, cw, 1.4, fb) + m * 0.6; }
    if (tx.O) { els.push(T(m, y, cw, tx.O, pS * 0.9, { font: fb, bold: true, color: st.ac })); }
    var q = Math.max(15, mn * 0.2);
    els.push({ t: "qr", x: w - m - q, y: h - m - q, s: q, data: "https://" + tx.W.replace(/^https?:\/\//, ""), color: dk(st.bg) ? "#ffffff" : "#000000" });
    els.push(T(m, h - m - textH(tx.F, pF, cw - q - m, 1.4, fb), cw - q - m, tx.F, pF, { font: fb, color: st.mute, lh: 1.4 }));
    return els;
  }
  /* Gefalzte Drucksachen nach Feldern (Simon 20.11.2026: alle Falzarten richtig – auch Kreuzfalz, Falz oben, Zickzack, Pläne):
     ctx.cells[seite] = Felder des offenen Bogens mit Rolle (t: Titel/Rückseite/Innen …) und Drehung (r = 180 → auf dem Kopf). Titel-Feld: Bild, Überschrift, Logo;
     Rückseiten-Feld: Adresse, Text, QR (liegt je nach Falzart außen ODER innen); Innenfelder: Textspalten; Plakat-/Planseite: ein großes Bild über den Bogen.
     Gedrehte Felder: Elemente werden im Feld gespiegelt gesetzt und um 180° gedreht (x/y = Ankerpunkt nach der Drehung). */
  function foldPage(st, tx, sz, ctx, side) {
    var cells = (ctx.cells && ctx.cells[side]) || [], W = ctx.w, H = ctx.h, b = ctx.bleed, els = [{ t: "bg", fill: st.bg }], fb = st.fb, fh = st.fh, Hd = upper(st, tx.H);
    var mw = Math.min.apply(null, cells.map(function (c) { return c.x1 - c.x0; })), mh = Math.min.apply(null, cells.map(function (c) { return c.y1 - c.y0; })), f = Math.min(mw, mh) / sz[0];
    var m = Math.max(ctx.safe + 2, Math.min(mw, mh) * 0.09), pH = sz[1] * f, pS = sz[2] * f, pB = sz[3] * f, pF = sz[4] * f, parts = String(tx.B || "").split("\n\n"), pi = 0, firstOut = true, light = st.lay === "band";
    var poster = cells.length && cells.every(function (c) { return /^(Plan|Plakat)/.test(c.t) || /^Rückseite/.test(c.t); }) && cells.some(function (c) { return /^(Plan|Plakat)/.test(c.t); });
    if (poster) { els.push({ t: "img", x: m, y: m, w: W - 2 * m, h: H - 2 * m, label: /^Plan/.test(cells[0].t) ? "Plan / Karte" : "Bild" }); }
    cells.forEach(function (c) {
      var cw0 = c.x1 - c.x0, ch = c.y1 - c.y0, cw = cw0 - 2 * m, L = [], role = /^Titel/.test(c.t) ? "title" : /^Rückseite/.test(c.t) ? "back" : /^(Plan|Plakat)/.test(c.t) ? "poster" : side ? "in" : "out";
      if (role === "title") {
        if (st.lay === "band" || st.lay === "bold" || st.glow || st.circles) els.push({ t: "rect", x: c.x0 - (c.x0 <= 0.01 ? b : 0), y: c.y0 - (c.y0 <= 0.01 ? b : 0), w: cw0 + (c.x0 <= 0.01 ? b : 0) + (c.x1 >= W - 0.01 ? b : 0), h: ch + (c.y0 <= 0.01 ? b : 0) + (c.y1 >= H - 0.01 ? b : 0), fill: st.lay === "bold" ? st.bg : st.ac, opacity: st.glow || st.circles ? 0.18 : 1 });
        var pic = tx.img !== false, ty = pic ? ch * 0.42 + m * 1.6 : ch * 0.3;
        if (pic) L.push({ t: "img", x: m, y: m, w: cw, h: ch * 0.42, label: "Bild" }); else L.push({ t: "rect", x: m, y: ty - m * 1.1, w: cw * 0.28, h: Math.max(1.2, m * 0.14), fill: light ? "#ffffff" : st.ac });
        L.push(T(m, ty, cw, Hd, pH, { font: fh, bold: st.hb, color: light ? "#ffffff" : st.fg, lh: 1.05 }));
        if (tx.S) L.push(T(m, ty + textH(Hd, pH, cw, 1.05, fh) + m * 0.3, cw, tx.S, pS, { font: fb, italic: st.lay === "frame", color: light ? "#e6f0ff" : st.ac, lh: 1.2 }));
        L.push({ t: "img", x: m, y: ch - m - ch * 0.08, w: cw * 0.45, h: ch * 0.08, label: "Logo", dark: light });
      } else if (role === "back") {
        var qs = Math.min(Math.max(18, cw * 0.32), ch * 0.3);
        if (poster) L.push({ t: "rect", x: 0, y: 0, w: cw0, h: ch, fill: st.bg, opacity: 0.92 });
        if (tx.A) L.push(T(m, m, cw, tx.A, pS, { font: fh, bold: true, color: st.ac }));
        if (tx.F) L.push(T(m, ch - m - textH(tx.F, pF, cw, 1.45, fb) - qs - m * 0.5, cw, tx.F, pF, { font: fb, color: st.mute, lh: 1.45 }));
        if (tx.W) L.push({ t: "qr", x: m, y: ch - m - qs, s: qs, data: "https://" + String(tx.W).replace(/^https?:\/\//, ""), color: dk(st.bg) ? "#ffffff" : "#000000" });
      } else if (role === "in") {
        var part = parts[pi++] || "", lines = part.split("\n"), y = m;
        if (pi === 1) { L.push(T(m, y, cw, Hd, pS * 1.5, { font: fh, bold: st.hb, color: st.ac })); y += pS * 0.3528 * 2.6; }
        if (lines[0]) { L.push(T(m, y, cw, lines[0], pS, { font: fh, bold: true, color: st.fg })); y += pS * 0.3528 * 1.7; L.push({ t: "rect", x: m, y: y, w: cw * 0.25, h: 0.5, fill: st.ac }); y += 3;
          if (lines.length > 1) L.push(T(m, y, cw, lines.slice(1).join("\n"), pB, { font: fb, color: st.fg, lh: 1.6 })); }
        else if (tx.img !== false) L.push({ t: "img", x: m, y: m, w: cw, h: ch * 0.4, label: "Bild" });
      } else if (role === "out") {
        if (firstOut && tx.S) { L.push(T(m, m, cw, tx.S, pS * 1.2, { font: fh, bold: st.hb, color: st.fg })); if (tx.img !== false) L.push({ t: "img", x: m, y: ch * 0.5, w: cw, h: ch * 0.4 - m, label: "Bild" }); }
        else if (tx.img !== false) L.push({ t: "img", x: m, y: m, w: cw, h: ch * 0.4, label: "Bild" });
        firstOut = false;
      }
      L.forEach(function (e) { if (c.r) { e.x = c.x0 + cw0 - e.x; e.y = c.y0 + ch - e.y; e.rot = 180; } else { e.x += c.x0; e.y += c.y0; } els.push(e); });
    });
    return els;
  }
  // Folder: Seite 1 = außen (rechts Titel, Mitte Rückseite, links Info), Seite 2 = innen (Spalten)
  function folderPage(st, tx, sz, ctx, side) {
    var w = ctx.w, h = ctx.h, b = ctx.bleed, n = ctx.panels || 2;
    // Feldgrenzen: echte Falzpositionen (Wickelfalz: Einklappseite schmaler; Innenseite gespiegelt), sonst gleich breit
    var C = ctx.foldX && ctx.foldX.length ? [0].concat(ctx.foldX.map(function (x) { return side ? w - x : x; }).sort(function (a2, b2) { return a2 - b2; })).concat([w]) : null;
    if (!C) { C = [0]; for (var k = 1; k < n; k++) C.push(w * k / n); C.push(w); } n = C.length - 1;
    var PX = function (i) { return C[i]; }, pw = Math.min.apply(null, C.slice(1).map(function (x, i) { return x - C[i]; })), f = Math.min(pw, h) / sz[0];
    var m = Math.max(ctx.safe + 2, Math.min(pw, h) * 0.09), cw = pw - 2 * m, pH = sz[1] * f, pS = sz[2] * f, pB = sz[3] * f, pF = sz[4] * f;
    var els = [{ t: "bg", fill: st.bg }], fb = st.fb, fh = st.fh, H = upper(st, tx.H);
    if (side === 0) {
      var x0 = PX(n - 1);  // Titelseite = rechtes Paneel
      if (st.lay === "band" || st.lay === "bold" || st.glow || st.circles) els.push({ t: "rect", x: x0, y: -b, w: pw + b, h: h + 2 * b, fill: st.lay === "bold" ? st.bg : st.ac, opacity: st.glow || st.circles ? 0.18 : 1 });
      var light = st.lay === "band";
      var pic = tx.img !== false, ty = pic ? h * 0.42 + m * 1.6 : h * 0.3;   // ohne Foto: Titel höher, Akzentbalken statt Bildrahmen
      if (pic) els.push({ t: "img", x: x0 + m, y: m, w: cw, h: h * 0.42, label: "Bild" });
      else els.push({ t: "rect", x: x0 + m, y: ty - m * 1.1, w: cw * 0.28, h: Math.max(1.2, m * 0.14), fill: light ? "#ffffff" : st.ac });
      els.push(T(x0 + m, ty, cw, H, pH, { font: fh, bold: st.hb, color: light ? "#ffffff" : st.fg, lh: 1.05 }));
      els.push(T(x0 + m, ty + textH(H, pH, cw, 1.05, fh) + m * 0.3, cw, tx.S, pS, { font: fb, italic: st.lay === "frame", color: light ? "#e6f0ff" : st.ac, lh: 1.2 }));
      els.push({ t: "img", x: x0 + m, y: h - m - h * 0.08, w: cw * 0.45, h: h * 0.08, label: "Logo", dark: light });
      var xb = PX(n - 2);  // Rückseite
      els.push(T(xb + m, h - m - textH(tx.F, pF, cw, 1.45, fb) - Math.max(18, cw * 0.32) - m * 0.5, cw, tx.F, pF, { font: fb, color: st.mute, lh: 1.45 }));
      els.push({ t: "qr", x: xb + m, y: h - m - Math.max(18, cw * 0.32), s: Math.max(18, cw * 0.32), data: "https://" + tx.W, color: dk(st.bg) ? "#ffffff" : "#000000" });
      els.push(T(xb + m, m, cw, tx.A, pS, { font: fh, bold: true, color: st.ac }));
      if (n > 2) { els.push(T(m, m, cw, "Willkommen", pS * 1.3, { font: fh, bold: st.hb, color: st.fg })); els.push(T(m, m + pS * 0.3528 * 2.2, cw, "Schön, dass du da bist. Bei uns kommt auf den Teller, was die Region gerade zu bieten hat – frisch, ehrlich und mit viel Liebe gekocht.", pB, { font: fb, color: st.fg, lh: 1.45 })); if (tx.img !== false) els.push({ t: "img", x: m, y: h * 0.5, w: cw, h: h * 0.4 - m, label: "Bild" }); }
    } else {
      var parts = tx.B.split("\n\n");
      for (var i = 0; i < n; i++) {
        var xi = PX(i) + m, y = m, part = parts[i] || (i === n - 1 ? "Getränke\nAlmdudler 0,33 l · 3,90 €\nMontafoner Bier 0,5 l · 4,80 €\nHauswein 1/8 l · 3,60 €" : "");
        if (i === 0) { els.push(T(xi, y, cw, upper(st, tx.H), pS * 1.5, { font: fh, bold: st.hb, color: st.ac })); y += pS * 0.3528 * 2.6; }
        var lines = part.split("\n"); if (!lines[0]) continue;
        els.push(T(xi, y, cw, lines[0], pS, { font: fh, bold: true, color: st.fg })); y += pS * 0.3528 * 1.7;
        els.push({ t: "rect", x: xi, y: y, w: cw * 0.25, h: 0.5, fill: st.ac }); y += 3;
        els.push(T(xi, y, cw, lines.slice(1).join("\n"), pB, { font: fb, color: st.fg, lh: 1.6 }));
      }
      els.push(T(PX(n - 1) + m, h - m - pF * 0.3528 * 1.4, cw, tx.A, pF, { font: fb, italic: true, color: st.mute }));
    }
    return els;
  }
  window.PrintTemplates = {
    styles: STYLES, texts: TXT, isDark: dk,
    // Vorlagen nur, wo sie zum Produkt passen (Wunsch Simon 04.11.2026: kein Sommerfest-Plakat auf dem Pappaufsteller) – sonst leere Fläche
    list: function (product) { var k = PER[product] ? product : ALIAS[product] || ""; return (PER[k] || []).map(function (id) { return { id: id, name: STYLES[id].name }; }); },
    build: build, huelleGeo: huelleGeo,
    blank: function (ctx) { var p = []; for (var i = 0; i < ctx.sides; i++) p.push([{ t: "bg", fill: "#ffffff" }]); return p; },
  };
})();
