import { createElement } from '../../framework/index.js';
import { TodoList } from './TodoList.js';
import { TodoFooter } from './TodoFooter.js';
import { getCurrentPath } from '../../framework/index.js';

export function TodoApp({ state, actions }) {
  const { todos, editingId } = state;
  const { addTodo, toggleTodo, removeTodo, editTodo, clearCompleted, startEditing, cancelEditing } = actions;
  
  const handleAdd = (e) => {
    if (e.key === 'Enter') {
      const text = e.target.value.trim();
      if (text) {
        addTodo(text);
        e.target.value = '';
      }
    }
  };

  const handleToggleAll = (e) => {
    const allCompleted = todos.every(todo => todo.completed);
    todos.forEach(todo => {
      if (todo.completed !== !allCompleted) {
        toggleTodo(todo.id);
      }
    });
  };

  // Get filter from URL hash
  const hash = window.location.hash.slice(2) || 'all';
  const filter = hash === 'stats' ? 'stats' : (hash === 'active' || hash === 'completed' ? hash : 'all');

  // Stats view
  if (filter === 'stats') {
    const totalTodos = todos.length;
    const completedTodos = todos.filter(todo => todo.completed).length;
    const activeTodos = totalTodos - completedTodos;
    
    return createElement('section', { className: 'todoapp' }, [
      createElement('header', { className: 'header' }, [
        createElement('h1', { textContent: 'todos', style: 'color: maroon;' }),
        createElement('div', { className: 'stats-container' }, [
          createElement('h2', { textContent: 'Statistics' }),
          createElement('p', { textContent: `Total: ${totalTodos}` }),
          createElement('p', { textContent: `Active: ${activeTodos}` }),
          createElement('p', { textContent: `Completed: ${completedTodos}` })
        ])
      ]),
      TodoFooter({ todos, filter, onClearCompleted: clearCompleted })
    ]);
  }

  return createElement('section', { className: 'todoapp' }, [
    createElement('header', { className: 'header' }, [
      createElement('h1', { textContent: 'todos', style: 'color: maroon;' }),
      createElement('div', { className: 'input-container' }, [
        ...(todos.length > 0 ? [
          createElement('input', {
            id: 'toggle-all',
            className: 'toggle-all',
            type: 'checkbox',
            ...(todos.every(todo => todo.completed) && { checked: true })
          }, [], {
            change: handleToggleAll
          }),
          createElement('label', {
            className: 'toggle-all-label',
            for: 'toggle-all',
            textContent: 'Mark all as complete'
          })
        ] : []),
        createElement('input', {
          className: 'new-todo',
          placeholder: 'What needs to be done?',
          autofocus: true
        }, [], {
          keypress: handleAdd
        })
      ])
    ]),
    todos.length > 0 ? TodoList({
      todos,
      filter,
      onToggle: toggleTodo,
      onRemove: removeTodo,
      onEdit: editTodo,
      editingId: editingId,
      onEditStart: startEditing,
      onEditCancel: cancelEditing
    }) : null,
    TodoFooter({
      todos,
      filter,
      onClearCompleted: clearCompleted
    })
  ]);
}


