# Trainingsbuch

Eine Trainings-App fürs iPhone, die komplett offline im Browser läuft. Sie führt durchs Training, schlägt Gewicht und Wiederholungen vor, startet nach jedem Satz die Pause und zeigt in der Analyse, wie du dich entwickelst.

Alle Trainings- und Körperdaten bleiben auf dem Gerät. In diesem Repository liegen keine persönlichen Daten, nur der Programmcode und ein Beispielplan.

## Funktionen

- Eigenen Trainingsplan in der App erstellen, aus einem Übungsspeicher mit gängigen Übungen und eigenen Übungen
- Oder Trainingspläne als JSON-Datei importieren (Format: [PLAN-FORMAT.md](PLAN-FORMAT.md), Beispiel: [beispielplan.json](beispielplan.json))
- Tagebuch aller Trainings mit jedem Satz, dazu die letzten 30 Tage als Kästchen
- Beispieldaten zum Ausprobieren, streng getrennt von eigenen Daten
- Ablauf wählbar: Reihenfolge (A, B, A …) oder feste Wochentage
- Kurze Abfrage vor dem Training: Schlaf und Energie von 1 bis 5
- Satz-Tabelle mit den Werten vom letzten Mal, Aufwärmsätzen (W) und Häkchen
- Aufwärmsätze automatisch: einer pro Übung, zwei bei der ersten Übung jeder Muskelgruppe
- Cardio zum Aufwärmen (Fahrrad, Laufband, Stairmaster, Crosstrainer, Rudergerät, Seilspringen) mit Zeit, Stufe, km/h, Steigung oder Distanz
- Trainingsplan als Datei exportieren und wieder importieren
- Vorschläge nach doppelter Progression
- Pausentimer nach jedem Satz (Standard 2 Minuten, pro Übung anpassbar, ±15 s), Ton am Ende, Bildschirm bleibt an
- Übungen tauschen, Reihenfolge ändern, überspringen, feste Notiz pro Übung
- Körpergewichtsübungen mit reinen Wiederholungen
- Trainingsende mit Sterne-Bewertung, Dauer, Volumen und neuen Rekorden
- Kraftentwicklung gesamt über alle Übungen und nach Trainingsbereichen
- Vergleich der Tageszeiten: wann du am stärksten bist
- Analyse pro Übung: höchstes Gewicht, geschätztes 1RM, Volumen, Rekorde, Zusammenhänge mit der Bewertung (ab 8 bewerteten Trainings)
- Körpergewicht mit 7-Tage-Schnitt und Zielgewicht
- Sicherung als eine Datei (`trainingsbuch-sicherung.json`), die du in „Dateien“ ablegst und jedes Mal ersetzt

## Übungs-Animationen

Zu jeder Übung der Bibliothek gibt es eine Animation und kurze Ausführungshinweise. 12 Übungen laufen als drehbare 3D-Animation mit eingefärbten Muskeln (Ordner `uebungen3d`), die übrigen als Strichfigur. Sie erscheinen im Training unter „So geht's“ und in der Bibliothek. Die Strichfiguren und alle Hinweise stehen in `anim.js`, die 3D-Übungen in `uebungen3d/uebungen3d.js`. Wer auf dem iPhone „Bewegung reduzieren“ eingeschaltet hat, sieht ein Standbild.

Die Hinweise geben die üblichen Technik-Empfehlungen anerkannter Quellen wieder. Sie ersetzen keine Einweisung durch einen Trainer und keinen ärztlichen Rat; bei Schmerzen die Übung abbrechen.

Quellen:

- ACE (American Council on Exercise), Exercise Library: Kniebeuge, Latzug, Rudern am Kabel, vorgebeugtes Rudern, Seitheben
- NASM (National Academy of Sports Medicine), Übungsbeschreibungen: Bankdrücken, Schrägbankdrücken, enges Bankdrücken, Beinpresse
- British Rowing und Concept2: Technik am Rudergerät (Zug: Beine, Oberkörper, Arme; Rückweg umgekehrt)
- Les Mills und Healthline: aufrechtes Rudern nur bis zur unteren Brust, Ellbogen nicht über Schulterhöhe
- Herstellerhinweise zu Laufband, Stepper und Ergometer: nicht an den Haltegriffen abstützen, Sattelhöhe mit leicht gebeugtem Knie

Quellen der 3D-Übungen:

- Brustpresse (Maschine): [Muscle & Strength](https://www.muscleandstrength.com/exercises/hammer-strength-bench-press.html), [American Council on Exercise](https://www.acefitness.org/resources/everyone/exercise-library/19/chest-press/)
- Latzug: [American Council on Exercise](https://www.acefitness.org/resources/everyone/exercise-library/158/seated-lat-pulldown/), [Andersen u. a. 2014](https://pubmed.ncbi.nlm.nih.gov/24662157/), [National Academy of Sports Medicine](https://www.nasm.org/resource-center/blog/training/the-biomechanics-of-the-lat-pulldown-muscles-grip-and-form), [ExRx](https://exrx.net/WeightExercises/LatissimusDorsi/CBFrontPulldown), [StrengthLog](https://www.strengthlog.com/lat-pulldown-with-pronated-grip/)
- Schrägbankdrücken (KH): [Rodríguez-Ridao u. a. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7579505), [American Council on Exercise](https://www.acefitness.org/resources/everyone/exercise-library/25/incline-chest-press/), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Incline_Dumbbell_Press)
- Überkopf-Trizepsstrecken am Kabel: [StrengthLog](https://www.strengthlog.com/overhead-cable-triceps-extension/), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Cable_Rope_Overhead_Triceps_Extension)
- Rudermaschine: [Trainerin Kathryn Alexander, gleiches Gerät](https://www.kathrynalexander.com/how-to-do-the-hammer-strength-iso-row/), [Fitbod](https://fitbod.me/exercises/hammerstrength-iso-row), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Leverage_Iso_Row)
- Preacher Curls (Maschine): [Breaking Muscle](https://breakingmuscle.com/preacher-curl/), [BodySpec](https://www.bodyspec.com/blog/post/preacher_curl_proper_form_muscles_worked_and_variations), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Machine_Preacher_Curls)
- Seitheben am Kabel: [StrengthLog](https://www.strengthlog.com/cable-lateral-raise/), [Larsen u. a. 2025](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2025.1611468/full)
- Fahrradergometer: [Übersichtsarbeit zur Sitzposition 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9219349), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Bicycling_Stationary)
- Adduktoren (Maschine): [PureGym](https://www.puregym.com/exercises/legs/inner-outer-thigh/seated-hip-adduction/), [StrengthLog](https://www.strengthlog.com/hip-adduction-machine/), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Thigh_Adductor)
- Beinbeuger: [American Council on Exercise](https://www.acefitness.org/resources/everyone/exercise-library/153/lying-hamstrings-curl/), [National Academy of Sports Medicine](https://www.nasm.org/resource-center/exercise-library/lying-leg-curl), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Lying_Leg_Curls)
- Beinstrecker: [StrengthLog](https://www.strengthlog.com/leg-extension/), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Leg_Extensions)
- Wadenheben: [Kinoshita u. a. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10753835), [StrengthLog](https://www.strengthlog.com/standing-calf-raise/), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/main/exercises/Standing_Calf_Raises)

Das Körpermodell stammt aus [MakeHuman](http://www.makehumancommunity.org/) (CC0), die 3D-Darstellung nutzt [three.js](https://threejs.org/) (MIT-Lizenz).

## Veröffentlichen mit GitHub Pages

1. Neues öffentliches Repository anlegen, z. B. `trainingsbuch`.
2. Alle Dateien aus diesem Ordner hochladen (auch die Ordner `icons` und `uebungen3d`).
3. Im Repository: **Settings → Pages → Branch: main, Ordner: / (root) → Save**.
4. Nach ein bis zwei Minuten ist die App unter `https://<dein-name>.github.io/trainingsbuch/` erreichbar.

## Auf dem iPhone installieren

1. Die Adresse in **Safari** öffnen.
2. **Teilen → Zum Home-Bildschirm**.
3. Die App vom Home-Bildschirm starten. Ab dann funktioniert sie auch ohne Internet.

## Grenzen einer Web-App auf dem iPhone

- Der Ton am Ende der Pause kommt nur, solange die App offen ist. Darum bleibt der Bildschirm während des Trainings an.
- Das iPhone kann bei einer Web-App nicht vibrieren, und der Timer erscheint nicht in der Dynamic Island.
- Die Daten liegen im Speicher der App. Wenn du die App vom Home-Bildschirm löschst, sind sie weg. Deshalb nach dem Training sichern.

## Updates

Nach einer Änderung am Code in `sw.js` die Versionsnummer in `CACHE` erhöhen (z. B. `trainingsbuch-1.0.1`). Sonst zeigt das iPhone weiter die alte Version aus dem Zwischenspeicher.
