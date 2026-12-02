import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.15.7:0',
  releaseNotes: {
    en_US:
      'Updated Castopod to 1.15.7. A security release: it patches a PHP vulnerability (CVE-2026-115560) and brings no other changes. [Castopod 1.15.7 release notes](https://code.castopod.org/adaures/castopod/-/releases/v1.15.7)',
    es_ES:
      'Castopod actualizado a 1.15.7. Es una versión de seguridad: corrige una vulnerabilidad de PHP (CVE-2026-115560) y no incluye otros cambios. [Notas de la versión 1.15.7 de Castopod](https://code.castopod.org/adaures/castopod/-/releases/v1.15.7)',
    de_DE:
      'Castopod auf 1.15.7 aktualisiert. Ein Sicherheitsrelease: Es schließt eine PHP-Sicherheitslücke (CVE-2026-115560) und bringt keine weiteren Änderungen. [Versionshinweise zu Castopod 1.15.7](https://code.castopod.org/adaures/castopod/-/releases/v1.15.7)',
    pl_PL:
      'Zaktualizowano Castopod do wersji 1.15.7. To wydanie bezpieczeństwa: łata lukę w PHP (CVE-2026-115560) i nie wprowadza innych zmian. [Informacje o wydaniu Castopod 1.15.7](https://code.castopod.org/adaures/castopod/-/releases/v1.15.7)',
    fr_FR:
      'Castopod mis à jour vers la version 1.15.7. Une version de sécurité : elle corrige une vulnérabilité de PHP (CVE-2026-115560) et n’apporte aucun autre changement. [Notes de version de Castopod 1.15.7](https://code.castopod.org/adaures/castopod/-/releases/v1.15.7)',
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
