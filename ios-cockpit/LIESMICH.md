# Cockpit fürs iPhone (nur Simons Geräte)

App-Hülle um https://www.fs-creative.at/admin plus Widgets (Heute, Druckshop, Schnellknöpfe). Nicht im App Store, nicht über TestFlight: per USB aus Xcode auf Simons Duo installieren (Release-Bau). Das Profil gilt 1 Jahr, danach neu installieren.

- Widgets lesen `/admin/api/widget` (Server: `cockpit-widget.js`, `PRINT.widgetStats`), angemeldet mit dem normalen Cockpit-Cookie aus dem Schlüsselbund des Geräts. „Überall abmelden“ im Cockpit sperrt auch die Widgets.
- Sprungziele `fscockpit://heute|post|kal|kunden|print|mail|termin|rechnung|beleg` öffnen nur Ansichten und leere Formulare.
- Test im Simulator: Debug-Bau mit Startargument `-basis http://localhost:4877`.
