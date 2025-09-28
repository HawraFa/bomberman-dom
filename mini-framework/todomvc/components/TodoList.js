import { createElement } from '../../framework/index.js';
import { TodoItem } from './TodoItem.js';

export function TodoList({ todos, filter, onToggle, onRemove, onEdit, editingId, onEditStart, onEditCancel }) {
  const filteredTodos = todos.filter(todo => {
    if (filter === 'active') return !todo.completed;
    if (filter === 'completed') return todo.completed;
    return true;
  });

  return createElement('ul', { className: 'todo-list' }, 
    filteredTodos.map(todo => 
      TodoItem({ 
        todo, 
        onToggle, 
        onRemove, 
        onEdit,
        isEditing: todo.id === editingId,
        onEditStart,
        onEditCancel
      })
    )
  );
}