const PREV_VNODE = Symbol('prevVNode');

export function createElement(tag, props = {}, children = [], events = {}) {
  return {
    tag,
    props,
    children: Array.isArray(children) ? children : [children],
    events
  };
}

export function render(vnode, container) {
  if (!container) return;
  const t0 = performance.now();

  const prev = container[PREV_VNODE];
  if (!prev) {
    container.innerHTML = '';
    container.appendChild(createDOMElement(vnode));
  } else {
    patch(container, prev, vnode, 0);
  }
  container[PREV_VNODE] = vnode;

  const t1 = performance.now();
  if (t1 - t0 > 5) console.log(`[DOM RENDER] ${(t1-t0).toFixed(2)}ms`);
}

function createDOMElement(vnode) {
  if (typeof vnode === 'string') {
    return document.createTextNode(vnode);
  }

  // Handle null/undefined vnodes
  if (!vnode) {
    return document.createTextNode('');
  }

  const { tag, props, children, events } = vnode;
  
  // Create element
  const element = document.createElement(tag);
  
  // Set properties/attributes
  for (const [key, value] of Object.entries(props)) {
    if (key === 'className') {
      element.className = value;
    } else if (key === 'textContent') {
      element.textContent = value;
    } else {
      element.setAttribute(key, value);
    }
  }
  
  // Add event listeners
  for (const [event, handler] of Object.entries(events)) {
    element.addEventListener(event, handler);
  }
  
  // Render children - filter out null/undefined children
  children.filter(child => child != null).forEach(child => {
    element.appendChild(createDOMElement(child));
  });
  
  return element;
}

export function updateElement(oldVNode, newVNode, container) {
  patch(container, oldVNode, newVNode, 0);
}

function changed(oldVNode, newVNode) {
  return (
    typeof oldVNode !== typeof newVNode ||
    (typeof oldVNode === 'string' && oldVNode !== newVNode) ||
    oldVNode.tag !== newVNode.tag
  );
}

function updateProps(element, oldProps = {}, newProps = {}) {
  // Remove old props
  for (const name of Object.keys(oldProps)) {
    if (!(name in newProps)) {
      if (name === 'className') {
        element.className = '';
      } else {
        element.removeAttribute(name);
      }
    }
  }
  
  // Set new props
  for (const [name, value] of Object.entries(newProps)) {
    if (name === 'className') {
      element.className = value;
    } else if (name === 'textContent') {
      element.textContent = value;
    } else if (oldProps[name] !== value) {
      element.setAttribute(name, value);
    }
  }
}

function patch(container, oldVNode, newVNode, index = 0) {
  const existingNode = container.childNodes[index] || null;

  if (oldVNode == null && newVNode == null) {
    return;
  }

  if (oldVNode == null) {
    const node = createDOMElement(newVNode);
    if (existingNode) {
      container.insertBefore(node, existingNode);
    } else {
      container.appendChild(node);
    }
    return;
  }

  if (newVNode == null) {
    if (existingNode) container.removeChild(existingNode);
    return;
  }

  if (changed(oldVNode, newVNode)) {
    const node = createDOMElement(newVNode);
    if (existingNode) {
      container.replaceChild(node, existingNode);
    } else {
      container.appendChild(node);
    }
    return;
  }

  if (typeof newVNode === 'string') {
    if (existingNode && existingNode.nodeType === (typeof Node !== 'undefined' ? Node.TEXT_NODE : 3) && existingNode.nodeValue !== newVNode) {
      existingNode.nodeValue = newVNode;
    }
    return;
  }

  const targetNode = existingNode || container.appendChild(createDOMElement(newVNode));

  updateProps(targetNode, oldVNode.props, newVNode.props);
  updateEvents(targetNode, oldVNode.events, newVNode.events);

  // IMPORTANT: filter out null/undefined children so indices align with real DOM nodes.
  // createDOMElement() already skips null children on initial mount; we must mirror that here.
  const oldChildren = (oldVNode.children || []).filter(c => c != null);
  const newChildren = (newVNode.children || []).filter(c => c != null);
  const shared = Math.min(oldChildren.length, newChildren.length);
  for (let i = 0; i < shared; i++) {
    patch(targetNode, oldChildren[i], newChildren[i], i);
  }
  for (let i = shared; i < newChildren.length; i++) {
    patch(targetNode, null, newChildren[i], i);
  }
  for (let i = oldChildren.length - 1; i >= newChildren.length; i--) {
    patch(targetNode, oldChildren[i], null, i);
  }
}

function updateEvents(element, oldEvents = {}, newEvents = {}) {
  // Remove old events
  for (const name of Object.keys(oldEvents)) {
    if (!(name in newEvents)) {
      element.removeEventListener(name, oldEvents[name]);
    }
  }
  
  // Add new events
  for (const [name, handler] of Object.entries(newEvents)) {
    if (oldEvents[name] !== handler) {
      if (oldEvents[name]) {
        element.removeEventListener(name, oldEvents[name]);
      }
      element.addEventListener(name, handler);
    }
  }
}
