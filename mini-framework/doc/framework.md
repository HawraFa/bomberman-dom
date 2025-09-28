# 🧠 Mini Framework Documentation

## 🔧 Features

This framework provides:

- **DOM Abstraction** – Create and manipulate UI elements using JS objects.
- **Routing System** – Sync UI with URL paths.
- **State Management** – Global state that components can react to.
- **Custom Event Handling** – Unified event system without `addEventListener`.

## 🧱 Creating Elements

Use the `createElement` function to create elements.

```js
import { createElement } from '../framework/index.js';

// vnode shape: { tag, props, children, events }
const button = createElement(
  'button',
  { className: 'btn', id: 'primary', title: 'Click!' },
  ['Click Me'],
  { click: () => console.log('clicked') }
);
```

Notes:
- `props.className` sets the element class. `props.textContent` sets text.
- Any other `props` become attributes.
- `children` can be a string, a vnode, or an array. `null`/`undefined` are ignored.
- `events` is a map where keys are event names and values are handlers.

## 🖼️ Rendering

Use `render(vnode, container)` to mount the UI into a DOM node. It clears the container and appends new DOM built from the vnode.

```js
import { render, createElement } from '../framework/index.js';

const app = createElement('div', { className: 'app' }, [
  createElement('h1', { textContent: 'Hello' }),
  createElement('p', { textContent: 'Welcome!' })
]);

render(app, document.getElementById('root'));
```

### Updating the DOM
`updateElement(oldVNode, newVNode, container)` performs a minimal update when possible. If the node `tag` or primitive type changes, the container is replaced; otherwise props, events, and children are updated in-place.

```js
import { updateElement } from '../framework/index.js';

let view = createElement('p', { textContent: 'Count: 0' });
render(view, root);

// later
const next = createElement('p', { textContent: 'Count: 1' });
updateElement(view, next, root);
view = next;
```

Props handling:
- `className` maps to `element.className`.
- `textContent` maps to `element.textContent`.
- Other keys are set as attributes; removed when absent in new props.

Event handling:
- Old listeners not present in the new vnode are removed.
- Changed listeners are updated.

## 🗺️ Router

The router is hash-based. The current path is `window.location.hash.slice(1)` with `/` as the default. It reacts to `hashchange` and notifies subscribers.

API:
- `navigate(path)` – updates `location.hash` and notifies listeners.
- `onRouteChange(cb)` – subscribe to path changes; `cb(path)` is called.
- `getCurrentPath()` – returns the current path string.

```js
import { navigate, onRouteChange, getCurrentPath } from '../framework/index.js';

onRouteChange((path) => {
  console.log('Route changed to:', path);
});

// Go to /about
navigate('/about');
console.log(getCurrentPath()); // '/about'
```

Behavior:
- On first load without a hash, it navigates to `/`.
- On `hashchange`, subscribers are notified with the new path.
- Upon subscribing with `onRouteChange`, your callback is invoked immediately with the current path.

## 🧭 State Management

Create a global-ish store with `createState(initial)`.

API:
- `getState()` – returns the current state object.
- `setState(partial)` – shallow-merges into state and notifies listeners.
- `subscribe(listener)` – adds a listener; returns an `unsubscribe()` function.

```js
import { createState } from '../framework/index.js';

const counter = createState({ count: 0 });

const unsubscribe = counter.subscribe((s) => {
  console.log('state updated:', s);
});

counter.setState({ count: counter.getState().count + 1 });
unsubscribe();
```

## 🎛️ Event Utilities

Lightweight helpers wrap DOM events:

- `on(element, event, handler)`
- `off(element, event, handler)`
- `emit(element, event, detail)` – dispatches `CustomEvent` with `detail`.

```js
import { on, off, emit } from '../framework/index.js';

const btn = document.querySelector('#btn');
function handler(e) { console.log('clicked', e); }

on(btn, 'click', handler);
emit(btn, 'click', { via: 'programmatic' });
off(btn, 'click', handler);
```

## 🔗 End-to-End Example

Counter with routing to toggle a details page:

```js
import {
  createElement,
  render,
  updateElement,
  createState,
  navigate,
  onRouteChange,
  getCurrentPath
} from '../framework/index.js';

const store = createState({ count: 0 });
const root = document.getElementById('root');

function view(state, path) {
  const isDetails = path === '/details';
  return createElement('div', { className: 'app' }, [
    createElement('h1', { textContent: `Count: ${state.count}` }),
    createElement('button', {}, ['+1'], {
      click: () => store.setState({ count: state.count + 1 })
    }),
    createElement('button', {}, [isDetails ? 'Home' : 'Details'], {
      click: () => navigate(isDetails ? '/' : '/details')
    }),
    isDetails && createElement('p', { textContent: 'More info here.' })
  ]);
}

let v = view(store.getState(), getCurrentPath());
render(v, root);

store.subscribe((s) => {
  const next = view(s, getCurrentPath());
  updateElement(v, next, root);
  v = next;
});

onRouteChange((path) => {
  const next = view(store.getState(), path);
  updateElement(v, next, root);
  v = next;
});
```

## 📦 Public API Entry

Prefer importing from `framework/index.js`, which re-exports all public APIs:

```js
export { createElement, render, updateElement } from './core/dom.js';
export { createState } from './core/state.js';
export { navigate, onRouteChange, getCurrentPath } from './core/router.js';
export { on, off, emit } from './core/events.js';
```

### Using inside the TodoMVC demo

In the demo app under `todomvc/`, import from the root framework entry using the correct relative path:

- From `todomvc/index.js`:
  ```js
  import { render, createState, onRouteChange, getCurrentPath } from '../framework/index.js';
  ```

- From files under `todomvc/components/`:
  ```js
  import { createElement } from '../../framework/index.js';
  ```

This avoids duplicating framework code inside the demo.