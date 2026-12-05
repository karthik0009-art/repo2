import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import { StoreProvider } from './StoreContext';
import App from './App';
import './index.css';
import 'react-toastify/dist/ReactToastify.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <App />
        <ToastContainer position="bottom-right" autoClose={3000} theme="light" />
      </StoreProvider>
    </BrowserRouter>
  </React.StrictMode>
);
