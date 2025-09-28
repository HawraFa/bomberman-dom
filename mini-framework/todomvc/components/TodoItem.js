import { createElement } from '../../framework/index.js';

export function TodoItem({ todo, onToggle, onRemove, onEdit, isEditing = false, onEditStart, onEditCancel }) {
  if (isEditing) {
    // Editing mode
    let inputRef = null;
    
    const saveEdit = (e) => {
      const newText = e.target.value.trim();
      if (newText !== '') {
        onEdit(todo.id, newText);
      }
    };
    
    const handleKeyDown = (e) => {
      if (e.key === 'Enter') {
        saveEdit(e);
      } else if (e.key === 'Escape') {
        onEditCancel(todo.id);
      }
    };
    
    const editInput = createElement('input', {
      className: 'edit',
      value: todo.text
    }, [], {
      blur: saveEdit,
      keydown: handleKeyDown,
      // Add a ref callback to get the DOM element
      focus: (e) => {
        inputRef = e.target;
        e.target.select();
      }
    });
    
    // Focus the input after render
    setTimeout(() => {
      const input = document.querySelector('.editing .edit');
      if (input) {
        input.focus();
        input.select();
      }
    }, 0);
    
    return createElement('li', {
      className: 'editing',
      'data-id': todo.id
    }, [
      editInput
    ]);
  } else {
    // Normal mode
    return createElement('li', {
      className: todo.completed ? 'completed' : '',
      'data-id': todo.id
    }, [
      createElement('div', { className: 'view' }, [
        createElement('input', {
          className: 'toggle',
          type: 'checkbox',
          ...(todo.completed && { checked: true })
        }, [], {
          change: () => onToggle(todo.id)
        }),
        createElement('label', {
          textContent: todo.text
        }, [], {
          dblclick: () => onEditStart(todo.id)
        }),
        createElement('button', {
          className: 'destroy'
        }, [], {
          click: () => onRemove(todo.id)
        })
      ])
    ]);
  }
}
