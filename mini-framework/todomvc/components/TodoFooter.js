import { createElement } from '../../framework/index.js';
import { navigate, getCurrentPath } from '../../framework/index.js';

export function TodoFooter({ todos, filter, onClearCompleted }) {
  const activeCount = todos.filter(todo => !todo.completed).length;
  const completedCount = todos.length - activeCount;
  
  const isActive = (path) => {
    const current = getCurrentPath();
    if (path === '/' && (current === '/' || current === '')) return 'selected';
    return current === path ? 'selected' : '';
  };

  if (todos.length === 0) {
    return null;
  }

  return createElement('footer', { className: 'footer' }, [
    createElement('span', { className: 'todo-count' }, [
      createElement('strong', { textContent: activeCount }),
      ` item${activeCount !== 1 ? 's' : ''} left`
    ]),
    createElement('ul', { className: 'filters' }, [
      createElement('li', {}, [
        createElement('a', {
          href: '#/',
          className: isActive('/'),
          textContent: 'All'
        }, [], {
          click: (e) => {
            e.preventDefault();
            navigate('/');
          }
        })
      ]),
      createElement('li', {}, [
        createElement('a', {
          href: '#/active',
          className: isActive('/active'),
          textContent: 'Active'
        }, [], {
          click: (e) => {
            e.preventDefault();
            navigate('/active');
          }
        })
      ]),
      createElement('li', {}, [
        createElement('a', {
          href: '#/completed',
          className: isActive('/completed'),
          textContent: 'Completed'
        }, [], {
          click: (e) => {
            e.preventDefault();
            navigate('/completed');
          }
        })
      ]),
      // the additional route
      // createElement('li', {}, [
      //   createElement('a', {
      //     href: '#/stats',
      //     className: isActive('/stats'),
      //     textContent: 'Stats'
      //   }, [], {
      //     click: (e) => {
      //       e.preventDefault();
      //       navigate('/stats');
      //     }
      //   })
      // ])
    ]),
    completedCount > 0 ? createElement('button', {
      className: 'clear-completed',
      textContent: 'Clear completed'
    }, [], {
      click: onClearCompleted
    }) : null
  ]);
}
