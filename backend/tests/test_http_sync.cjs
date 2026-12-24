// Exercise the real typed HTTP adapter, with controlled transport completion
// order; does not need a browser, network or live server.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { stripTypeScriptTypes } = require('node:module')
const turn = () => new Promise(resolve => setImmediate(resolve))
async function until(predicate) {
  for (let i=0;i<100;i++) {
    if (predicate()) return
    await turn()
  }
  throw Error('Timed out waiting for simulated transport')
}
;(async () => {
  const values = new Map()
  global.localStorage = { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) }
  global.location = { origin: 'http://127.0.0.1:8000' }
  const sockets = [], pending = []
  global.WebSocket = class {
    constructor(url) { this.url=url; sockets.push(this) }
    send() {}
    close() { this.onclose?.({code:1006}) }
    frame(state) { this.onmessage?.({data:JSON.stringify(state)}) }
  }
  global.fetch = async (url, opts) => {
    if (url.endsWith('/session/guest')) return Response.json({token:'test-only-session',user:null})
    if (url.endsWith('/actions')) {
      const body=JSON.parse(opts.body)
      return new Promise(resolve => pending.push({body,answer:result=>resolve(Response.json(result))}))
    }
    throw Error('Unexpected mocked request: '+url)
  }
  // Vite normally injects import.meta.env. Replace that build-time expression
  // only, then transform the actual adapter using Node 22.13+ TypeScript support.
  const source=fs.readFileSync(path.join(__dirname,'../../src/api/http.ts'),'utf8')
  const js=stripTypeScriptTypes(source.replace('import.meta.env.VITE_API_URL',JSON.stringify('http://127.0.0.1:8000')), {mode:'transform'})
  const {httpApi:api}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
  const state=(version,stones=[],connection='online')=>({id:'test',version,phase:'active',myColor:'black',connection,stones,clockAt:123})
  const observed=[]
  const stop=api.games.subscribe('test',g=>observed.push(g))
  try {
    await until(()=>sockets.length===1)
    const socket=sockets[0]
    socket.onopen()
    socket.frame(state(1))
    const first=api.games.playMove('test',{x:0,y:0})
    await until(()=>pending.length===1)
    assert.equal(pending[0].body.version,1)
    pending.shift().answer({ok:true,game:state(2,['black'])})
    assert.equal((await first).ok,true)
    assert.deepEqual(observed.at(-1).stones,['black'],'HTTP response not published')
    socket.frame(state(1)) // delayed older WS message
    assert.deepEqual(observed.at(-1).stones,['black'],'WS rolled back HTTP state')
    socket.frame(state(3,['black','white']))
    const second=api.games.playMove('test',{x:1,y:1})
    await until(()=>pending.length===1)
    assert.equal(pending[0].body.version,3)
    socket.frame(state(5,['black','white','black','white']))
    pending.shift().answer({ok:true,game:state(4,['black','white','black'])})
    assert.equal((await second).ok,true)
    assert.equal(observed.at(-1).version,5,'HTTP rolled back WS state')
    assert.equal(observed.at(-1).stones.length,4)
    const third=api.games.playMove('test',{x:2,y:2})
    await until(()=>pending.length===1)
    socket.close()
    assert.equal(observed.at(-1).connection,'lost')
    pending.shift().answer({ok:true,game:state(6,['black','white','black','white','black'])})
    await third
    assert.equal(observed.at(-1).version,6)
    assert.equal(observed.at(-1).connection,'lost','HTTP incorrectly simulated socket recovery')
    console.log('PASS: HTTP confirmation, stale WS and HTTP responses, preserved socket loss, latest version in requests')
  } finally { stop() }
})().catch(error=>{console.error(error);process.exitCode=1})
