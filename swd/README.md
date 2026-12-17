# SWD Werkbank

Die [SWD Werkbank](https://revvnik.com/swd/) startet beim ersten Besuch mit einem leeren Projekt. Im PAP sind Start und Ende als zwei unverbundene Blöcke vorbereitet. Über **Beispiel laden** kannst du in jedem Werkzeug den Test auf eine gerade Zahl ausprobieren. Über **⋯** legst du ein neues Diagramm oder eine neue Tabelle an.

**Ansicht teilen** öffnet zwei Werkzeuge gleichzeitig. Wähle die Werkzeuge über die beiden Menüs und verschiebe die Trennlinie, um die Größe anzupassen. Auf schmalen Flächen findest du die Bausteine direkt über dem Diagramm.

- **PAPDesigner**. Tippe auf ein leeres Rasterfeld und wähle den Baustein oder ziehe ihn dorthin. Ein Klick auf einen Block öffnet den Text. Verbinde die Punkte am Rand durch Ziehen oder tippe nacheinander auf den Ausgang und das Ziel. Bei Touch sind die Punkte direkt sichtbar.
- **Zwischenschritte**. Fahre mit der Maus über einen Pfeil und klicke auf das Plus. Auf dem iPad kannst du direkt auf die Linie tippen. Wähle den Baustein aus. Bei Bedarf rücken die folgenden Zeilen oder Spalten weiter. Ein Klick auf die Beschriftung ändert den Text des Pfeils.
- **Structorizer**. Tippe auf einen Baustein für Text, Kommentar und Farbe oder auf ein leeres Fach, um dort direkt etwas einzusetzen.
- **Schreibtischtest**. Über **Ausführen** berechnest du die Werte. Unter **Manuell** kannst du weiterhin Schritte, Variablen und Notizen selbst bearbeiten.
- **Pseudocode**. Schreibe unter **Manuell** eigenen Code oder wähle unter **Vorschau** ein Diagramm. Dein Text bleibt beim Wechsel erhalten.
- **Python**. Der dritte Tab übersetzt dein Diagramm in Python 3. Wähle **Kopieren** für die Zwischenablage oder **Exportieren → Python-Code** für die Datei mit der Endung `.py`.

Mit Strg oder ⌘ und Z machst du eine Änderung rückgängig. Mit zusätzlicher Umschalttaste wiederholst du sie. Über das Zahnrad unten rechts oder **⋯ → Einstellungen** öffnest du die Einstellungen und die Hilfe.

## Synchronisierung

In neuen Projekten ist **Sync aktiv**. Bei einem bisherigen Entwurf zuerst unten auf **Sync aktivieren** oder auf **⋯ → Synchronisierung** tippen und PAPDesigner oder Structorizer als Vorlage wählen. Das gewählte Diagramm ersetzt das andere. Über dasselbe Menü lässt sich der Abgleich wieder ausschalten. **⋯ → Neues Projekt** beginnt mit zwei leeren Diagrammen und einer leeren Tabelle. Der eigene Pseudocode bleibt erhalten.

- Im PAP legst du Pfeile selbst an. Bei offenen oder nicht eindeutig verschachtelbaren Abläufen erscheint **Sync · Entwurf**. Lose Schritte stehen vorläufig in Rasterreihenfolge. Der Status erklärt, was noch offen ist.
- Beim Aufbau eines Struktogramms entstehen aus der Reihenfolge, den Zweigen und Schleifen die entsprechenden Verbindungen im PAP. In einem unvollständigen PAP bleiben fehlende Verbindungen offen. Über **Structorizer als Vorlage** kannst du den PAP bei Bedarf neu aufbauen.
- Die manuelle Tabelle übernimmt die Anweisungen aller Zweige als Vorlage. Der Testlauf zeigt die ausgeführten Schritte in zeitlicher Reihenfolge. Änderungen an der Tabelle wirken sich nur dort aus. Beim Löschen eines Blocks bleiben ausgefüllte Zeilen als eigene Testschritte erhalten.
- Rückgängig und Wiederholen gelten bei aktivem Sync zusammen für die drei Werkzeuge.

### Schleifen in beide Richtungen

Unter **Einstellungen → Schleifen im PAP** legst du fest, wie der Structorizer Schleifen überträgt. **Verzweigungen (If)** ist voreingestellt. **Schleifenblöcke** setzt zusammengehörige Symbole für Anfang und Ende ein. Bei aktivem Sync wird ein vollständiger Ablauf sofort umgestellt. Die Wahl bleibt im Browser gespeichert.

| Verlauf im PAP | Bedeutung im Structorizer |
| --- | --- |
| Raute ohne Rückweg | Wenn / Sonst |
| Prüfung vor dem Rumpf, Rückpfeil zur Prüfung | Solange, kopfgesteuert mit null oder mehr Durchläufen |
| Prüfung nach dem Rumpf, Rückpfeil zum Rumpf | Wiederholen bis, fußgesteuert mit mindestens einem Durchlauf |
| Mehrere Prüfungen mit getrennten Ausgängen, die zum selben Ziel führen | Wiederholen mit „Schleife verlassen“ in jedem Ausstiegszweig |

Bei mehreren Ausgängen bleiben Anweisungen auf den einzelnen Wegen innerhalb der Schleife. So kann etwa jeder Zweig zuerst einen anderen Wert ausgeben. Die Werkbank übersetzt die Abbrüche beim NSD-Export in `leave`. Der gemeinsam erreichte Schritt steht hinter der Schleife. Offene Verbindungen oder mehrere Einstiege können weiterhin zu **Sync · Entwurf** führen.

Beschrifte die beiden Ausgänge mit **Ja** und **Nein**. Bei einer umgekehrten Rücksprungbedingung negiert die Werkbank die Prüfung. Ein Klick auf einen Schleifenblock im PAP öffnet die Wahl zwischen Kopf- und Fußsteuerung, Zählschleife und Endlosschleife. Zählschleifen mit fester Schrittweite können als Initialisierung, Raute und Zählschritt dargestellt werden. Bei einer variablen Schrittweite bleibt die Zählschleife ein Schleifenblock.

## Pseudocode in ein Struktogramm umwandeln

Schreibe im Tab **Manuell** und wähle **In Structorizer übernehmen**. Die Werkbank erzeugt bearbeitbare Bausteine. Bei aktivem Sync wird der verknüpfte PAP aktualisiert. Vor dem Ersetzen bestehender Diagramme erscheint eine Rückfrage. Du kannst die Umwandlung rückgängig machen. Der eingegebene Pseudocode bleibt erhalten.

```text
Eingabe von A
x = A; y = 1
Initialisieren ergebnis = „“
WENN x > 0 DANN
    ergebnis = "positiv"
SONST
    ergebnis = "null oder negativ"
ENDE WENN
AUSGABE ergebnis, y
```

Ein Semikolon trennt zwei Schritte. In `"Berlin;Paderborn"` gehört es zum Text. Auch mehrere Anweisungen in einem vorhandenen PAP- oder Structorizer-Block bleiben in ihrer Reihenfolge erhalten. Einrückungen können bei durchgehend eingerückten Blöcken die Endmarkierungen ersetzen. Nutze bei umfangreichen Abläufen eindeutige Blockenden.

| Baustein | Mögliche Schreibweisen |
| --- | --- |
| Ein- und Ausgabe | `EINGABE von x`, `INPUT x`, `Lies x ein`, `Gib x aus`, `OUTPUT x`, `PRINT(x)` |
| Initialisierung | `Initialisieren s = „“`, `Initialisiere i mit 1`, `INIT: i := 1`, `LET i = 1` |
| Verzweigung | `WENN … DANN`, `SONST WENN`, `SONST`, `ENDE WENN` sowie `IF`, `THEN`, `ELSE`, `ENDIF` |
| Schleifen | `Solange …`, `Für i von 1 bis n`, `Für jedes x in liste`, `Wiederhole … Bis`, `WHILE`, `FOR`, `REPEAT … UNTIL` |
| Fallauswahl | `FALL x`, `IST 1, 2`, `SONST`, `ENDE FALL` sowie `SWITCH`, `CASE`, `DEFAULT` |
| Sprünge und Aufrufe | `Schleife verlassen`, `break`, `continue`, `return x`, `AUFRUF berechne(x)` |

## Python aus einem Diagramm

**Automatisch** folgt dem aktiven Diagramm. Über **Quelle** kannst du auch PAPDesigner, Structorizer oder den eigenen Pseudocode fest auswählen. Über das Symbol zum Vergrößern bekommst du mehr Platz für lange Zeilen. Die Werkbank generiert Python lokal im Browser. Zum Ausführen benötigst du Python 3.

- Reihenfolge und Verschachtelung folgen den Bausteinen. Die Werkbank ergänzt keine fehlenden Ein- oder Ausgaben. Ein benötigter Startwert oder ein externes Unterprogramm muss im ausführenden Programm vorhanden sein.
- Eine fußgesteuerte Schleife wird zu `while True` mit einer Prüfung und `break` am Ende. Bei Zählschleifen zählt der angegebene Endwert mit. Bei deaktivierten Bausteinen erscheint ein Kommentar.
- Die Werkbank leitet Eingabetypen aus der Verwendung ab. Bei mehrdeutigen Eingaben kannst du den Typ angeben, etwa `INPUT Alter (Integer)`, `INPUT Preis (Float)` oder `INPUT PLZ (String)`. Texte behalten Großschreibung, Leerzeichen und Sonderzeichen.
- Ein offener oder mehrdeutiger PAP kann eine Übersetzung verhindern. Die Werkbank zeigt einen Hinweis. Freie Formulierungen bleiben als Bausteine bearbeitbar, auch wenn sie noch keine eindeutige Python-Anweisung ergeben.

## Schreibtischtest ausführen

1. Wähle PAPDesigner, Structorizer, eigenen Pseudocode oder selbst angelegte Tabellenzeilen als Quelle.
2. Tippe auf **Ausführen**. Gib angefragte Startwerte ein. Mehrere Eingaben für dieselbe Variable trennst du mit einem Semikolon.
3. Der **Testlauf** zeigt nach jedem Schritt die Variablen, Ausgaben und Ergebnisse der Prüfungen. Geänderte Werte sind hervorgehoben. Änderungen an der ausgewählten Quelle aktualisieren das Ergebnis. Mit **Ausführen** kannst du andere Werte ausprobieren.

Zum Ausprobieren im eigenen Pseudocode ergibt die Eingabe `4` die Ausgabe `10`.

```text
EINGABE n
summe ← 0
FÜR i ← 1 bis n WIEDERHOLE
  summe ← summe + i
ENDE SCHLEIFE
AUSGABE summe
```

### Deutsche Anweisungen

Der Testlauf versteht auch typische Formulierungen aus dem Unterricht. Befehle und Variablennamen dürfen groß, klein oder gemischt geschrieben werden. `xDez`, `xdez` und `XDEZ` teilen sich eine Spalte. Setze Text in Anführungszeichen, damit er wörtlich erhalten bleibt.

| Aufgabe | Beispiele |
| --- | --- |
| Eingabe | `Eingabe von x`, `Lies x und y ein`, `Positive Zahl eingeben` |
| Zuweisung | `Setze die Variable x auf 0`, `Summe auf 0 setzen`, `Initialisiere i mit 1` |
| Rechnen | `Erhöhe x um eins`, `x um 2 verringern`, `Teile Zahl durch 2`, `Multipliziere x mit y` |
| Prüfung | `Ist x gerade?`, `Ist x durch 3 teilbar?`, `x ist größer oder gleich 1`, `Gibt es einen Rest?` |
| Ausgabe | `Ausgabe von x`, `Gib Summe aus`, `„Fertig“ ausgeben` |

Auch `←`, `<-`, `:=`, `=`, `+=`, `++`, `MOD`, `DIV`, `UND`, `ODER`, `NICHT`, Listen ab Index 0, Verzweigungen und Schleifen funktionieren weiterhin. Der Interpreter folgt festen Sprachmustern. Für frei formulierte Anweisungen kann eine genauere Formulierung nötig sein. Eigene Unterprogramme, Parallelzweige und Fehlerbehandlung lassen sich nicht ausführen. Pro Lauf gelten Grenzen von 1.000 protokollierten Schritten, 32 Variablen und 256.000 Zeichen in den Zellen.

### Beispiel für das Divisionsverfahren

Mit `13` als Eingabe ergibt dieser Ablauf `1101`.

```text
Eingabe von xDez
Setze die Binärzahl xBin auf ""
Wiederhole
  Teile xDez durch 2
  Wenn gibt es einen ganzzahligen Rest? dann
    1 einfügen
  Sonst
    0 einfügen
  Ende Wenn
  Ganzzahligen Anteil übernehmen
Bis xDez < 1
Ausgabe von xBin
```

Der Testlauf zeigt den Rest der Division in einer eigenen Spalte, sobald der Ablauf ihn prüft. `Ganzzahligen Anteil übernehmen` schneidet die Nachkommastellen des zuletzt berechneten Quotienten ab. Bei der Umrechnung in eine Binärzahl fügt die Werkbank die Bits links ein. Wenn mehrere leere Texte als Ziel infrage kommen, gib die Variable ausdrücklich an, etwa mit `1 vorne in bits einfügen`.

**Sync · Ausgang offen** erscheint, wenn an einer abschließenden Raute nur der beschriftete Rückweg existiert und sich das einzelne freie Ende eindeutig zuordnen lässt. In diesem Fall verwenden Structorizer und Testlauf den fehlenden Gegenpfad als Schleifenausgang. Die Werkbank weist im Testlauf darauf hin. Die Pfeile im PAP bleiben erhalten. Zeichne den fehlenden Pfeil zum Ende, um den Ablauf zu vervollständigen.

## Dateien

PAPDesigner-Projekte werden als .pap gespeichert, Structorizer-Einzeldiagramme als .nsd. Der PAP-Export verwendet das unsignierte XML-Format, das PAPDesigner ab 2.2.0.8.06 annimmt. Enthält ein PAP-Projekt mehrere Diagramme, landen sie gemeinsam in der .pap-Datei. Ein PDF zeigt das aktuelle Diagramm bzw. die aktuelle Tabelle. Es wird direkt als Datei erzeugt.

- PAP-Format und Versionshinweis im [Structorizer-Handbuch](https://help.structorizer.fisch.lu/index.php?menu=143)
- NSD-Ein- und Ausgabe nach dem XML-Format von [Structorizer.Desktop](https://github.com/fesch/Structorizer.Desktop)

Dateien bleiben im Browser. Entwürfe werden im lokalen Browser-Speicher gehalten. Exportierte Dateien sind die Sicherung für andere Geräte oder Browserprofile.

## Entwicklung

Im Stammverzeichnis des Repos mit `python3 -m http.server 8000` starten und [die lokale Werkbank](http://localhost:8000/swd/) öffnen. Nach Änderungen an `index.html.in`, Styles, Symbolen oder JavaScript mit `node swd/build.mjs` die veröffentlichte `index.html` neu erzeugen. Mit `node swd/build.mjs --check` prüfen, ob sie aktuell ist.

Das Skript verwendet eine festgelegte esbuild-Version über npm und bindet Onest samt Lizenz aus `astratest/assets/` ein. Die fertige Seite enthält den Code, die Schrift, Styles und Symbole direkt und benötigt keine externen Bibliotheken zur Laufzeit.

Die Tests für Raster, Pfeile, Synchronisierung und Testläufe laufen mit Node.js 22.7 oder neuer über `node --test swd/tests/*.test.mjs`. Mit lokal installiertem Python 3 führt die Testsuite zusätzlich generierte Programme mit festen Testdaten aus.
