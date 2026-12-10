# SWD Werkbank

Die statische Seite läuft aus diesem Verzeichnis unter /swd. Sie braucht keinen Build, keine externen Bibliotheken und keinen Server außer dem statischen Hosting. Lokal aus dem Repo-Stamm mit python3 -m http.server 8000 starten und /swd/ öffnen.

- PAPDesigner. Bausteine auswählen oder auf die Fläche ziehen. Mit Verbinden und einem Klick auf den Zielblock einen Pfeil setzen. Auf einen vorhandenen Pfeil klicken, um ihn zu benennen oder sein Ziel zu ändern. Eine Schleife hat Anfang und Ende.
- Structorizer. Einen Baustein oder ein leeres Fach auswählen und links einen Typ anklicken. Ein Doppelklick oder Bearbeiten öffnet Text, Kommentar und Farbe.
- Schreibtischtest. Schritte und Werte selbst eintragen. Variablenspalten einzeln hinzufügen oder aus dem sichtbaren Pseudocode beziehen.
- Pseudocode. Die Quelle wechseln, den Code kopieren oder unter Manuell selbst bearbeiten.

## Dateien

PAPDesigner-Projekte werden als .pap gespeichert, Structorizer-Einzeldiagramme als .nsd. Der PAP-Export verwendet das unsignierte XML-Format, das PAPDesigner ab 2.2.0.8.06 annimmt. Enthält ein PAP-Projekt mehrere Diagramme, landen sie gemeinsam in der .pap-Datei. Ein PDF zeigt das aktuelle Diagramm bzw. die aktuelle Tabelle. Es wird direkt als Datei erzeugt.

- PAP-Format und Versionshinweis im [Structorizer-Handbuch](https://help.structorizer.fisch.lu/index.php?menu=143)
- NSD-Ein- und Ausgabe nach dem XML-Format von [Structorizer.Desktop](https://github.com/fesch/Structorizer.Desktop)

Dateien bleiben im Browser. Entwürfe werden im lokalen Browser-Speicher gehalten. Exportierte Dateien sind die Sicherung für andere Geräte oder Browserprofile.
