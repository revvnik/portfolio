# SWD Werkbank

Die statische Seite läuft aus diesem Verzeichnis unter /swd. Die veröffentlichte index.html enthält Code, Styles und Symbole direkt und benötigt zur Laufzeit keine externen Bibliotheken. Lokal aus dem Repo-Stamm mit python3 -m http.server 8000 starten und /swd/ öffnen.

Nach Änderungen an index.html.in, Styles, Symbolen oder JavaScript mit node swd/build.mjs neu erzeugen. Das Skript nutzt die festgelegte esbuild-Version über npm. Deployt wird die generierte index.html ohne weiteren Build.

- PAPDesigner. Bausteine auswählen oder auf die Fläche ziehen. Mit Verbinden und einem Klick auf den Zielblock einen Pfeil setzen. Auf einen vorhandenen Pfeil klicken, um ihn zu benennen oder sein Ziel zu ändern. Eine Schleife hat Anfang und Ende.
- Structorizer. Einen Baustein oder ein leeres Fach auswählen und links einen Typ anklicken. Ein Doppelklick oder Bearbeiten öffnet Text, Kommentar und Farbe.
- Schreibtischtest. Schritte und Werte selbst eintragen. Variablenspalten einzeln hinzufügen oder aus dem sichtbaren Pseudocode beziehen.
- Pseudocode. Direkt selbst schreiben oder über Quelle die Vorschau eines Diagramms anzeigen. Die eigene Fassung bleibt beim Quellenwechsel erhalten.

## Dateien

PAPDesigner-Projekte werden als .pap gespeichert, Structorizer-Einzeldiagramme als .nsd. Der PAP-Export verwendet das unsignierte XML-Format, das PAPDesigner ab 2.2.0.8.06 annimmt. Enthält ein PAP-Projekt mehrere Diagramme, landen sie gemeinsam in der .pap-Datei. Ein PDF zeigt das aktuelle Diagramm bzw. die aktuelle Tabelle. Es wird direkt als Datei erzeugt.

- PAP-Format und Versionshinweis im [Structorizer-Handbuch](https://help.structorizer.fisch.lu/index.php?menu=143)
- NSD-Ein- und Ausgabe nach dem XML-Format von [Structorizer.Desktop](https://github.com/fesch/Structorizer.Desktop)

Dateien bleiben im Browser. Entwürfe werden im lokalen Browser-Speicher gehalten. Exportierte Dateien sind die Sicherung für andere Geräte oder Browserprofile.
