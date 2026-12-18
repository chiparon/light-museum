import { createScanner } from './optics.js'

const handle = createScanner(data => postMessage(data))
onmessage = e => handle(e.data)
