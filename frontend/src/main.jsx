import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import AdminApp from './admin/AdminApp.jsx'
import './styles.css'

const isAdminPage = /^\/admin(?:\/|$)/.test(window.location.pathname)

if (isAdminPage) {
  document.title = 'Админ-панель — Autell Barsky'
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isAdminPage ? <AdminApp /> : <App />}
  </React.StrictMode>,
)
