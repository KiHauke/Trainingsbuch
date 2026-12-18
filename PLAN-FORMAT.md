# Format für Trainingspläne

Die App liest Trainingspläne als JSON-Datei. Du kannst diese Beschreibung an Claude geben und dir damit einen Plan erstellen lassen („Erstelle mir einen Trainingsplan im Format aus PLAN-FORMAT.md“). Die Datei `beispielplan.json` zeigt ein vollständiges Beispiel.

## Aufbau

```json
{
  "format": 1,
  "name": "Mein Plan",
  "modus": "reihenfolge",
  "pauseSekunden": 120,
  "trainings": [
    {
      "id": "A",
      "name": "Oberkörper",
      "wochentage": ["Mo", "Do"],
      "uebungen": [
        { "name": "Bankdrücken", "saetze": 3, "wdhMin": 8, "wdhMax": 10, "startGewicht": 50, "steigerung": 2.5 }
      ]
    }
  ]
}
```

## Felder des Plans

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `format` | nein | Immer `1`. |
| `name` | ja | Name des Plans. |
| `modus` | nein | `"reihenfolge"` (A, B, C, A … egal an welchem Tag) oder `"wochentage"` (festes Training pro Wochentag). Standard: `"reihenfolge"`. Lässt sich in der App jederzeit umstellen. |
| `pauseSekunden` | nein | Standardpause nach jedem Satz in Sekunden. Standard: `120`. |
| `trainings` | ja | Liste der Trainingseinheiten. |

## Felder eines Trainings

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | ja | Kurzes Kürzel, z. B. `"A"`. |
| `name` | ja | Name, z. B. `"Oberkörper"`. In der App steht dann „A · Oberkörper“. |
| `wochentage` | nein | Nur für den Modus `"wochentage"`: `"Mo"`, `"Di"`, `"Mi"`, `"Do"`, `"Fr"`, `"Sa"`, `"So"`. |
| `uebungen` | ja | Übungen in der geplanten Reihenfolge. |

## Felder einer Übung

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `name` | ja | Name der Übung. Die Statistik wird über den Namen zugeordnet, also immer gleich schreiben. |
| `art` | nein | `"gewicht"` (Standard), `"koerpergewicht"` oder `"cardio"`. Bei Körpergewicht werden nur Wiederholungen erfasst, bei Cardio Zeit und Geräte-Einstellungen. |
| `saetze` | ja | Vorgeschlagene Zahl der Arbeitssätze. Du kannst im Training mehr machen. |
| `wdhMin`, `wdhMax` | ja | Wiederholungsbereich, z. B. 8 bis 10. |
| `startGewicht` | nein | Gewicht in kg für das allererste Training. |
| `steigerung` | nein | Um wie viel kg das Gewicht steigt, wenn du in allen Arbeitssätzen `wdhMax` geschafft hast. Standard: `2.5`. |
| `aufwaermsaetze` | nein | Anzahl Aufwärmsätze (zählen nicht in die Statistik). Standard: `0`. Gilt nur, wenn in den Einstellungen „Aufwärmsätze automatisch“ aus ist. |
| `gruppe` | nein | Muskelgruppe für den Übungsspeicher: `"Cardio"`, `"Brust"`, `"Rücken"`, `"Schultern"`, `"Arme"`, `"Beine"`, `"Bauch"` oder `"Sonstiges"`. |
| `felder` | nur Cardio | Was eingetragen wird: `"min"`, `"stufe"`, `"kmh"`, `"steigung"`, `"km"`. Minuten sind immer dabei. |
| `dauer` | nur Cardio | Geplante Minuten. Standard: `10`. |
| `pause` | nein | Eigene Pause in Sekunden für diese Übung. Sonst gilt `pauseSekunden`. |
| `notiz` | nein | Feste Notiz, z. B. `"Bank Stufe 3"`. Lässt sich auch in der App eintragen. |

Bei Cardio entfallen `saetze`, `wdhMin`, `wdhMax`, `startGewicht` und `steigerung`.

Unter Einstellungen → Trainingsplan → „Plan als Datei exportieren“ speichert die App deinen aktuellen Plan genau in diesem Format.

## So schlägt die App Gewicht und Wiederholungen vor

Die App arbeitet mit der doppelten Progression: Hast du beim letzten Mal in allen Arbeitssätzen `wdhMax` geschafft, schlägt sie `steigerung` kg mehr vor und beginnt wieder bei `wdhMin`. Sonst bleibt das Gewicht gleich, und sie schlägt pro Satz eine Wiederholung mehr als beim letzten Mal vor (höchstens `wdhMax`).
