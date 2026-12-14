import { T, z } from '@start9labs/start-sdk'
import { i18n } from './i18n'
import { sdk } from './sdk'

/**
 * Where Castopod's media folder (/var/www/html/public/media) lives: the package's own
 * `main` volume, a folder inside NextExplorer, FileBrowser Quantum or
 * Nextcloud, or a folder in a StartOS shared volume. External storage is
 * mounted read-write, so uploads land there.
 */

export const providers = ['nextexplorer', 'filebrowser', 'nextcloud'] as const
export type Provider = (typeof providers)[number]

export const storageShape = z.discriminatedUnion('location', [
  z.looseObject({ location: z.literal('internal') }),
  z.looseObject({ location: z.enum(providers), subfolder: z.string() }),
  // The stable volume ID selects the mount; the saved name is for diagnostics.
  z.looseObject({
    location: z.literal('shared'),
    volumeId: z.string(),
    volumeName: z.string(),
    subfolder: z.string(),
  }),
])
export type MediaStorage = z.infer<typeof storageShape>
export type SharedStorage = Extract<MediaStorage, { location: 'shared' }>
export type ExternalStorage = Exclude<MediaStorage, { location: 'internal' }>

export const internalStorage: MediaStorage = { location: 'internal' }

// A queued copy, run before Castopod starts. `error` is set when it failed, so
// it is reported on each start instead of being retried in a loop.
export const moveShape = z.looseObject({
  from: storageShape,
  to: storageShape,
  error: z.string().nullable(),
})
export type MediaMove = z.infer<typeof moveShape>

// The real path. The image's /app is a symlink to /var/www/html, and StartOS
// creates mountpoints without following symlinks: mounting at /app/... fails
// with ENOTDIR.
export const mediaPath = '/var/www/html/public/media'
// Castopod's own media folder on the `main` volume.
export const internalSubpath = 'media'

export const providerTitles: Record<Provider, string> = {
  nextexplorer: 'NextExplorer',
  filebrowser: 'FileBrowser Quantum',
  nextcloud: 'Nextcloud',
}

// Local contracts for the providers' manifests: only their id and the volume
// mounted here. Their packages are not build dependencies.
type ProviderManifest<Id extends Provider, Volume extends string> = Omit<
  T.SDKManifest,
  'id' | 'volumes'
> & { id: Id; volumes: [Volume] }
type NextExplorerManifest = ProviderManifest<'nextexplorer', 'data'>
type FileBrowserManifest = ProviderManifest<'filebrowser', 'data'>
type NextcloudManifest = ProviderManifest<'nextcloud', 'nextcloud'>

// Castopod runs as www-data (33). NextExplorer and FileBrowser Quantum own
// their files as uid 1000, so their storage is idmapped 1000 -> 33, the same
// mapping Nextcloud uses when it mounts them. Nextcloud's files are already
// owned by www-data (33). In an idmapped mount, only mapped ids can create
// files, so writes there are made as www-data, never as root.
const providerIdmap = { idmap: [{ fromId: 1000, toId: 33 }] }

export const nextcloudFilesPattern = /^data\/[^/]+\/files\/[^/].*$/
export const relativeFolderPattern =
  /^(?!\/)(?!(?:.*\/)?\.\.(?:\/|$))[^\x00\r\n]*[^/\x00\r\n]$/

export const canonicalFolder = (subfolder: string) =>
  subfolder
    .split('/')
    .filter((part) => part && part !== '.')
    .join('/')

export const parentOf = (subfolder: string) => {
  const i = subfolder.lastIndexOf('/')
  return i === -1 ? null : subfolder.slice(0, i)
}

export const baseName = (subfolder: string) =>
  subfolder.slice(subfolder.lastIndexOf('/') + 1)

/** Mount a provider's storage, `subpath` relative to its volume root. */
function mountProvider(
  mounts: ReturnType<typeof sdk.Mounts.of>,
  provider: Provider,
  subpath: string | null,
  mountpoint: string,
  readonly: boolean,
) {
  switch (provider) {
    case 'nextexplorer':
      return mounts.mountDependency<NextExplorerManifest>({
        dependencyId: 'nextexplorer',
        volumeId: 'data',
        subpath,
        mountpoint,
        readonly,
        ...providerIdmap,
      })
    case 'filebrowser':
      return mounts.mountDependency<FileBrowserManifest>({
        dependencyId: 'filebrowser',
        volumeId: 'data',
        subpath,
        mountpoint,
        readonly,
        ...providerIdmap,
      })
    case 'nextcloud':
      return mounts.mountDependency<NextcloudManifest>({
        dependencyId: 'nextcloud',
        volumeId: 'nextcloud',
        subpath,
        mountpoint,
        readonly,
      })
  }
}

/**
 * Fails to mount an unavailable shared volume rather than exposing an empty folder.
 */
function mountStorage(
  mounts: ReturnType<typeof sdk.Mounts.of>,
  storage: ExternalStorage,
  subpath: string | null,
  mountpoint: string,
  readonly: boolean,
) {
  return storage.location === 'shared'
    ? mounts.mountSharedVolume({
        id: storage.volumeId,
        subpath,
        mountpoint,
        readonly,
      })
    : mountProvider(mounts, storage.location, subpath, mountpoint, readonly)
}

/** The media folder mount for the Castopod daemon. */
function mediaMounts(storage: MediaStorage) {
  const mounts = sdk.Mounts.of()
  return storage.location === 'internal'
    ? mounts.mountVolume({
        volume: sdk.volumes.main,
        subpath: internalSubpath,
        mountpoint: mediaPath,
        readonly: false,
      })
    : mountStorage(mounts, storage, storage.subfolder, mediaPath, false)
}

export const sharedVolumeTitle = (volume: string) =>
  i18n('Shared volume ${volume}', { volume })

const storageTitle = (storage: ExternalStorage) =>
  storage.location === 'shared'
    ? sharedVolumeTitle(storage.volumeName)
    : providerTitles[storage.location]

export const describeStorage = (storage: MediaStorage) =>
  storage.location === 'internal'
    ? i18n('Internal storage')
    : `${storageTitle(storage)}: ${storage.subfolder}`

export function requireWritableGrant(
  storage: SharedStorage,
  grants: readonly T.GrantedSharedVolume[],
): T.GrantedSharedVolume {
  const grant = grants.find((g) => g.id === storage.volumeId)
  if (!grant) {
    throw new Error(
      i18n(
        "The shared volume ${volume} is no longer granted to Castopod. Grant it again on Castopod's Shared Volumes page in StartOS, or run Media Storage to switch back to internal storage.",
        { volume: storage.volumeName },
      ),
    )
  }
  if (grant.readonly) {
    throw new Error(
      i18n(
        "Castopod has read-only access to the shared volume ${volume}, but it writes its media there. Grant it Read/write access on Castopod's Shared Volumes page in StartOS.",
        { volume: grant.name },
      ),
    )
  }
  if (grant.availability === 'unavailable') {
    throw new Error(sharedOffline(grant.name))
  }
  return grant
}

export const sharedOffline = (volume: string) =>
  i18n(
    'The shared volume ${volume} is offline. Reconnect its drive or network share; Castopod starts again once it is back.',
    { volume },
  )

type MediaUser = 'root' | 'www-data'

function writableMedia(
  storage: MediaStorage,
  grants: readonly T.GrantedSharedVolume[],
): { storage: MediaStorage; user: MediaUser } {
  if (storage.location === 'shared') {
    const grant = requireWritableGrant(storage, grants)
    return {
      storage: { ...storage, volumeName: grant.name },
      // Network shares retain their mount-assigned ownership.
      user: grant.kind === 'network' ? 'www-data' : 'root',
    }
  }
  return {
    storage,
    user: storage.location === 'internal' ? 'root' : 'www-data',
  }
}

/** Returns null if the folder cannot be listed without creating it. */
export async function listStorageFolder(
  effects: T.Effects,
  storage: ExternalStorage,
  subpath: string | null,
): Promise<string[] | null> {
  try {
    return await sdk.SubContainer.withTemp(
      effects,
      { imageId: 'castopod' },
      mountStorage(sdk.Mounts.of(), storage, subpath, '/check', true),
      'check-media-storage',
      async (sub) => {
        const res = await sub.execFail(['ls', '-1Ab', '--', '/check'], {
          user: storage.location === 'shared' ? 'root' : 'www-data',
        })
        return String(res.stdout).split('\n').filter(Boolean)
      },
    )
  } catch (e) {
    console.warn(e)
    return null
  }
}

export async function requireMediaFolder(
  effects: T.Effects,
  storage: ExternalStorage,
) {
  const contents = await listStorageFolder(effects, storage, storage.subfolder)
  if (contents === null) {
    throw new Error(
      storage.location === 'shared'
        ? i18n(
            'The media folder "${subfolder}" in the shared volume ${volume} cannot be reached.',
            { volume: storage.volumeName, subfolder: storage.subfolder },
          )
        : i18n(
            'Castopod stores its media in ${library}, but the folder "${subfolder}" cannot be reached. Install ${library} or restore the folder, or run Media Storage to switch back to internal storage.',
            {
              library: providerTitles[storage.location],
              subfolder: storage.subfolder,
            },
          ),
    )
  }
  if (contents.includes(incompleteMarker)) {
    throw new Error(
      i18n('The media copy in ${location} is incomplete.', {
        location: describeStorage(storage),
      }),
    )
  }
}

/** Never starts on an absent external folder or falls back to internal media. */
export async function prepareMediaStorage(
  effects: T.Effects,
  selected: MediaStorage,
) {
  const grants =
    selected.location === 'shared'
      ? await sdk.getSharedVolumes(effects).const()
      : []
  const { storage, user } = writableMedia(selected, grants)
  if (storage.location !== 'internal')
    await requireMediaFolder(effects, storage)
  return { mounts: mediaMounts(storage), user }
}

const sameContainer = (a: MediaStorage, b: MediaStorage) =>
  a.location !== 'internal' &&
  a.location === b.location &&
  (a.location !== 'shared' ||
    (b.location === 'shared' && a.volumeId === b.volumeId))

export const sameStorage = (a: MediaStorage, b: MediaStorage) =>
  a.location === b.location &&
  (a.location === 'internal' ||
    (b.location !== 'internal' &&
      sameContainer(a, b) &&
      canonicalFolder(a.subfolder) === canonicalFolder(b.subfolder)))

export const matchesMove = (
  move: MediaMove | null,
  from: MediaStorage,
  to: MediaStorage,
) => move !== null && sameStorage(move.from, from) && sameStorage(move.to, to)

export function overlapsMediaFolder(
  active: MediaStorage,
  target: ExternalStorage,
) {
  if (active.location === 'internal' || !sameContainer(active, target)) {
    return false
  }
  const from = canonicalFolder(active.subfolder)
  const to = canonicalFolder(target.subfolder)
  return !from || !to || from.startsWith(`${to}/`) || to.startsWith(`${from}/`)
}

export const incompleteMarker = '.castopod-copy-incomplete'

// Copies the current media into the destination folder, which the script
// creates inside its (existing) parent. A destination left half-copied by an
// interrupted run carries the marker and is cleared and copied again.
const copyScript = `
set -eu
D="/dst-parent/$DST_NAME"
if [ -L "$D" ]; then
  echo "The destination folder is a symbolic link" >&2
  exit 1
fi
mkdir -p "$D"
if [ "$CLEAR_DST" = 1 ] || [ -e "$D/${incompleteMarker}" ]; then
  find "$D" -mindepth 1 -delete
fi
contents=$(ls -A "$D")
if [ -n "$contents" ]; then
  echo "The destination folder is not empty" >&2
  exit 1
fi
touch "$D/${incompleteMarker}"
files=$(find /src -type f | wc -l)
size=$(du -sh /src | cut -f1)
echo "Copying $files media files ($size)"
# A writable share need not allow explicit timestamps.
set -- -R
if touch -m -d @0 "$D/${incompleteMarker}" 2>/dev/null; then
  set -- "$@" --preserve=timestamps
fi
cp "$@" /src/. "$D/"
if [ "$(id -u)" = 0 ]; then chown -R www-data:www-data "$D"; fi
sync
rm -f "$D/${incompleteMarker}"
echo "Copied $files media files"
`

export async function copyMedia(effects: T.Effects, { from, to }: MediaMove) {
  const grants =
    to.location === 'shared' ? await sdk.getSharedVolumes(effects).once() : []
  const { user } = writableMedia(to, grants)

  let mounts =
    from.location === 'internal'
      ? sdk.Mounts.of().mountVolume({
          volume: sdk.volumes.main,
          subpath: internalSubpath,
          mountpoint: '/src',
          // read-write so a media folder that was never created is
          // created (empty) instead of failing the mount
          readonly: false,
        })
      : mountStorage(sdk.Mounts.of(), from, from.subfolder, '/src', true)

  mounts =
    to.location === 'internal'
      ? mounts.mountVolume({
          volume: sdk.volumes.main,
          subpath: null,
          mountpoint: '/dst-parent',
          readonly: false,
        })
      : mountStorage(mounts, to, parentOf(to.subfolder), '/dst-parent', false)

  const env = {
    DST_NAME:
      to.location === 'internal' ? internalSubpath : baseName(to.subfolder),
    // Castopod's internal folder only holds a copy kept from before an
    // earlier move; the source is current, so it is replaced.
    CLEAR_DST: to.location === 'internal' ? '1' : '0',
  }

  await sdk.SubContainer.withTemp(
    effects,
    { imageId: 'castopod' },
    mounts,
    'media-copy',
    async (sub) => {
      const res = await sub.exec(['sh', '-c', copyScript], { user, env })
      const out = String(res.stdout).trim()
      if (out) console.info(out)
      if (res.exitCode !== 0) {
        throw new Error(
          String(res.stderr).trim() || `exit code ${res.exitCode}`,
        )
      }
    },
  )
}
