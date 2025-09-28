export function createState(initialState) {
  let state = initialState;
  const listeners = [];
  
  function getState() {
    return state;
  }
  
  //that help to updates in-memory state and triggers subscribers.
  function setState(newState) {
    state = { ...state, ...newState };
    listeners.forEach(listener => listener(state));
  }
  
  function subscribe(listener) {
    listeners.push(listener);
    // Return unsubscribe function
    return () => {
      const index = listeners.indexOf(listener);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    };
  }
  
  return {
    getState,
    setState,
    subscribe
  };
}