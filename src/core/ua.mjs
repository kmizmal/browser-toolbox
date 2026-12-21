// Report only claims visible in the UA string, not inferred hardware or exact OS versions.
const browsers = [
  ['Microsoft Edge', /\b(?:Edg(?:A|iOS)?|Edge)\/([\d.]+)/i],
  ['Opera', /\b(?:OPR|OPiOS)\/([\d.]+)/i],
  ['Samsung Internet', /\bSamsungBrowser\/([\d.]+)/i],
  ['Firefox', /\b(?:Firefox|FxiOS)\/([\d.]+)/i],
  ['Chromium', /\bChromium\/([\d.]+)/i],
  ['Chrome', /\b(?:Chrome|CriOS)\/([\d.]+)/i],
  ['Safari', /\bVersion\/([\d.]+).*\bSafari\//i]
]

export function parseUa(value) {
  const ua = String(value ?? '').trim()
  let browser = '未识别'
  for (const [name, pattern] of browsers) {
    const match = ua.match(pattern)
    if (match) {
      browser = name + ' ' + match[1]
      break
    }
  }
  let os = '未识别', device = '未识别'
  if (/\biPad\b/i.test(ua)) { os = 'iPadOS / iOS'; device = '平板' }
  else if (/\biPhone\b|\biPod\b/i.test(ua)) { os = 'iOS'; device = '移动设备' }
  else if (/\bAndroid\b/i.test(ua)) { os = 'Android'; device = /\bMobile\b/i.test(ua) ? '移动设备' : '平板或其他 Android 设备' }
  else if (/\bWindows Phone\b/i.test(ua)) { os = 'Windows Phone'; device = '移动设备' }
  else {
    if (/\bWindows NT\b/i.test(ua)) os = 'Windows'
    else if (/\bCrOS\b/i.test(ua)) os = 'ChromeOS'
    else if (/\bMacintosh\b|\bMac OS X\b/i.test(ua)) os = 'macOS'
    else if (/\bLinux\b/i.test(ua)) os = 'Linux'
    if (os !== '未识别') device = '桌面类 UA'
  }
  return { browser, os, device }
}
