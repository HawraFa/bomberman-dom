const path = require('path');
const net = require('net');
const livereload = require('livereload');

function isPortAvailable(port){
  return new Promise((resolve)=>{
    const tester = net.createServer()
      .once('error', (err)=>{ if (err && err.code === 'EADDRINUSE') resolve(false); else resolve(false); })
      .once('listening', ()=>{ tester.close(()=>resolve(true)); })
      .listen(port, '0.0.0.0');
  });
}

function startLiveReload({ LR_PORT, ENABLE_LR, rootDir }){
  try {
    if (!ENABLE_LR){
      console.log('LiveReload disabled via ENABLE_LR=false');
      return;
    }
    isPortAvailable(LR_PORT).then((available)=>{
      if (!available){
        console.warn(`LiveReload port ${LR_PORT} in use; skipping LiveReload.`);
        return;
      }
      const liveReloadServer = livereload.createServer({
        exts: ['html','css','js'],
        delay: 100,
        port: LR_PORT,
      });
      liveReloadServer.server.on('error', (e)=>{
        if (e && e.code === 'EADDRINUSE'){
          console.warn(`LiveReload port ${LR_PORT} became busy; disabling LiveReload.`);
        } else {
          console.warn('LiveReload encountered an error:', e?.message || e);
        }
      });
      liveReloadServer.watch(rootDir);
      liveReloadServer.server.once('connection', () => {
        setTimeout(() => liveReloadServer.refresh('/'), 50);
      });
      console.log('LiveReload server is running');
    }).catch(()=>{
      console.warn('LiveReload port check failed; skipping LiveReload.');
    });
  } catch (e) {
    console.warn('LiveReload not active (optional). Install dev deps to enable.');
  }
}

module.exports = { startLiveReload };
