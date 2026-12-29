import { isIOS, isStandalone } from '../hooks/browser'

/**
 * Hands a file to the user. Installed iPhone apps use the share sheet, where "Save to Files" is
 * available. Everything else downloads. Returns false if the user cancelled the share sheet.
 */
export async function saveFile(name: string, content: string, type: string): Promise<boolean> {
  const file = new File([content], name, { type })
  if (isIOS() && isStandalone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
      // Sharing failed for another reason: fall through to a download.
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}

/** Asks the browser not to clear this app's data when the device runs low on space. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false
  } catch {
    return false
  }
}
