# SWD Werkbank

Die [SWD Werkbank](https://revvnik.com/swd/) startet beim ersten Besuch mit einem leeren Projekt. Im PAP sind Start und Ende als zwei unverbundene Blöcke vorbereitet. Über **Beispiel laden** kannst du in jedem Werkzeug den Test auf eine gerade Zahl ausprobieren. Über **⋯** legst du ein neues Diagramm oder eine neue Tabelle an.

**Ansicht teilen** öffnet zwei Werkzeuge gleichzeitig. Wähle die Werkzeuge über die beiden Menüs und verschiebe die Trennlinie, um die Größe anzupassen. Auf schmalen Flächen findest du die Bausteine direkt über dem Diagramm.

- Im **PAPDesigner** auf ein leeres Rasterfeld tippen und den Baustein wählen oder ihn direkt dorthin ziehen. Jeder Block belegt genau ein Feld. Zum Verbinden mit der Maus über den Block fahren oder ihn antippen. Einen der vier Punkte am Rand zum Ziel ziehen oder erst den Punkt und dann den Zielblock anklicken. Ein Klick auf einen Pfeil öffnet die Werkzeuge zum Beschriften und Ändern des Ziels.
- Im **Structorizer** einen Baustein oder ein leeres Fach auswählen und einen Typ antippen. Über **Bearbeiten** lassen sich Text, Kommentar und Farbe ändern.
- Im **Schreibtischtest** Schritte und Werte selbst eintragen. Variablenspalten einzeln hinzufügen oder aus dem sichtbaren Pseudocode übernehmen.
- Im **Pseudocode** unter **Manuell** selbst schreiben und über die Zeichenleiste Operatoren einfügen. Unter **Vorschau** ein Diagramm als Quelle wählen. Der eigene Text bleibt beim Wechsel erhalten.

Mit Strg oder ⌘ und Z machst du eine Änderung rückgängig. Mit zusätzlicher Umschalttaste wiederholst du sie. Das Fragezeichen unten öffnet die Hilfe mit weiteren Tastenkürzeln.

## Synchronisierung

In neuen Projekten ist **Sync aktiv**. Bei einem bisherigen Entwurf zuerst unten auf **Sync aktivieren** oder auf **⋯ → Synchronisierung** tippen und PAPDesigner oder Structorizer als Vorlage wählen. Das gewählte Diagramm ersetzt das andere. Über dasselbe Menü lässt sich der Abgleich wieder ausschalten. **⋯ → Neues Projekt** beginnt mit zwei leeren Diagrammen und einer leeren Tabelle. Der eigene Pseudocode bleibt erhalten.

- Im PAP legst du Pfeile selbst an. Bei offenen oder nicht eindeutig verschachtelbaren Abläufen erscheint **Sync · Entwurf**. Lose Schritte stehen vorläufig in Rasterreihenfolge. Der Status erklärt, was noch offen ist.
- Beim Aufbau eines Struktogramms entstehen aus der Reihenfolge, den Zweigen und Schleifen die entsprechenden Verbindungen im PAP. In einem unvollständigen PAP bleiben fehlende Verbindungen offen. Über **Structorizer als Vorlage** kannst du den PAP bei Bedarf neu aufbauen.
- Der Schreibtischtest übernimmt die Anweisungen aller Zweige als Vorlage. Ein Durchlauf wird von Hand ausgefüllt. Änderungen an der Tabelle wirken sich nur dort aus. Beim Löschen eines Blocks bleiben ausgefüllte Zeilen als eigene Testschritte erhalten.
- Rückgängig und Wiederholen gelten bei aktivem Sync zusammen für die drei Werkzeuge.

## Dateien

PAPDesigner-Projekte werden als .pap gespeichert, Structorizer-Einzeldiagramme als .nsd. Der PAP-Export verwendet das unsignierte XML-Format, das PAPDesigner ab 2.2.0.8.06 annimmt. Enthält ein PAP-Projekt mehrere Diagramme, landen sie gemeinsam in der .pap-Datei. Ein PDF zeigt das aktuelle Diagramm bzw. die aktuelle Tabelle. Es wird direkt als Datei erzeugt.

- PAP-Format und Versionshinweis im [Structorizer-Handbuch](https://help.structorizer.fisch.lu/index.php?menu=143)
- NSD-Ein- und Ausgabe nach dem XML-Format von [Structorizer.Desktop](https://github.com/fesch/Structorizer.Desktop)

Dateien bleiben im Browser. Entwürfe werden im lokalen Browser-Speicher gehalten. Exportierte Dateien sind die Sicherung für andere Geräte oder Browserprofile.

## Entwicklung

Im Stammverzeichnis des Repos mit `python3 -m http.server 8000` starten und [die lokale Werkbank](http://localhost:8000/swd/) öffnen. Nach Änderungen an `index.html.in`, Styles, Symbolen oder JavaScript mit `node swd/build.mjs` die veröffentlichte `index.html` neu erzeugen. Mit `node swd/build.mjs --check` prüfen, ob sie aktuell ist.

Das Skript verwendet eine festgelegte esbuild-Version über npm und bindet Onest samt Lizenz aus `astratest/assets/` ein. Die fertige Seite enthält den Code, die Schrift, Styles und Symbole direkt und benötigt keine externen Bibliotheken zur Laufzeit.

Die Tests für Raster, Pfeile und Synchronisierung laufen mit Node.js 22.7 oder neuer über `node --test swd/tests/*.test.mjs`.
