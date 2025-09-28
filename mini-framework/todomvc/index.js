import { render, createState, onRouteChange, getCurrentPath } from '../framework/index.js';
import { TodoApp } from './components/TodoApp.js';
import { NotFound } from './components/NotFound.js';
import { ErrorPage } from './components/ErrorPage.js';

// Initialize state with editingId
const state = createState({
  todos: JSON.parse(localStorage.getItem('todos') || '[]'),
  editingId: null
});

// Save to localStorage whenever state changes
state.subscribe((newState) => {
  localStorage.setItem('todos', JSON.stringify(newState.todos));
});

// Actions
const actions = {
  addTodo: (text) => {
    const newTodo = {
      id: Date.now(),
      text,
      completed: false
    };
    state.setState({
      todos: [...state.getState().todos, newTodo]
    });
  },
  
  toggleTodo: (id) => {
    state.setState({
      todos: state.getState().todos.map(todo =>
        todo.id === id ? { ...todo, completed: !todo.completed } : todo
      )
    });
  },
  
  removeTodo: (id) => {
    state.setState({
      todos: state.getState().todos.filter(todo => todo.id !== id)
    });
  },
  
  editTodo: (id, newText) => {
    state.setState({
      todos: state.getState().todos.map(todo =>
        todo.id === id ? { ...todo, text: newText } : todo
      ),
      editingId: null
    });
  },
  
  clearCompleted: () => {
    state.setState({
      todos: state.getState().todos.filter(todo => !todo.completed)
    });
  },
  
  startEditing: (id) => {
    state.setState({
      editingId: id
    });
  },
  
  cancelEditing: (id) => {
    state.setState({
      editingId: null
    });
  }
};

// Render function
function renderApp() {
  const path = getCurrentPath();
  try {
    // Known routes handled by TodoApp via hash parsing
    const knownRoutes = ['/', '/active', '/completed', '/stats'];
    if (!knownRoutes.includes(path)) {
      const view = NotFound({ path });
      render(view, document.getElementById('root'));
      return;
    }

    const app = TodoApp({ 
      state: state.getState(), 
      actions 
    });
    render(app, document.getElementById('root'));
  } catch (error) {
    const view = ErrorPage({ error });
    render(view, document.getElementById('root'));
  }
}

// Initial render
renderApp();

// Re-render when state changes
state.subscribe(renderApp);

// Re-render when route changes
onRouteChange(renderApp);