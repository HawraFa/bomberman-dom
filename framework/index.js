/* Mini Framework: DOM abstraction, simple diff renderer, router, store, and event bus */
(function(global){
  // h(tag, props, ...children)
  function h(tag, props, ...children){
    return { tag, props: props || {}, children: children.flat() };
  }

  // Create real DOM element from VNode
  function createElement(vnode){
    if (vnode == null || vnode === false) return document.createComment('empty');
    if (typeof vnode === 'string' || typeof vnode === 'number') {
      return document.createTextNode(String(vnode));
    }
    const el = document.createElement(vnode.tag);
    setProps(el, vnode.props);
    vnode.children.forEach(child => el.appendChild(createElement(child)));
    return el;
  }

  function setProp(el, name, value){
    if (name === 'className') name = 'class';
    if (name === 'style' && typeof value === 'object'){
      Object.assign(el.style, value);
      return;
    }
    if (name.startsWith('on') && typeof value === 'function'){
      const evt = name.slice(2).toLowerCase();
      el.__listeners = el.__listeners || {};
      if (el.__listeners[evt]) el.removeEventListener(evt, el.__listeners[evt]);
      el.__listeners[evt] = value;
      el.addEventListener(evt, value);
      return;
    }
    if (value == null || value === false){
      el.removeAttribute(name);
    } else {
      el.setAttribute(name, value === true ? '' : value);
    }
  }

  function setProps(el, props){
    Object.keys(props || {}).forEach(k => setProp(el, k, props[k]));
  }

  function changed(a, b){
    return typeof a !== typeof b ||
           (typeof a === 'string' && a !== b) ||
           a.tag !== b.tag;
  }

  function updateElement(parent, newVNode, oldVNode, index=0){
    const existing = parent.childNodes[index];
    if (!oldVNode){
      parent.appendChild(createElement(newVNode));
    } else if (!newVNode){
      parent.removeChild(existing);
    } else if (changed(newVNode, oldVNode)){
      parent.replaceChild(createElement(newVNode), existing);
    } else if (newVNode.tag){
      // update props
      patchProps(existing, newVNode.props, oldVNode.props);
      const newLength = newVNode.children.length;
      const oldLength = oldVNode.children.length;
      for (let i=0; i<Math.max(newLength, oldLength); i++){
        updateElement(existing, newVNode.children[i], oldVNode.children[i], i);
      }
    }
  }

  function patchProps(el, newProps={}, oldProps={}){
    // remove old
    Object.keys(oldProps).forEach(name => {
      if (!(name in newProps)) setProp(el, name, null);
    });
    // set new
    Object.keys(newProps).forEach(name => {
      if (newProps[name] !== oldProps[name]) setProp(el, name, newProps[name]);
    });
  }

  function createRenderer(root){
    let oldTree = null;
    return function render(tree){
      if (oldTree == null){
        root.innerHTML = '';
        root.appendChild(createElement(tree));
      } else {
        updateElement(root, tree, oldTree, 0);
      }
      oldTree = tree;
    };
  }

  // Simple store
  function createStore(initial){
    let state = initial;
    const listeners = new Set();
    return {
      getState: () => state,
      setState: (updater) => {
        const next = typeof updater === 'function' ? updater(state) : updater;
        state = Object.freeze({ ...state, ...next });
        listeners.forEach(l => l(state));
      },
      subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }
    };
  }

  // Event bus
  function createBus(){
    const map = new Map();
    return {
      on: (evt, fn) => { if(!map.has(evt)) map.set(evt, new Set()); map.get(evt).add(fn); return () => map.get(evt).delete(fn); },
      emit: (evt, payload) => { (map.get(evt) || []).forEach(fn => fn(payload)); }
    };
  }

  // Router (hash-based)
  function createRouter(routes){
    const bus = createBus();
    function current(){
      const hash = location.hash.replace(/^#/, '') || '/';
      return hash;
    }
    function onChange(){ bus.emit('change', current()); }
    window.addEventListener('hashchange', onChange);
    window.addEventListener('load', onChange);
    function navigate(path){ if (location.hash !== `#${path}`) location.hash = path; }
    function match(path){ return routes[path] || routes['*']; }
    return { onChange: (fn)=>bus.on('change', fn), current, navigate, match };
  }

  // Export
  global.MF = { h, createRenderer, createStore, createBus, createRouter };
})(window);
