import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import api from './api';

const StoreContext = createContext(null);
const guestKey = 'shopmate_guest_cart';
const readGuestCart = () => {
  try { return JSON.parse(localStorage.getItem(guestKey) || '[]'); } catch { return []; }
};

export function StoreProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState(readGuestCart);
  const [settings, setSettings] = useState({ storeName: 'Shopmate', promoText: 'Thoughtful finds for everyday living.', banners: [] });
  const suppressCartSync = useRef(false);

  useEffect(() => {
    Promise.all([
      api.get('/auth/me').then(async ({ data }) => {
        suppressCartSync.current = true;
        setUser(data.user);
        try {
          const remote = (await api.get('/users/cart')).data;
          const merged = new Map(remote.map((item) => [item.product._id, { ...item.product, quantity: item.quantity }]));
          readGuestCart().forEach((item) => {
            if (!item._id) return;
            const current = merged.get(item._id);
            if (current) current.quantity = Math.min(current.stock || 99, current.quantity + item.quantity);
            else merged.set(item._id, item);
          });
          setCart([...merged.values()]);
          localStorage.removeItem(guestKey);
        } catch (error) {
          console.error('Unable to load the saved cart:', error.message);
        } finally { suppressCartSync.current = false; }
      }).catch(() => { suppressCartSync.current = false; setUser(null); }),
      api.get('/settings').then(({ data }) => setSettings(data)).catch((error) => console.error('Unable to load store settings:', error.message))
    ]).finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (user && !suppressCartSync.current) {
      api.put('/users/cart', { items: cart.filter((item) => item._id).map((item) => ({ product: item._id, quantity: item.quantity })) })
        .then(({ data }) => setCart(data.filter((item) => item.product).map((item) => ({ ...item.product, quantity: item.quantity }))))
        .catch((error) => console.error('Unable to sync the saved cart:', error.message));
    } else if (!user) {
      localStorage.setItem(guestKey, JSON.stringify(cart));
    }
  }, [user, cart]);

  const login = async (credentials, remember = false) => {
    const { data } = await api.post('/auth/login', credentials);
    localStorage.removeItem('shopmate_token');
    sessionStorage.removeItem('shopmate_token');
    (remember ? localStorage : sessionStorage).setItem('shopmate_token', data.token);
    suppressCartSync.current = true;
    try {
      const remote = (await api.get('/users/cart')).data;
      const merged = new Map(remote.map((item) => [item.product._id, { ...item.product, quantity: item.quantity }]));
      cart.forEach((item) => {
        const found = merged.get(item._id);
        if (found) found.quantity = Math.min(found.stock || 99, found.quantity + item.quantity);
        else if (item._id) merged.set(item._id, item);
      });
      setUser(data.user);
      setCart([...merged.values()]);
      localStorage.removeItem(guestKey);
    } catch (error) {
      setUser(data.user);
      console.error('Unable to load the saved cart:', error.message);
    } finally { suppressCartSync.current = false; }
    return data.user;
  };
  const logout = async () => {
    await api.post('/auth/logout').catch((error) => console.error('Unable to clear the server session:', error.message));
    localStorage.removeItem('shopmate_token');
    sessionStorage.removeItem('shopmate_token');
    setUser(null);
    setCart([]);
  };
  const addToCart = (product, quantity = 1) => setCart((items) => {
    const existing = items.find((item) => item._id === product._id);
    return existing
      ? items.map((item) => item._id === product._id ? { ...item, quantity: Math.min(item.stock || 99, item.quantity + quantity) } : item)
      : [...items, { ...product, quantity: Math.min(product.stock || 99, quantity) }];
  });
  const updateQuantity = (id, quantity) => setCart((items) => items.map((item) => item._id === id ? { ...item, quantity: Math.max(1, Math.min(item.stock || 99, Number(quantity) || 1)) } : item));
  const removeFromCart = (id) => setCart((items) => items.filter((item) => item._id !== id));
  const value = useMemo(() => ({
    user, setUser, ready, cart, setCart, settings, setSettings, login, logout,
    addToCart, updateQuantity, removeFromCart,
    cartCount: cart.reduce((sum, item) => sum + item.quantity, 0)
  }), [user, ready, cart, settings, login, logout]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
