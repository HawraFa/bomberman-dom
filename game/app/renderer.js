// Render scheduling
export function createRenderScheduler(render, App) {
  let renderQueued = false;

  function scheduleRender(){
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(()=>{
      renderQueued = false;
      render(App());
    });
  }

  return scheduleRender;
}

export function setupRenderSubscriptions(store, router, scheduleRender) {

  const unsubStore = store.subscribe(scheduleRender);
  const unsubRouter = router.onChange(scheduleRender);
  const loadHandler = () => scheduleRender();
  window.addEventListener('load', loadHandler);

  scheduleRender();

  return { unsubStore, unsubRouter, loadHandler };
}
