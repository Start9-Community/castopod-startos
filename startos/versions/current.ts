import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.15.7:5',
  releaseNotes: {
    en_US: `Castopod itself stays at 1.15.7.

- **Media Storage** can now keep your media in a shared volume: a folder on the server, an attached drive or a network share, with no other service needed. Grant the volume to Castopod with Read/write access on Castopod's **Shared Volumes** page, back up Castopod, then choose it in **Media Storage**. Keep the drive or share connected: while it is offline, Castopod stops with a message and starts again once it is back.
- After restoring Castopod and its shared volume from a backup, the new **Reattach Shared Volume** action reconnects your media without copying them.`,
    es_ES: `Castopod sigue en la versión 1.15.7.

- **Almacenamiento de medios** ahora puede guardar tus medios en un volumen compartido: una carpeta del servidor, una unidad conectada o una carpeta compartida en red, sin necesidad de otro servicio. Concede el volumen a Castopod con acceso de Lectura/escritura en la página **Volúmenes compartidos** de Castopod, haz una copia de seguridad de Castopod y elígelo en **Almacenamiento de medios**. Mantén conectada la unidad o la carpeta compartida: mientras no esté disponible, Castopod se detiene con un mensaje y vuelve a iniciarse en cuanto esté de vuelta.
- Tras restaurar Castopod y su volumen compartido desde una copia de seguridad, la nueva acción **Volver a conectar un volumen compartido** recupera tus medios sin copiarlos.`,
    de_DE: `Castopod selbst bleibt bei 1.15.7.

- **Medienspeicher** kann deine Medien jetzt in einem freigegebenen Volume ablegen: einem Ordner auf dem Server, einem angeschlossenen Laufwerk oder einer Netzwerkfreigabe, ohne weiteren Dienst. Gib das Volume auf Castopods Seite **Freigegebene Volumes** mit Lesen/Schreiben für Castopod frei, sichere Castopod und wähle es dann in **Medienspeicher**. Halte das Laufwerk oder die Freigabe verbunden: Solange es offline ist, hält Castopod mit einer Meldung an und startet wieder, sobald es zurück ist.
- Nach der Wiederherstellung von Castopod und seinem freigegebenen Volume aus einer Sicherung verbindet die neue Aktion **Freigegebenes Volume erneut verbinden** deine Medien wieder, ohne sie zu kopieren.`,
    pl_PL: `Sam Castopod pozostaje w wersji 1.15.7.

- **Przechowywanie mediów** może teraz trzymać media w woluminie współdzielonym: folderze na serwerze, podłączonym dysku lub udziale sieciowym, bez innej usługi. Udostępnij wolumin usłudze Castopod z dostępem Odczyt/zapis na stronie **Woluminy współdzielone** usługi Castopod, zrób kopię zapasową Castopod i wybierz go w **Przechowywanie mediów**. Trzymaj dysk lub udział podłączony: gdy jest niedostępny, Castopod zatrzymuje się z komunikatem i uruchamia ponownie, gdy wróci.
- Po odtworzeniu Castopod i jego woluminu współdzielonego z kopii zapasowej nowa akcja **Podłącz ponownie wolumin współdzielony** przywraca dostęp do mediów bez ich kopiowania.`,
    fr_FR: `Castopod reste en version 1.15.7.

- **Stockage des médias** peut désormais conserver vos médias dans un volume partagé : un dossier du serveur, un disque connecté ou un partage réseau, sans autre service. Accordez le volume à Castopod avec l'accès Lecture/écriture sur la page **Volumes partagés** de Castopod, sauvegardez Castopod, puis choisissez-le dans **Stockage des médias**. Gardez le disque ou le partage connecté : tant qu'il est hors ligne, Castopod s'arrête avec un message et redémarre dès son retour.
- Après la restauration de Castopod et de son volume partagé depuis une sauvegarde, la nouvelle action **Rattacher un volume partagé** reconnecte vos médias sans les copier.`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
