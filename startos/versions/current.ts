import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.15.8:0',
  releaseNotes: {
    en_US:
      'Updated Castopod to 1.15.8. A security release: its image moves to PHP 8.4.29 with the December 2026 PHP security fixes, and it brings no other changes. [Castopod 1.15.8 release notes](https://code.castopod.org/adaures/castopod/-/releases/v1.15.8)',
    es_ES:
      'Castopod actualizado a 1.15.8. Es una versión de seguridad: su imagen pasa a PHP 8.4.29 con las correcciones de seguridad de PHP de diciembre de 2026 y no incluye otros cambios. [Notas de la versión 1.15.8 de Castopod](https://code.castopod.org/adaures/castopod/-/releases/v1.15.8)',
    de_DE:
      'Castopod auf 1.15.8 aktualisiert. Ein Sicherheitsrelease: Das Image wechselt auf PHP 8.4.29 mit den PHP-Sicherheitskorrekturen vom Dezember 2026 und bringt keine weiteren Änderungen. [Versionshinweise zu Castopod 1.15.8](https://code.castopod.org/adaures/castopod/-/releases/v1.15.8)',
    pl_PL:
      'Zaktualizowano Castopod do wersji 1.15.8. To wydanie bezpieczeństwa: obraz przechodzi na PHP 8.4.29 z poprawkami bezpieczeństwa PHP z grudnia 2026 i nie wprowadza innych zmian. [Informacje o wydaniu Castopod 1.15.8](https://code.castopod.org/adaures/castopod/-/releases/v1.15.8)',
    fr_FR:
      'Castopod mis à jour vers la version 1.15.8. Une version de sécurité : son image passe à PHP 8.4.29 avec les correctifs de sécurité PHP de décembre 2026 et n’apporte aucun autre changement. [Notes de version de Castopod 1.15.8](https://code.castopod.org/adaures/castopod/-/releases/v1.15.8)',
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
