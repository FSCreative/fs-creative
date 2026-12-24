# Cockpit fürs iPhone (nur Simons Geräte)

App-Hülle um https://www.fs-creative.at/admin plus Widgets (Heute, Druckshop, Schnellknöpfe). Nicht im App Store und ohne öffentlichen Link: nur interner TestFlight-Test mit Simon als einzigem Tester. Jede Version läuft 90 Tage; vorher CURRENT_PROJECT_VERSION erhöhen und neu hochladen.

- Widgets lesen `/admin/api/widget` (Server: `cockpit-widget.js`, `PRINT.widgetStats`), angemeldet mit dem normalen Cockpit-Cookie aus dem Schlüsselbund des Geräts. „Überall abmelden“ im Cockpit sperrt auch die Widgets.
- Sprungziele `fscockpit://heute|post|kal|kunden|print|mail|termin|rechnung|beleg` öffnen nur Ansichten und leere Formulare.
- Test im Simulator: Debug-Bau mit Startargument `-basis http://localhost:4877`.
