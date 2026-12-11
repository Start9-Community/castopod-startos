import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.15.7:2',
  releaseNotes: {
    en_US: `Packaging update; Castopod itself stays at 1.15.7.

- Requires StartOS 0.4.3 or later
- Fixes package commands that could hang until they timed out
- Stopping the service no longer waits for a health check in progress
- The web health check now fails when Castopod returns an error`,
    es_ES: `Actualización del paquete; Castopod sigue en la versión 1.15.7.

- Requiere StartOS 0.4.3 o posterior
- Corrige comandos del paquete que podían quedarse colgados hasta agotar su tiempo de espera
- Detener el servicio ya no espera a que termine una comprobación de estado en curso
- La comprobación web ahora falla si Castopod devuelve un error`,
    de_DE: `Paketaktualisierung; Castopod selbst bleibt bei 1.15.7.

- Erfordert StartOS 0.4.3 oder neuer
- Behebt Paketbefehle, die bis zu ihrem Zeitlimit hängen bleiben konnten
- Das Stoppen des Dienstes wartet nicht mehr auf eine laufende Zustandsprüfung
- Die Web-Zustandsprüfung schlägt jetzt fehl, wenn Castopod einen Fehler zurückgibt`,
    pl_PL: `Aktualizacja pakietu; sam Castopod pozostaje w wersji 1.15.7.

- Wymaga StartOS 0.4.3 lub nowszego
- Naprawia polecenia pakietu, które mogły zawiesić się aż do upływu limitu czasu
- Zatrzymanie usługi nie czeka już na trwające sprawdzanie stanu
- Kontrola stanu interfejsu WWW kończy się teraz niepowodzeniem, gdy Castopod zwraca błąd`,
    fr_FR: `Mise à jour du paquet ; Castopod reste en version 1.15.7.

- Nécessite StartOS 0.4.3 ou version ultérieure
- Corrige des commandes du paquet qui pouvaient rester bloquées jusqu'à leur délai d'expiration
- L'arrêt du service n'attend plus la fin d'une vérification d'état en cours
- La vérification web échoue désormais si Castopod renvoie une erreur`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
