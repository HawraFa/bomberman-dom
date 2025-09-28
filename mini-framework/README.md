# 🚀 Mini Framework - TodoMVC

A lightweight JavaScript framework built from scratch with a beautiful purple-themed TodoMVC implementation.

## ✨ Features

- **🎨 Modern Purple Design** - Beautiful gradient backgrounds and glassmorphism effects
- **📱 Responsive Layout** - Works seamlessly on desktop and mobile devices
- **🧠 Custom Framework** - Built with our own mini framework including:
  - DOM abstraction and virtual DOM
  - Hash-based routing system
  - Global state management
  - Custom event handling
- **📊 Statistics View** - Detailed todo statistics with animated progress bars
- **💾 Local Storage** - Automatically saves todos to browser storage
- **⌨️ Keyboard Support** - Full keyboard navigation and shortcuts

## 🛠️ Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd mini-framework
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npm run start
   ```

4. **Open your browser:**
   Navigate to `http://localhost:3001` (or the port shown in terminal)

## 🎯 Usage

### Basic Todo Operations
- **Add Todo**: Type in the input field and press Enter
- **Toggle Todo**: Click the checkbox to mark as complete/incomplete
- **Edit Todo**: Double-click on a todo text to edit
- **Delete Todo**: Hover over a todo and click the × button
- **Toggle All**: Use the arrow button to mark all todos as complete/incomplete

### Navigation
- **All**: View all todos
- **Active**: View only incomplete todos
- **Completed**: View only completed todos
- **Stats**: View detailed statistics (navigate to `#/stats`)

### Keyboard Shortcuts
- `Enter`: Save todo when editing or add new todo
- `Escape`: Cancel editing
- `Double-click`: Start editing a todo

## 🏗️ Project Structure

```
mini-framework/
├── framework/                 # Core framework files
│   ├── core/
│   │   ├── dom.js            # DOM manipulation and virtual DOM
│   │   ├── state.js          # State management
│   │   ├── router.js         # Hash-based routing
│   │   └── events.js         # Event system
│   └── index.js              # Framework exports
├── todomvc/                  # TodoMVC application
│   ├── components/
│   │   ├── TodoApp.js        # Main app component
│   │   ├── TodoList.js       # Todo list component
│   │   ├── TodoItem.js       # Individual todo component
│   │   └── TodoFooter.js     # Footer with filters
│   ├── styles/
│   │   └── style.css         # Purple-themed styles
│   ├── index.html            # Main HTML file
│   └── index.js              # App initialization
├── doc/
│   └── framework.md          # Framework documentation
├── package.json
└── README.md
```

## 🎨 Design Features

### Color Palette
- **Primary Purple**: `#667eea` to `#764ba2`
- **Accent Purple**: `#9c88ff`
- **Text Purple**: `#2d1b69`
- **Light Purple**: `#e1d5f7`

### Typography
- **Font Family**: Inter (Google Fonts)
- **Weights**: 200, 300, 400, 500, 600, 700
- **Enhanced letter spacing** for better readability

### Visual Effects
- **Glassmorphism**: Backdrop blur effects
- **Gradient backgrounds**: Purple gradients throughout
- **Smooth animations**: Hover effects and transitions
- **Card-based layouts**: Modern card design for statistics

## 🔧 Framework API

### DOM Creation
```javascript
import { createElement } from '../framework/index.js';

const button = createElement('button', {
  className: 'btn',
  textContent: 'Click Me'
}, [], {
  click: handleClick
});
```

### State Management
```javascript
import { createState } from '../framework/index.js';

const state = createState({
  todos: [],
  filter: 'all'
});

// Update state
state.setState({ filter: 'active' });

// Subscribe to changes
state.subscribe((newState) => {
  console.log('State updated:', newState);
});
```

### Routing
```javascript
import { navigate, onRouteChange } from '../framework/index.js';

// Navigate to route
navigate('/active');

// Listen for route changes
onRouteChange((path) => {
  console.log('Route changed to:', path);
});
```

## 📱 Browser Support

- ✅ Chrome 60+
- ✅ Firefox 55+
- ✅ Safari 12+
- ✅ Edge 79+

## 🚀 Performance

- **Lightweight**: ~5KB minified framework
- **Fast rendering**: Virtual DOM with efficient updates
- **Memory efficient**: Automatic cleanup of event listeners
- **Local storage**: Persistent data without server calls

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Commit changes: `git commit -am 'Add feature'`
4. Push to branch: `git push origin feature-name`
5. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details

## 🙏 Acknowledgments

- Inspired by TodoMVC project
- Design influenced by modern UI trends
- Built with vanilla JavaScript for educational purposes

---
## Done by 
- Maryam ali 



