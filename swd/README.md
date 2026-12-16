# SWD Werkbank

Die [SWD Werkbank](https://revvnik.com/swd/) startet beim ersten Besuch mit einem leeren Projekt. Im PAP sind Start und Ende vorbereitet. Über **Beispiel laden** kannst du in jedem Werkzeug den Test auf eine gerade Zahl ausprobieren. Über **⋯** legst du ein neues Diagramm oder eine neue Tabelle an.

**Ansicht teilen** öffnet zwei Werkzeuge gleichzeitig. Wähle die Werkzeuge über die beiden Menüs und verschiebe die Trennlinie, um die Größe anzupassen. Auf schmalen Flächen findest du die Bausteine direkt über dem Diagramm.

- Im **PAPDesigner** einen Baustein antippen oder auf die Fläche ziehen. Für einen eigenen Pfeil den Ausgangsblock wählen, auf **Verbinden** tippen und den Zielblock wählen. Einen Pfeil antippen, um ihn zu benennen oder sein Ziel zu ändern.
- Im **Structorizer** einen Baustein oder ein leeres Fach auswählen und einen Typ antippen. Über **Bearbeiten** lassen sich Text, Kommentar und Farbe ändern.
- Im **Schreibtischtest** Schritte und Werte selbst eintragen. Variablenspalten einzeln hinzufügen oder aus dem sichtbaren Pseudocode übernehmen.
- Im **Pseudocode** unter **Manuell** selbst schreiben und über die Zeichenleiste Operatoren einfügen. Unter **Vorschau** ein Diagramm als Quelle wählen. Der eigene Text bleibt beim Wechsel erhalten.

Mit Strg oder ⌘ und Z machst du eine Änderung rückgängig. Mit zusätzlicher Umschalttaste wiederholst du sie. Das Fragezeichen unten öffnet die Hilfe mit weiteren Tastenkürzeln.

## Dateien

PAPDesigner-Projekte werden als .pap gespeichert, Structorizer-Einzeldiagramme als .nsd. Der PAP-Export verwendet das unsignierte XML-Format, das PAPDesigner ab 2.2.0.8.06 annimmt. Enthält ein PAP-Projekt mehrere Diagramme, landen sie gemeinsam in der .pap-Datei. Ein PDF zeigt das aktuelle Diagramm bzw. die aktuelle Tabelle. Es wird direkt als Datei erzeugt.

- PAP-Format und Versionshinweis im [Structorizer-Handbuch](https://help.structorizer.fisch.lu/index.php?menu=143)
- NSD-Ein- und Ausgabe nach dem XML-Format von [Structorizer.Desktop](https://github.com/fesch/Structorizer.Desktop)

Dateien bleiben im Browser. Entwürfe werden im lokalen Browser-Speicher gehalten. Exportierte Dateien sind die Sicherung für andere Geräte oder Browserprofile.

## Entwicklung

Im Stammverzeichnis des Repos mit `python3 -m http.server 8000` starten und [die lokale Werkbank](http://localhost:8000/swd/) öffnen. Nach Änderungen an `index.html.in`, Styles, Symbolen oder JavaScript mit `node swd/build.mjs` die veröffentlichte `index.html` neu erzeugen. Mit `node swd/build.mjs --check` prüfen, ob sie aktuell ist.

Das Skript verwendet eine festgelegte esbuild-Version über npm und bindet Onest samt Lizenz aus `astratest/assets/` ein. Die fertige Seite enthält den Code, die Schrift, Styles und Symbole direkt und benötigt keine externen Bibliotheken zur Laufzeit.
