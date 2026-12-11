import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  describeStorage,
  incompleteMarker,
  internalStorage,
  isNextcloudFilesPath,
  isRelativePath,
  listStorageFolder,
  MediaStorage,
  parentOf,
  providerTitles,
  sameContainer,
  sameStorage,
  sharedGrant,
  sharedOffline,
} from '../mediaStorage'
import { sdk } from '../sdk'

const { InputSpec, Value, Variants } = sdk

const relativePattern = {
  regex: '^(?!/)(?!(.*/)?\\.\\.(/|$))[^/].*[^/]$|^[^/]$',
  description: i18n(
    'Must be a relative path, such as Castopod, with no leading or trailing / and no .. segments',
  ),
}

const folderSpec = (description: string, placeholder: string, extra = []) =>
  InputSpec.of({
    subfolder: Value.text({
      name: i18n('Folder'),
      description,
      required: true,
      default: placeholder,
      placeholder,
      patterns: [relativePattern, ...extra],
    }),
  })

export const inputSpec = InputSpec.of({
  storage: Value.union({
    name: i18n('Media Location'),
    description: i18n(
      'Where Castopod keeps all its media: episode audio, artwork, transcripts and video clips.',
    ),
    default: 'internal',
    variants: Variants.of({
      internal: { name: i18n('Internal storage'), spec: InputSpec.of({}) },
      nextexplorer: {
        name: providerTitles.nextexplorer,
        spec: folderSpec(
          i18n(
            'A new or empty folder, starting with its location. A top-level folder, such as Castopod, becomes its own location in NextExplorer; Files/Castopod is a folder inside the Files location.',
          ),
          'Castopod',
        ),
      },
      filebrowser: {
        name: providerTitles.filebrowser,
        spec: folderSpec(
          i18n(
            'A new or empty folder, such as Castopod. Its parent folder must already exist.',
          ),
          'Castopod',
        ),
      },
      nextcloud: {
        name: providerTitles.nextcloud,
        spec: InputSpec.of({
          subfolder: Value.text({
            name: i18n('Folder'),
            description: i18n(
              'A new or empty folder inside a Nextcloud account: data/<account>/files/<folder>, such as data/admin/files/Castopod for the account named admin.',
            ),
            required: true,
            default: 'data/admin/files/Castopod',
            placeholder: 'data/admin/files/Castopod',
            patterns: [
              relativePattern,
              {
                regex: '^data/[^/]+/files/[^/].*$',
                description: i18n(
                  "Must be inside a Nextcloud account's files, such as data/admin/files/Castopod",
                ),
              },
            ],
          }),
        }),
      },
      shared: {
        name: i18n('Shared volume'),
        spec: InputSpec.of({
          volume: Value.dynamicSelect(async ({ effects }) => {
            const grants = await sdk.getSharedVolumes(effects).once()
            const writable = grants.filter((g) => !g.readonly)
            return {
              name: i18n('Volume'),
              description: i18n(
                'A shared volume granted to Castopod with Read/write access: a folder on the server, an attached drive or a network share.',
              ),
              default: writable[0]?.id ?? null,
              values: Object.fromEntries(
                grants.map((g) => [
                  g.id,
                  g.readonly
                    ? i18n('${volume} (read-only)', { volume: g.name })
                    : g.name,
                ]),
              ),
              disabled: writable.length
                ? grants.filter((g) => g.readonly).map((g) => g.id)
                : i18n(
                    "No shared volume is granted to Castopod with Read/write access. Grant one on Castopod's Shared Volumes page in StartOS, then run this action again.",
                  ),
            }
          }),
          subfolder: Value.text({
            name: i18n('Folder'),
            description: i18n(
              'A new or empty folder inside the shared volume, such as Castopod. Its parent folder must already exist.',
            ),
            required: true,
            default: 'Castopod',
            placeholder: 'Castopod',
            patterns: [relativePattern],
          }),
        }),
      },
    }),
  }),
})

const toStorage = (
  input: typeof inputSpec._TYPE,
  volumeName: (id: string) => string,
): MediaStorage => {
  const { storage } = input
  if (storage.selection === 'internal') return internalStorage
  if (storage.selection === 'shared') {
    return {
      location: 'shared',
      volumeId: storage.value.volume,
      volumeName: volumeName(storage.value.volume),
      subfolder: storage.value.subfolder.trim(),
    }
  }
  return {
    location: storage.selection,
    subfolder: storage.value.subfolder.trim(),
  }
}

const result = (title: string, message: string) => ({
  version: '1' as const,
  title,
  message,
  result: null,
})

export const mediaStorage = sdk.Action.withInput(
  'media-storage',

  async ({ effects }) => ({
    name: i18n('Media Storage'),
    description: i18n(
      'Choose where Castopod keeps its media: its own storage, a folder in NextExplorer, FileBrowser Quantum or Nextcloud, or a folder in a shared volume. Existing media is copied to the new location when Castopod next starts.',
    ),
    warning: i18n(
      'Back up first. The new location needs room for a full copy of your media, and Castopod is unavailable while it copies. The old copy is kept. Media kept in another service is backed up by that service, and media in a shared volume is backed up with that volume, not by Castopod.',
    ),
    allowedStatuses: 'any',
    group: i18n('Media'),
    visibility: 'enabled',
  }),

  inputSpec,

  async ({ effects }) => {
    const store = await storeJson.read().once()
    const s = store?.mediaMove?.to ?? store?.mediaStorage ?? internalStorage
    return {
      storage:
        s.location === 'internal'
          ? { selection: 'internal' as const, value: {} }
          : s.location === 'shared'
            ? {
                selection: 'shared' as const,
                value: { volume: s.volumeId, subfolder: s.subfolder },
              }
            : { selection: s.location, value: { subfolder: s.subfolder } },
    }
  },

  async ({ effects, input }) => {
    const store = await storeJson.read().once()
    if (!store) throw new Error('Store not found')
    const grants = await sdk.getSharedVolumes(effects).once()
    const target = toStorage(
      input,
      (id) => grants.find((g) => g.id === id)?.name ?? id,
    )
    const active = store.mediaStorage

    if (target.location !== 'internal') {
      if (!isRelativePath(target.subfolder)) {
        throw new Error(
          i18n(
            'Must be a relative path, such as Castopod, with no leading or trailing / and no .. segments',
          ),
        )
      }
      if (
        target.location === 'nextcloud' &&
        !isNextcloudFilesPath(target.subfolder)
      ) {
        throw new Error(
          i18n(
            "Must be inside a Nextcloud account's files, such as data/admin/files/Castopod",
          ),
        )
      }
    }

    if (sameStorage(target, active)) {
      if (!store.mediaMove) {
        return result(
          i18n('Media Storage'),
          i18n('Castopod already keeps its media in ${location}.', {
            location: describeStorage(active),
          }),
        )
      }
      await storeJson.merge(effects, { mediaMove: null })
      return result(
        i18n('Media Storage'),
        i18n('The pending move was cancelled. Media stays in ${location}.', {
          location: describeStorage(active),
        }),
      )
    }

    // Where the media is now must be readable to copy from.
    const activeReachable =
      active.location === 'internal' ||
      (await listStorageFolder(effects, active, active.subfolder)) !== null
    if (!activeReachable) {
      if (target.location !== 'internal') {
        throw new Error(
          i18n(
            'The current media folder in ${location} cannot be reached, so its media cannot be copied. Restore it, or choose internal storage to fall back to the copy kept there.',
            { location: describeStorage(active) },
          ),
        )
      }
      // Recovery: fall back to whatever Castopod kept internally.
      await storeJson.merge(effects, {
        mediaStorage: internalStorage,
        mediaMove: null,
      })
      return result(
        i18n('Media Storage'),
        i18n(
          'The current media folder cannot be reached, so nothing was copied. Castopod now uses the media kept in its internal storage, which may be missing anything uploaded since media was moved out of it.',
        ),
      )
    }

    if (target.location !== 'internal') {
      if (target.location === 'shared') {
        const found = await sharedGrant(effects, target)
        if ('problem' in found) throw new Error(found.problem)
      }
      if (
        sameContainer(active, target) &&
        active.location !== 'internal' &&
        (target.subfolder.startsWith(`${active.subfolder}/`) ||
          active.subfolder.startsWith(`${target.subfolder}/`))
      ) {
        throw new Error(
          i18n(
            'The new folder cannot be inside the current media folder, or contain it.',
          ),
        )
      }
      const parent = parentOf(target.subfolder)
      if ((await listStorageFolder(effects, target, parent)) === null) {
        if (target.location === 'shared') {
          throw new Error(
            parent
              ? i18n(
                  'The folder "${parent}" was not found in the shared volume ${volume}.',
                  { parent, volume: target.volumeName },
                )
              : sharedOffline(target.volumeName),
          )
        }
        throw new Error(
          parent
            ? i18n(
                'The folder "${parent}" was not found in ${library}. Check the path, and that ${library} is installed.',
                { parent, library: providerTitles[target.location] },
              )
            : i18n('${library} is not installed.', {
                library: providerTitles[target.location],
              }),
        )
      }
      const existing = await listStorageFolder(
        effects,
        target,
        target.subfolder,
      )
      if (existing && existing.some((name) => name !== incompleteMarker)) {
        if (target.location === 'shared') {
          throw new Error(
            i18n(
              'The folder "${subfolder}" in the shared volume ${volume} is not empty. Choose a new or empty folder.',
              { subfolder: target.subfolder, volume: target.volumeName },
            ),
          )
        }
        throw new Error(
          i18n(
            'The folder "${subfolder}" in ${library} is not empty. Choose a new or empty folder.',
            {
              subfolder: target.subfolder,
              library: providerTitles[target.location],
            },
          ),
        )
      }
    }

    await storeJson.merge(effects, {
      mediaMove: { from: active, to: target, error: null },
    })
    return result(
      i18n('Media Storage'),
      i18n(
        'Media will be copied to ${location} before Castopod starts again; a running Castopod restarts now to do it. Watch the logs for progress. The copy in ${previous} is kept.',
        {
          location: describeStorage(target),
          previous: describeStorage(active),
        },
      ),
    )
  },
)
