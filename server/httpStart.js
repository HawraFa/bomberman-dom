// HTTP server start with retry on EADDRINUSE
function startHttpServer(server, startPort, retries = 10){
  return new Promise((resolve, reject)=>{
    const onError = (err)=>{
      if (err && err.code === 'EADDRINUSE' && retries > 0){
        const nextPort = startPort + 1;
        console.warn(`Port ${startPort} in use, retrying on ${nextPort}...`);
        server.off('error', onError);
        startHttpServer(server, nextPort, retries - 1).then(resolve).catch(reject);
      } else {
        server.off('error', onError);
        reject(err);
      }
    };
    server.once('error', onError);
    server.listen(startPort, ()=>{
      server.off('error', onError);
      console.log('Server listening on http://localhost:'+startPort);
      resolve(startPort);
    });
  });
}

module.exports = { startHttpServer };
