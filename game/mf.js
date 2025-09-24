// ES module helper that exposes a convenient API using the mini-framework
// Maps to: mini-framework/framework/core/*

import { createElement as _createElement, render as _render } from '../mini-framework/framework/core/dom.js';
import { createState as _createState } from '../mini-framework/framework/core/state.js';
import { navigate as _navigate, onRouteChange as _onRouteChange, getCurrentPath as _getCurrentPath } from '../mini-framework/framework/core/router.js';
import { on as _on, off as _off, emit as _emit } from '../mini-framework/framework/core/events.js';

// h(tag, props, ...children) with event and style handling expected by app/components
export function h(tag, props = {}, ...children){
  const events = {};
  const regular = {};
  for (const [k,v] of Object.entries(props || {})){
    if (k.startsWith('on') && typeof v === 'function'){
      events[k.slice(2)] = v; // remove 'on'
    } else if (k === 'className') {
      regular['class'] = v;
    } else if (k === 'style' && v && typeof v === 'object'){
      // Convert style object to CSS string (supports CSS vars like --rows)
      regular.style = Object.entries(v).map(([sk, sv]) => `${sk}: ${sv}`).join('; ');
    } else {
      // Handle boolean/null attributes: omit when falsey (except 0), present when true
      if (v === false || v == null) {
        // omit attribute entirely
        continue;
      }
      if (v === true) {
        regular[k] = '';
      } else {
        regular[k] = v;
      }
    }
  }
  return _createElement(tag, regular, children.flat(), events);
}

export function createRenderer(root){
  return function renderTree(tree){
    _render(tree, root);
  };
}

export const createState = _createState;

export function createBus(){
  const hub = document.createElement('div');
  return {
    on: (evt, fn) => { _on(hub, evt, fn); return () => _off(hub, evt, fn); },
    emit: (evt, payload) => _emit(hub, evt, payload)
  };
}

export function createRouter(routes){
  const bus = createBus();
  function current(){ return _getCurrentPath(); }
  function match(path){ return routes[path] || routes['*']; }
  _onRouteChange((path)=> bus.emit('change', path));
  return { onChange: (fn)=>bus.on('change', fn), current, navigate:_navigate, match };
}
