import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  describeStorage,
  requireMediaFolder,
  requireWritableGrant,
  sameStorage,
} from '../mediaStorage'
import { sdk } from '../sdk'
import { sharedVolumeSelect } from './mediaStorage'

const movePending = () =>
  i18n('A media move is pending. Let it finish or cancel it first.')

export const reattachSharedVolume = sdk.Action.withInput(
  'reattach-shared-volume',
  async ({ effects }) => {
    const state = await storeJson
      .read((s) => ({
        shared: s.mediaStorage.location === 'shared',
        copying: s.mediaMove?.error === null,
      }))
      .const(effects)
    return {
      name: i18n('Reattach Shared Volume'),
      description: i18n(
        'Use the existing media folder on a restored shared volume without copying any files.',
      ),
      warning: i18n(
        'Choose the volume with media from the same backup as Castopod. A failed move will be discarded.',
      ),
      allowedStatuses: 'any',
      group: i18n('Media'),
      visibility: !state?.shared
        ? 'hidden'
        : state.copying
          ? { disabled: movePending() }
          : 'enabled',
    }
  },
  sdk.InputSpec.of({ volume: sharedVolumeSelect }),
  async () => null,
  async ({ effects, input }) => {
    const store = await storeJson.read().once()
    const active = store?.mediaStorage
    if (active?.location !== 'shared') {
      throw new Error(
        i18n(
          'Castopod is not configured to use a shared volume for its media.',
        ),
      )
    }
    if (store?.mediaMove?.error === null) throw new Error(movePending())

    // The restored volume has a new ID and retains the saved folder path.
    const target = {
      ...active,
      volumeId: input.volume,
      volumeName: input.volume,
    }
    const grant = requireWritableGrant(
      target,
      await sdk.getSharedVolumes(effects).once(),
    )
    const restored = { ...target, volumeName: grant.name }
    await requireMediaFolder(effects, restored)

    await storeJson.update(effects, (current) => {
      if (!current || !sameStorage(current.mediaStorage, active)) {
        throw new Error(
          i18n('The media location changed. Open the action again.'),
        )
      }
      if (current.mediaMove?.error === null) throw new Error(movePending())
      return { ...current, mediaStorage: restored, mediaMove: null }
    })
    return {
      version: '1',
      title: i18n('Reattach Shared Volume'),
      message: i18n(
        'Castopod will use the existing media in ${location}. No media was copied.',
        { location: describeStorage(restored) },
      ),
      result: null,
    }
  },
)
