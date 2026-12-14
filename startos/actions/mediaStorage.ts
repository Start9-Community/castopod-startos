import { T } from '@start9labs/start-sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  canonicalFolder,
  describeStorage,
  ExternalStorage,
  incompleteMarker,
  internalStorage,
  listStorageFolder,
  matchesMove,
  MediaMove,
  MediaStorage,
  nextcloudFilesPattern,
  overlapsMediaFolder,
  parentOf,
  providerTitles,
  relativeFolderPattern,
  requireWritableGrant,
  sameStorage,
  sharedOffline,
  sharedVolumeTitle,
} from '../mediaStorage'
import { sdk } from '../sdk'

const { InputSpec, Value, Variants } = sdk

const relativePattern = {
  regex: relativeFolderPattern.source,
  description: i18n(
    'Must be a relative path, such as Castopod, with no leading or trailing / and no .. segments',
  ),
}

const nextcloudPattern = {
  regex: nextcloudFilesPattern.source,
  description: i18n(
    "Must be inside a Nextcloud account's files, such as data/admin/files/Castopod",
  ),
}

const folderField = (
  description: string,
  placeholder: string,
  extra: (typeof relativePattern)[] = [],
) =>
  Value.text({
    name: i18n('Folder'),
    description,
    required: true,
    default: placeholder,
    placeholder,
    patterns: [relativePattern, ...extra],
  })

export const sharedVolumeSelect = Value.dynamicSelect(async ({ effects }) => {
  const grants = await sdk.getSharedVolumes(effects).once()
  const readOnly = grants.filter((g) => g.readonly).map((g) => g.id)
  return {
    name: i18n('Volume'),
    description: i18n(
      'A shared volume granted to Castopod with Read/write access: a folder on the server, an attached drive or a network share.',
    ),
    default: null,
    // StartOS resolves selections by label; labels must stay unique.
    values: Object.fromEntries(
      grants.map(({ id, name }) => [id, sharedVolumeTitle(name)]),
    ),
    disabled:
      readOnly.length < grants.length
        ? readOnly
        : i18n(
            "No shared volume is granted to Castopod with Read/write access. Grant one on Castopod's Shared Volumes page in StartOS, then run this action again.",
          ),
  }
})

const inputSpec = InputSpec.of({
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
        spec: InputSpec.of({
          subfolder: folderField(
            i18n(
              'A new or empty folder, starting with its location. A top-level folder, such as Castopod, becomes its own location in NextExplorer; Files/Castopod is a folder inside the Files location.',
            ),
            'Castopod',
          ),
        }),
      },
      filebrowser: {
        name: providerTitles.filebrowser,
        spec: InputSpec.of({
          subfolder: folderField(
            i18n(
              'A new or empty folder, such as Castopod. Its parent folder must already exist.',
            ),
            'Castopod',
          ),
        }),
      },
      nextcloud: {
        name: providerTitles.nextcloud,
        spec: InputSpec.of({
          subfolder: folderField(
            i18n(
              'A new or empty folder inside a Nextcloud account: data/<account>/files/<folder>, such as data/admin/files/Castopod for the account named admin.',
            ),
            'data/admin/files/Castopod',
            [nextcloudPattern],
          ),
        }),
      },
      shared: {
        name: i18n('Shared volume'),
        spec: InputSpec.of({
          volume: sharedVolumeSelect,
          subfolder: folderField(
            i18n(
              'A new or empty folder inside the shared volume, such as Castopod. Its parent folder must already exist.',
            ),
            'Castopod',
          ),
        }),
      },
    }),
  }),
})

function toStorage(
  storage: (typeof inputSpec._TYPE)['storage'],
  grants: readonly T.GrantedSharedVolume[],
): MediaStorage {
  if (storage.selection === 'internal') return internalStorage
  const path = storage.value.subfolder.trim()
  const subfolder = canonicalFolder(path)
  if (!relativeFolderPattern.test(path) || !subfolder) {
    throw new Error(relativePattern.description)
  }
  if (
    storage.selection === 'nextcloud' &&
    !nextcloudFilesPattern.test(subfolder)
  ) {
    throw new Error(nextcloudPattern.description)
  }
  if (storage.selection === 'shared') {
    const volumeId = storage.value.volume
    return {
      location: 'shared',
      volumeId,
      volumeName:
        grants.find((grant) => grant.id === volumeId)?.name ?? volumeId,
      subfolder,
    }
  }
  return { location: storage.selection, subfolder }
}

async function checkCopyDestination(
  effects: T.Effects,
  active: MediaStorage,
  target: ExternalStorage,
  queued: MediaMove | null,
) {
  if (overlapsMediaFolder(active, target)) {
    throw new Error(
      i18n(
        'The new folder cannot be inside the current media folder, or contain it.',
      ),
    )
  }

  const parent = parentOf(target.subfolder)
  if ((await listStorageFolder(effects, target, parent)) === null) {
    throw new Error(missingParent(target, parent))
  }

  const existing = await listStorageFolder(effects, target, target.subfolder)
  if (!existing?.length) return
  if (
    existing.includes(incompleteMarker) &&
    matchesMove(queued, active, target)
  ) {
    return
  }

  const { subfolder } = target
  throw new Error(
    target.location === 'shared'
      ? i18n(
          'The folder "${subfolder}" in the shared volume ${volume} is not empty. Choose a new or empty folder.',
          { subfolder, volume: target.volumeName },
        )
      : i18n(
          'The folder "${subfolder}" in ${library} is not empty. Choose a new or empty folder.',
          { subfolder, library: providerTitles[target.location] },
        ),
  )
}

function missingParent(target: ExternalStorage, parent: string | null) {
  if (target.location === 'shared') {
    return parent === null
      ? sharedOffline(target.volumeName)
      : i18n(
          'The folder "${parent}" was not found in the shared volume ${volume}.',
          { parent, volume: target.volumeName },
        )
  }
  const library = providerTitles[target.location]
  return parent === null
    ? i18n('${library} is not installed.', { library })
    : i18n(
        'The folder "${parent}" was not found in ${library}. Check the path, and that ${library} is installed.',
        { parent, library },
      )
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
    const grants =
      input.storage.selection === 'shared'
        ? await sdk.getSharedVolumes(effects).once()
        : []
    const target = toStorage(input.storage, grants)
    const active = store.mediaStorage
    const saveSelection = (changes: {
      mediaStorage?: MediaStorage
      mediaMove: MediaMove | null
    }) =>
      storeJson.update(effects, (current) => {
        if (!current || !sameStorage(current.mediaStorage, active)) {
          throw new Error(
            i18n('The media location changed. Open the action again.'),
          )
        }
        return { ...current, ...changes }
      })

    if (sameStorage(target, active)) {
      if (!store.mediaMove) {
        return result(
          i18n('Media Storage'),
          i18n('Castopod already keeps its media in ${location}.', {
            location: describeStorage(active),
          }),
        )
      }
      await saveSelection({ mediaMove: null })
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
      await saveSelection({ mediaStorage: internalStorage, mediaMove: null })
      return result(
        i18n('Media Storage'),
        i18n(
          'The current media folder cannot be reached, so nothing was copied. Castopod now uses the media kept in its internal storage, which may be missing anything uploaded since media was moved out of it.',
        ),
      )
    }

    if (target.location === 'shared') requireWritableGrant(target, grants)
    if (target.location !== 'internal') {
      await checkCopyDestination(effects, active, target, store.mediaMove)
    }

    await saveSelection({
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
