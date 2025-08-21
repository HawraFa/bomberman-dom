# Mini Framework Documentation

This mini framework provides:

- DOM abstraction with `h()` virtual nodes and a minimal diff renderer
- Simple global store (state management)
- Event bus
- Hash-based router

It is intentionally tiny and geared to DOM-only games/apps where performance and control matter.

## Core API

- `h(tag, props, ...children)`
  - Create a virtual node. `props` maps to attributes and events (e.g., `onclick`, `oninput`). Use `className` or `style` objects as needed.
- `createRenderer(rootEl)`
  - Returns `render(tree)`. Call with a virtual tree to update the DOM via minimal diffs.
- `createStore(initialState)`
  - `{ getState(), setState(updaterOrPatch), subscribe(fn) }`
  - State is shallow-merged and frozen per update. Subscribers run after each change.
- `createBus()`
  - `{ on(event, fn), emit(event, payload) }`
- `createRouter(routes)`
  - `routes` maps `'/path'` -> any value (component key). Router uses `location.hash`.
  - `{ onChange(fn), current(), navigate(path), match(path) }`

## Examples

### Create an element
```js
const { h, createRenderer } = MF;
const root = document.getElementById('app');
const render = createRenderer(root);
render(
  h('div', { class:'card' },
    h('h1', {}, 'Hello'),
    h('button', { onclick: () => alert('Clicked!') }, 'Click')
  )
);
```

### Create an event
```js
const btn = h('button', { onclick: () => console.log('Ping') }, 'Ping');
```

### Nest elements
```js
const list = h('ul', {},
  h('li', {}, 'A'),
  h('li', {}, 'B')
);
```

### Add attributes
```js
h('input', { type:'text', placeholder:'Type here', value:'init' });
```

### Routing
```js
const router = MF.createRouter({ '/':'home', '/about':'about', '*':'home' });
router.onChange((path)=>{ console.log('route', path); });
router.navigate('/about');
```

### State management
```js
const store = MF.createStore({ count:0 });
store.subscribe(()=>{ console.log(store.getState()); });
store.setState({ count: 1 });
store.setState(s => ({ count: s.count + 1 }));
```

### Event Bus
```js
const bus = MF.createBus();
const off = bus.on('tick', v => console.log('tick', v));
bus.emit('tick', 42);
off();
```

## Design Notes

- Props with `onX` are installed as DOM event listeners. Listeners are updated on diff.
- `style` accepts either string or object. Objects are merged.
- Diffing is keyed by position (no keyed children). For games, we minimize DOM nodes and move via transforms for performance.
- Router is hash-based to avoid server configuration.
