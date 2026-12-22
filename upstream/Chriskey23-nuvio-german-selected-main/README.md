# Deutsche Film- und Serienanbieter

Nuvio-Provider für deutschsprachige Anime-, Film- und Serienquellen.

## Manifest URL

Nach dem Upload auf GitHub:

```text
https://raw.githubusercontent.com/Chriskey23/nuvio-german-selected/refs/heads/main/manifest.json
```

## Enthaltene Provider

AniWorld, AnimeLoads, SerienStream, AnimeToast, AnimeBase, BurningSeries,
Moflix, KinoGer, Movie2k, FilmPalast, KinoKing, FlixFilmPlus, Filmo, Aether,
MegaKino, StreamKiste, Einschalten, Cine, Kkiste, Xcine und GetMoviez.

## Installation

1. In Nuvio die rohe `manifest.json`-URL einfügen.

## Hinweise

- Die Provider-Abfrage läuft überwiegend über TMDB-Titelinformationen.
- Die neuen Provider wurden statisch geprüft, aber nicht live gegen ihre Websites getestet. Suchpfade und Player-Markup können sich ändern; bitte die Laufzeit in Nuvio prüfen.
- AnimeToast liefert Auflösung und Laufzeit nur, wenn diese Werte aus der Medien-URL beziehungsweise Episodenseite ableitbar sind. AnimeLoads, AnimeBase, FlixFilmPlus, StreamKiste und GetMoviez geben Episoden-/Titelseiten oder Hoster-Embeds nicht mehr als Streams aus.
- Domains können sich ändern; MegaKino und Xcine sind auf die angegebenen Domains eingestellt.
- Provider-Versionen starten bei `1.0.0`. Bei jeder späteren Änderung eines Providers wird dessen Version mindestens um die Patch-Stufe erhöht; neue kompatible Funktionen erhöhen Minor, inkompatible Änderungen Major.
- AniWorld, SerienStream, Movie2k, FilmPalast, KinoKing, Filmo und MegaKino verwenden jetzt die funktionierenden Provider-Bundles aus der Originalversion 1.0.9. Diese Bundles stehen unter GPL-3.0-or-later; siehe `LICENSE`.
- Moflix und Einschalten geben Titelseiten nicht länger fälschlich als MP4 aus; sie liefern nur noch erkannte direkte Mediendateien.
- Moflix verwendet seine titel- und episodenbezogenen API-Endpunkte und löst unterstützte VidStack- und VidHidePro-Quellen auf.
- Neu aufgenommen: FilmFrei24, FlixiTV, HDFilme, HuhuTo, IPTV-Org, KellerKino, Netzkino und PlutoTV.
