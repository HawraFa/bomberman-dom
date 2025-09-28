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

  // Clear container
  container.innerHTML = '';
  
  // Render the virtual node
  const element = createDOMElement(vnode);
  container.appendChild(element);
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
  if (!oldVNode) {
    const newElement = createDOMElement(newVNode);
    container.appendChild(newElement);
  } else if (!newVNode) {
    container.innerHTML = '';
  } else if (changed(oldVNode, newVNode)) {
    container.innerHTML = '';
    const newElement = createDOMElement(newVNode);
    container.appendChild(newElement);
  } else if (newVNode.tag) {
    const element = container.firstChild;
    
    // Update props
    updateProps(element, oldVNode.props, newVNode.props);
    
    // Update events
    updateEvents(element, oldVNode.events, newVNode.events);
    
    // Update children
    const maxChildren = Math.max(
      oldVNode.children.length,
      newVNode.children.length
    );
    
    for (let i = 0; i < maxChildren; i++) {
      updateElement(
        oldVNode.children[i],
        newVNode.children[i],
        element
      );
    }
  }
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
