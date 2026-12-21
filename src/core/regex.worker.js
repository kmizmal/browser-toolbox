import { matchRegex } from './regex.mjs'
self.onmessage = ({ data }) => {
  try { self.postMessage({ result: matchRegex(data) }) }
  catch (error) { self.postMessage({ error: error.message || '表达式无效' }) }
}
