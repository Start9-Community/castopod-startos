import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.15.7:2',
  releaseNotes: {
    en_US: `Packaging update; Castopod itself stays at 1.15.7.

- Requires StartOS 0.4.3 or later
- After a backup is restored, the service no longer waits forever for its database
- Fixes package commands that could hang until they timed out
- Stopping the service no longer waits for a health check in progress`,
    es_ES: `Actualización del paquete; Castopod sigue en la versión 1.15.7.

- Requiere StartOS 0.4.3 o posterior
- Tras restaurar una copia de seguridad, el servicio ya no espera indefinidamente a su base de datos
- Corrige comandos del paquete que podían quedarse colgados hasta agotar su tiempo de espera
- Detener el servicio ya no espera a que termine una comprobación de estado en curso`,
    de_DE: `Paketaktualisierung; Castopod selbst bleibt bei 1.15.7.

- Erfordert StartOS 0.4.3 oder neuer
- Nach dem Wiederherstellen einer Sicherung wartet der Dienst nicht mehr endlos auf seine Datenbank
- Behebt Paketbefehle, die bis zu ihrem Zeitlimit hängen bleiben konnten
- Das Stoppen des Dienstes wartet nicht mehr auf eine laufende Zustandsprüfung`,
    pl_PL: `Aktualizacja pakietu; sam Castopod pozostaje w wersji 1.15.7.

- Wymaga StartOS 0.4.3 lub nowszego
- Po przywróceniu kopii zapasowej usługa nie czeka już bez końca na swoją bazę danych
- Naprawia polecenia pakietu, które mogły zawiesić się aż do upływu limitu czasu
- Zatrzymanie usługi nie czeka już na trwające sprawdzanie stanu`,
    fr_FR: `Mise à jour du paquet ; Castopod reste en version 1.15.7.

- Nécessite StartOS 0.4.3 ou version ultérieure
- Après la restauration d'une sauvegarde, le service n'attend plus indéfiniment sa base de données
- Corrige des commandes du paquet qui pouvaient rester bloquées jusqu'à leur délai d'expiration
- L'arrêt du service n'attend plus la fin d'une vérification d'état en cours`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
