import { describe, expect, it } from 'vitest'
import { getExtensionStoreUrl } from './extension-store'

describe('getExtensionStoreUrl', () => {
  it('returns null when env is unset', () => {
    expect(getExtensionStoreUrl()).toBeNull()
  })
})
