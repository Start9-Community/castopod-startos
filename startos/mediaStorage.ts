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
  // A shared volume granted to Castopod: its stable id, its name when chosen
  // (for messages; the live name wins when known) and the folder inside it.
  z.looseObject({
    location: z.literal('shared'),
    volumeId: z.string(),
    volumeName: z.string(),
    subfolder: z.string(),
  }),
])
export type MediaStorage = z.infer<typeof storageShape>
export type SharedStorage = Extract<MediaStorage, { location: 'shared' }>
export type ProviderStorage = Extract<MediaStorage, { location: Provider }>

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

export const isNextcloudFilesPath = (subfolder: string) =>
  /^data\/[^/]+\/files\/[^/].*$/.test(subfolder)

export const isRelativePath = (subfolder: string) =>
  /^(?!\/)(?!(.*\/)?\.\.(\/|$))[^\0]+$/.test(subfolder) &&
  !subfolder.endsWith('/')

export const parentOf = (subfolder: string) => {
  const i = subfolder.lastIndexOf('/')
  return i === -1 ? null : subfolder.slice(0, i)
}

export const baseName = (subfolder: string) =>
  subfolder.slice(subfolder.lastIndexOf('/') + 1)

/** Mount a provider's storage, `subpath` relative to its volume root. */
export function mountProvider(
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
 * Mount `subpath` of any storage. A shared volume is an essential mount here:
 * if it is unavailable, building the subcontainer fails.
 */
export function mountStorage(
  mounts: ReturnType<typeof sdk.Mounts.of>,
  storage: Exclude<MediaStorage, { location: 'internal' }>,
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
export function mediaMounts(storage: MediaStorage) {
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

export const sharedTitle = (volume: string) =>
  i18n('Shared volume ${volume}', { volume })

/** The storage's name without its folder: a service, or a shared volume. */
export const storageTitle = (
  storage: Exclude<MediaStorage, { location: 'internal' }>,
) =>
  storage.location === 'shared'
    ? sharedTitle(storage.volumeName)
    : providerTitles[storage.location]

export const describeStorage = (storage: MediaStorage) =>
  storage.location === 'internal'
    ? i18n('Internal storage')
    : `${storageTitle(storage)}: ${storage.subfolder}`

/**
 * The grant of a shared volume, if Castopod can write media to it right now;
 * otherwise a translated message saying what the user has to do. `reactive`
 * subscribes the caller (main) to grant changes, so a revoked, reconnected or
 * renamed volume restarts it.
 */
export async function sharedGrant(
  effects: T.Effects,
  storage: SharedStorage,
  reactive = false,
): Promise<{ grant: T.GrantedSharedVolume } | { problem: string }> {
  const reader = sdk.getSharedVolumes(effects)
  const grants = reactive ? await reader.const() : await reader.once()
  const grant = grants.find((g) => g.id === storage.volumeId)
  const volume = grant?.name ?? storage.volumeName
  if (!grant) {
    return {
      problem: i18n(
        "The shared volume ${volume} is no longer granted to Castopod. Grant it again on Castopod's Shared Volumes page in StartOS, or run Media Storage to switch back to internal storage.",
        { volume },
      ),
    }
  }
  if (grant.readonly) {
    return {
      problem: i18n(
        "Castopod has read-only access to the shared volume ${volume}, but it writes its media there. Grant it Read/write access on Castopod's Shared Volumes page in StartOS.",
        { volume },
      ),
    }
  }
  if (grant.availability === 'unavailable') {
    return { problem: sharedOffline(volume) }
  }
  return { grant }
}

export const sharedOffline = (volume: string) =>
  i18n(
    'The shared volume ${volume} is offline. Reconnect its drive or network share; Castopod starts again once it is back.',
    { volume },
  )

/**
 * Whether files written to this storage should be created as root and then
 * handed to www-data. Internal storage and shared volumes on the data drive or
 * an attached drive start root-owned; provider storage is idmapped and a
 * network share fixes owners itself, so writes there are made as www-data.
 */
export const writesAsRoot = (
  storage: MediaStorage,
  kind?: T.GrantedSharedVolume['kind'],
) =>
  storage.location === 'internal' ||
  (storage.location === 'shared' && kind !== 'network')

/**
 * Lists a provider folder through a read-only mount. A read-only mount of a
 * missing folder fails (a read-write one would create it), so `null` means the
 * folder, or the whole provider, is not there.
 */
export async function listProviderFolder(
  effects: T.Effects,
  provider: Provider,
  subpath: string | null,
): Promise<string[] | null> {
  try {
    return await sdk.SubContainer.withTemp(
      effects,
      { imageId: 'castopod' },
      mountProvider(sdk.Mounts.of(), provider, subpath, '/check', true),
      'check-media-storage',
      async (sub) => {
        const res = await sub.execFail(['ls', '-A', '/check'])
        return String(res.stdout)
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
      },
    )
  } catch (e) {
    console.warn(e)
    return null
  }
}

/**
 * Lists a folder in a shared volume through a read-only mount of the volume
 * root. `null` means the folder is missing or the volume cannot be mounted.
 */
export async function listSharedFolder(
  effects: T.Effects,
  volumeId: string,
  subpath: string | null,
): Promise<string[] | null> {
  try {
    return await sdk.SubContainer.withTemp(
      effects,
      { imageId: 'castopod' },
      sdk.Mounts.of(),
      'check-media-storage',
      async (sub) => {
        const mounted = await sub.tryMountSharedVolume({
          id: volumeId,
          mountpoint: '/check',
          subpath: null,
          readonly: true,
        })
        if (mounted.kind === 'unavailable') return null
        const dir = subpath ? `/check/${subpath}` : '/check'
        const res = await sub.exec(
          ['sh', '-c', '[ -d "$1" ] && ls -A "$1"', 'sh', dir],
          { user: 'root' },
        )
        if (res.exitCode !== 0) return null
        return String(res.stdout)
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
      },
    )
  } catch (e) {
    console.warn(e)
    return null
  }
}

/** Lists a folder of external storage; `null` if it is not there. */
export const listStorageFolder = (
  effects: T.Effects,
  storage: Exclude<MediaStorage, { location: 'internal' }>,
  subpath: string | null,
) =>
  storage.location === 'shared'
    ? listSharedFolder(effects, storage.volumeId, subpath)
    : listProviderFolder(effects, storage.location, subpath)

/** Both external, in the same service or the same shared volume. */
export const sameContainer = (a: MediaStorage, b: MediaStorage) =>
  a.location !== 'internal' &&
  a.location === b.location &&
  (a.location !== 'shared' ||
    (b.location === 'shared' && a.volumeId === b.volumeId))

export const sameStorage = (a: MediaStorage, b: MediaStorage) =>
  a.location === b.location &&
  (a.location === 'internal' ||
    (b.location !== 'internal' &&
      sameContainer(a, b) &&
      a.subfolder === b.subfolder))

export const incompleteMarker = '.castopod-copy-incomplete'

// Copies the current media into the destination folder, which the script
// creates inside its (existing) parent. A destination left half-copied by an
// interrupted run carries the marker and is cleared and copied again.
const copyScript = `
set -eu
D="/dst-parent/$DST_NAME"
mkdir -p "$D"
if [ "$CLEAR_DST" = 1 ] || [ -e "$D/${incompleteMarker}" ]; then
  find "$D" -mindepth 1 -delete
fi
if [ -n "$(ls -A "$D")" ]; then
  echo "The destination folder is not empty" >&2
  exit 1
fi
touch "$D/${incompleteMarker}"
files=$(find /src -type f | wc -l)
size=$(du -sh /src | cut -f1)
echo "Copying $files media files ($size)"
cp -R --preserve=timestamps /src/. "$D/"
if [ "$(id -u)" = 0 ]; then chown -R www-data:www-data "$D"; fi
rm -f "$D/${incompleteMarker}"
sync
echo "Copied $files media files"
`

/**
 * Runs a queued move: copies the media, then makes the destination active.
 * `toKind` is the kind of the destination's shared volume, if it is one.
 */
export async function copyMedia(
  effects: T.Effects,
  move: MediaMove,
  toKind?: T.GrantedSharedVolume['kind'],
) {
  const { from, to } = move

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
      const res = await sub.exec(['sh', '-c', copyScript], {
        // Internal storage and local shared volumes are root-owned until
        // chowned; provider storage is idmapped, where only www-data can
        // create files, and a network share refuses chown.
        user: writesAsRoot(to, toKind) ? 'root' : 'www-data',
        env,
      })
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
