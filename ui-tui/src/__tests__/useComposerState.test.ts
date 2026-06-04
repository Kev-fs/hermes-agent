import { describe, expect, it, vi } from 'vitest'

import { handleHotkeyPaste, looksLikeDroppedPath } from '../app/useComposerState.js'

describe('looksLikeDroppedPath', () => {
  it('recognizes macOS screenshot temp paths and file URIs', () => {
    expect(looksLikeDroppedPath('/var/folders/x/T/TemporaryItems/Screenshot\\ 2026-04-21\\ at\\ 1.04.43 PM.png')).toBe(
      true
    )
    expect(
      looksLikeDroppedPath('file:///var/folders/x/T/TemporaryItems/Screenshot%202026-04-21%20at%201.04.43%20PM.png')
    ).toBe(true)
  })

  it('rejects normal multiline or plain text paste', () => {
    expect(looksLikeDroppedPath('hello world')).toBe(false)
    expect(looksLikeDroppedPath('line one\nline two')).toBe(false)
  })

  it('recognizes common image file extensions', () => {
    expect(looksLikeDroppedPath('/Users/me/Desktop/photo.jpg')).toBe(true)
    expect(looksLikeDroppedPath('/Users/me/Desktop/diagram.png')).toBe(true)
    expect(looksLikeDroppedPath('/tmp/capture.webp')).toBe(true)
    expect(looksLikeDroppedPath('/tmp/image.gif')).toBe(true)
  })

  it('recognizes file:// URIs with various extensions', () => {
    expect(looksLikeDroppedPath('file:///home/user/doc.pdf')).toBe(true)
    expect(looksLikeDroppedPath('file:///tmp/screenshot.png')).toBe(true)
  })

  it('recognizes paths with spaces (not backslash-escaped)', () => {
    expect(looksLikeDroppedPath('/var/folders/x/T/TemporaryItems/Screenshot 2026-04-21 at 1.04.43 PM.png')).toBe(true)
  })

  it('rejects empty/whitespace-only input', () => {
    expect(looksLikeDroppedPath('')).toBe(false)
    expect(looksLikeDroppedPath('   ')).toBe(false)
    expect(looksLikeDroppedPath('\n')).toBe(false)
  })

  it('rejects URLs that are not file:// URIs', () => {
    expect(looksLikeDroppedPath('https://example.com/image.png')).toBe(false)
    expect(looksLikeDroppedPath('http://localhost/file.pdf')).toBe(false)
  })

  it('rejects short slash-like strings without path structure', () => {
    // No second '/' or '.' → not a plausible file path
    expect(looksLikeDroppedPath('/help')).toBe(false)
    expect(looksLikeDroppedPath('/model sonnet')).toBe(false)
    expect(looksLikeDroppedPath('/api')).toBe(false)
  })

  it('accepts absolute paths with directory separators or extensions', () => {
    expect(looksLikeDroppedPath('/usr/bin/test')).toBe(true)
    expect(looksLikeDroppedPath('/tmp/file.txt')).toBe(true)
    expect(looksLikeDroppedPath('/etc/hosts')).toBe(true) // has second /
  })
})

describe('handleHotkeyPaste', () => {
  it('attaches a local clipboard image before falling back to clipboard text', async () => {
    const attachClipboardImage = vi.fn().mockResolvedValue(true)
    const readNativeText = vi.fn().mockResolvedValue('caption from image source')
    const readOsc52Text = vi.fn().mockResolvedValue(null)
    const resolveText = vi.fn()

    const result = await handleHotkeyPaste({
      attachClipboardImage,
      preferOsc52: false,
      readNativeText,
      readOsc52Text,
      resolveText
    })

    expect(result).toBeNull()
    expect(attachClipboardImage).toHaveBeenCalledWith(true)
    expect(readNativeText).not.toHaveBeenCalled()
    expect(resolveText).not.toHaveBeenCalled()
  })

  it('keeps remote OSC52 text precedence before trying local clipboard image', async () => {
    const attachClipboardImage = vi.fn().mockResolvedValue(true)
    const readNativeText = vi.fn().mockResolvedValue(null)
    const readOsc52Text = vi.fn().mockResolvedValue('remote text')
    const resolveText = vi.fn().mockResolvedValue({ cursor: 11, value: 'remote text' })

    const result = await handleHotkeyPaste({
      attachClipboardImage,
      preferOsc52: true,
      readNativeText,
      readOsc52Text,
      resolveText
    })

    expect(result).toEqual({ cursor: 11, value: 'remote text' })
    expect(readOsc52Text).toHaveBeenCalledTimes(1)
    expect(attachClipboardImage).not.toHaveBeenCalled()
  })
})
