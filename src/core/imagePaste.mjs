const picture = (file) => file instanceof File && /^image\//i.test(file.type)
const editableSelector = 'input:not([type="file"]), textarea, select, [role="textbox"]'

export function pastedImage(event) {
  const target = event.target
  if (event.defaultPrevented || target?.isContentEditable || target?.closest?.(editableSelector)) return null
  const data = event.clipboardData
  if (!data) return null
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind !== 'file') continue
    const file = item.getAsFile()
    if (picture(file)) return file
  }
  return Array.from(data.files ?? []).find(picture) ?? null
}

export function listenForImagePaste(target, load, enabled = () => true) {
  const handler = (event) => {
    if (!enabled()) return
    const file = pastedImage(event)
    if (!file) return
    event.preventDefault()
    load(file)
  }
  target.addEventListener('paste', handler)
  return () => target.removeEventListener('paste', handler)
}
