import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FiArrowRight, FiCheck, FiChevronDown, FiHeart, FiMenu, FiMinus, FiPlus, FiSearch, FiShare2, FiShoppingBag, FiStar, FiTrash2, FiX } from 'react-icons/fi';
import { toast } from 'react-toastify';
import api from './api';
import { useStore } from './StoreContext';

const money = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const imageFallback = 'https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?auto=format&fit=crop&w=800&q=80';
const apiOrigin = (import.meta.env.VITE_API_URL || '/api').replace(/\/api\/?$/, '');
const assetUrl = (url) => url?.startsWith('/uploads/') ? `${apiOrigin}${url}` : url;
const productImage = (product) => assetUrl(product?.images?.[0]) || imageFallback;
const errorToast = (error) => toast.error(error.message || 'Something went wrong.');

function Header() {
  const { user, cartCount, logout, settings } = useStore();
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState(false);
  const navigate = useNavigate();
  const submit = (event) => {
    event.preventDefault();
    navigate(`/shop${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
    setMenu(false);
  };
  return <header className="sticky top-0 z-30 border-b border-[#e7e6df] bg-paper/95 backdrop-blur">
    <div className="bg-ink py-2 text-center text-xs tracking-wide text-white">{settings.promoText || 'Thoughtful finds for everyday living.'}</div>
    <div className="container flex h-[76px] items-center justify-between gap-5">
      <button className="md:hidden" aria-label="Open menu" onClick={() => setMenu(!menu)}>{menu ? <FiX size={21} /> : <FiMenu size={21} />}</button>
      <Link to="/" className="display text-[26px] font-extrabold tracking-[-.07em]">{settings.storeName || 'shopmate'}<span className="text-clay">.</span></Link>
      <nav className="hidden items-center gap-8 text-sm font-medium md:flex">
        <NavLink to="/shop" className={({ isActive }) => isActive ? 'text-moss' : 'hover:text-moss'}>Shop all</NavLink>
        <NavLink to="/shop?sort=newest" className="hover:text-moss">New arrivals</NavLink>
        <NavLink to="/orders" className="hover:text-moss">Track order</NavLink>
      </nav>
      <form onSubmit={submit} className="hidden max-w-[220px] flex-1 items-center border-b border-[#cfcec6] md:flex">
        <FiSearch className="shrink-0 text-muted" />
        <input aria-label="Search products" className="w-full bg-transparent px-2 py-2 text-sm outline-none" placeholder="Search finds..." value={query} onChange={(event) => setQuery(event.target.value)} />
      </form>
      <div className="flex items-center gap-4 text-sm">
        {user ? <Link className="hidden hover:text-moss sm:block" to={user.role === 'admin' ? '/admin' : '/account'}>{user.role === 'admin' ? 'Dashboard' : user.name.split(' ')[0]}</Link> : <Link className="hidden hover:text-moss sm:block" to="/login">Sign in</Link>}
        {user && <button className="hidden text-muted hover:text-ink sm:block" onClick={async () => { await logout(); toast.success('You are signed out.'); navigate('/'); }}>Sign out</button>}
        <Link aria-label="Wishlist" to="/wishlist"><FiHeart size={20} /></Link>
        <Link aria-label="Shopping bag" to="/cart" className="relative"><FiShoppingBag size={20} />{cartCount > 0 && <span className="absolute -right-2 -top-2 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-clay px-1 text-[10px] font-bold text-white">{cartCount}</span>}</Link>
      </div>
    </div>
    {menu && <div className="container flex flex-col gap-4 border-t border-[#e7e6df] py-5 md:hidden">
      <form onSubmit={submit} className="flex items-center gap-2"><FiSearch /><input className="field" placeholder="Search products" value={query} onChange={(event) => setQuery(event.target.value)} /></form>
      <Link to="/shop" onClick={() => setMenu(false)}>Shop all</Link><Link to="/orders" onClick={() => setMenu(false)}>Track order</Link><Link to={user ? '/account' : '/login'} onClick={() => setMenu(false)}>{user ? 'My account' : 'Sign in'}</Link>
    </div>}
  </header>;
}

function Footer() {
  return <footer className="mt-20 bg-ink py-14 text-white">
    <div className="container grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
      <div><Link to="/" className="display text-3xl font-extrabold">shopmate<span className="text-clay">.</span></Link><p className="mt-4 max-w-sm text-sm leading-6 text-white/60">Thoughtful finds for everyday living. Made to be used, loved, and lived with.</p></div>
      <div><p className="mb-4 text-xs font-bold uppercase tracking-[.18em] text-white/50">Explore</p><div className="grid gap-3 text-sm text-white/80"><Link to="/shop">Shop all</Link><Link to="/orders">Your orders</Link><Link to="/account">My account</Link></div></div>
      <div><p className="mb-4 text-xs font-bold uppercase tracking-[.18em] text-white/50">A little note</p><p className="text-sm leading-6 text-white/70">Free shipping on orders over ₹999. Easy support, always.</p></div>
    </div>
    <div className="container mt-12 border-t border-white/15 pt-5 text-xs text-white/45">© {new Date().getFullYear()} Shopmate. Made for everyday living.</div>
  </footer>;
}

function ProductCard({ product, onWishlist }) {
  const [saved, setSaved] = useState(false);
  const { user, addToCart } = useStore();
  const toggleWish = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) return toast.info('Sign in to save items to your wishlist.');
    try { const { data } = await api.post(`/users/wishlist/${product._id}`); setSaved(data.saved); toast.success(data.saved ? 'Saved to wishlist.' : 'Removed from wishlist.'); onWishlist?.(); }
    catch (error) { errorToast(error); }
  };
  return <article className="product-card group relative">
    <Link to={`/product/${product.slug}`} className="block">
      <div className="product-image relative"><img src={productImage(product)} alt={product.name} loading="lazy" onError={(event) => { event.currentTarget.src = imageFallback; }} />
        {product.compareAtPrice > product.price && <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold">Sale</span>}
      </div>
      <div className="pt-3"><p className="text-xs text-muted">{product.category?.name || 'Shopmate edit'}</p><h3 className="mt-1 font-semibold">{product.name}</h3>
        <div className="mt-1.5 flex items-center gap-2 text-sm"><span className="font-semibold">{money(product.price)}</span>{product.compareAtPrice > product.price && <span className="text-xs text-muted line-through">{money(product.compareAtPrice)}</span>}</div>
      </div>
    </Link>
    <button aria-label="Add to wishlist" onClick={toggleWish} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink shadow-sm transition hover:bg-white">{saved ? <FiHeart className="fill-clay text-clay" /> : <FiHeart />}</button>
    <button onClick={() => { addToCart(product); toast.success('Added to your bag.'); }} disabled={!product.stock} className="mt-3 w-full rounded-md border border-[#dcdbd4] py-2.5 text-xs font-semibold transition hover:border-ink hover:bg-ink hover:text-white disabled:opacity-40">{product.stock ? 'Add to bag' : 'Sold out'}</button>
  </article>;
}

function ProductGrid({ products, empty = 'No products found.' }) {
  if (!products?.length) return <div className="rounded-xl border border-dashed border-[#d6d5ce] py-16 text-center text-sm text-muted">{empty}</div>;
  return <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">{products.map((product) => <ProductCard key={product._id} product={product} />)}</div>;
}

function Home() {
  const [data, setData] = useState({ newest: [], featured: [], categories: [] });
  const { settings } = useStore();
  useEffect(() => { api.get('/products/home').then(({ data: result }) => setData(result)).catch(errorToast); }, []);
  const banner = settings.banners?.[0];
  return <>
    <section className="container pt-7 sm:pt-10">
      <div className="relative min-h-[420px] overflow-hidden rounded-xl bg-[#d8d2c4] sm:min-h-[500px]">
        <img className="absolute inset-0 h-full w-full object-cover" src={assetUrl(banner?.image) || 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1800&q=85'} alt="" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#20211f]/70 via-[#20211f]/35 to-transparent" />
        <div className="relative flex min-h-[420px] max-w-2xl flex-col items-start justify-center px-7 py-12 text-white sm:min-h-[500px] sm:px-14">
          <span className="mb-5 text-xs font-bold uppercase tracking-[.22em] text-white/80">A better kind of everyday</span>
          <h1 className="display max-w-xl text-5xl font-semibold leading-[1.04] sm:text-7xl">{banner?.title || 'Good things, every day.'}</h1>
          <p className="mt-5 max-w-md text-sm leading-6 text-white/85 sm:text-base">{banner?.subtitle || 'Thoughtfully selected essentials for home, gifting, and all the in-between moments.'}</p>
          <Link className="btn btn-light mt-8" to={banner?.link || '/shop'}>Explore the collection <FiArrowRight /></Link>
        </div>
      </div>
    </section>
    <section className="container section-space">
      <div className="mb-8 flex items-end justify-between"><div><p className="mb-2 text-xs font-bold uppercase tracking-[.18em] text-moss">The considered edit</p><h2 className="display text-3xl font-bold sm:text-4xl">Find your everyday favourite</h2></div><Link to="/shop" className="hidden items-center gap-2 text-sm font-semibold sm:flex">Shop all <FiArrowRight /></Link></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{data.categories.map((category, index) => <Link key={category._id} to={`/shop?category=${category.slug}`} className="group relative h-48 overflow-hidden rounded-lg bg-[#dcd9d0] sm:h-64">
        <img className="h-full w-full object-cover transition duration-500 group-hover:scale-105" src={assetUrl(category.image) || `https://picsum.photos/seed/shopcat${index}/700/700`} alt="" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" /><div className="absolute bottom-4 left-4 text-white"><p className="font-semibold">{category.name}</p><p className="mt-1 text-xs text-white/75">Explore collection →</p></div>
      </Link>)}</div>
    </section>
    <section className="bg-[#efeee8] py-16">
      <div className="container"><div className="mb-8 flex items-end justify-between"><div><p className="mb-2 text-xs font-bold uppercase tracking-[.18em] text-moss">Handpicked for you</p><h2 className="display text-3xl font-bold sm:text-4xl">A few good things</h2></div><Link to="/shop?sort=newest" className="flex items-center gap-2 text-sm font-semibold">Discover more <FiArrowRight /></Link></div><ProductGrid products={data.featured.length ? data.featured : data.newest.slice(0, 4)} /></div>
    </section>
    <section className="container section-space">
      <div className="grid items-center gap-8 rounded-xl bg-[#dfe4da] p-8 sm:grid-cols-2 sm:p-14"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-moss">A thoughtful little treat</p><h2 className="display mt-3 text-4xl font-bold leading-tight">A warm welcome, on us.</h2><p className="mt-3 max-w-md text-sm leading-6 text-muted">Take 10% off your first order over ₹500 with code <strong className="text-ink">WELCOME10</strong>.</p><Link className="btn mt-6" to="/shop">Find something lovely <FiArrowRight /></Link></div><div className="overflow-hidden rounded-lg"><img className="h-64 w-full object-cover sm:h-80" src="https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1000&q=80" alt="Beautifully styled home details" loading="lazy" /></div></div>
    </section>
  </>;
}

function Shop() {
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [result, setResult] = useState({ products: [], pages: 0, page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'newest';
  const page = params.get('page') || '1';
  useEffect(() => { api.get('/categories').then(({ data }) => setCategories(data)).catch(errorToast); }, []);
  useEffect(() => {
    setLoading(true);
    api.get('/products', { params: Object.fromEntries(params.entries()) }).then(({ data }) => setResult(data)).catch(errorToast).finally(() => setLoading(false));
  }, [params.toString()]);
  const update = (key, value) => setParams((current) => { const next = new URLSearchParams(current); if (value) next.set(key, value); else next.delete(key); if (key !== 'page') next.delete('page'); return next; });
  return <main className="container min-h-[60vh] py-10 sm:py-14">
    <div className="mb-8"><p className="text-xs font-bold uppercase tracking-[.18em] text-moss">The shop</p><h1 className="display mt-2 text-4xl font-bold">{q ? `Search: “${q}”` : 'Find your next favourite'}</h1><p className="mt-2 text-sm text-muted">{result.total} thoughtfully selected things</p></div>
    <div className="mb-7 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
      <div className="flex items-center gap-2 rounded-md border border-[#dfdfd8] bg-white px-3"><FiSearch className="text-muted" /><input value={q} onChange={(event) => update('q', event.target.value)} className="w-full bg-transparent py-3 text-sm outline-none" placeholder="Search the collection" /></div>
      <select value={category} onChange={(event) => update('category', event.target.value)} className="field sm:w-56"><option value="">All collections</option>{categories.map((item) => <option key={item._id} value={item.slug}>{item.name}</option>)}</select>
      <select value={sort} onChange={(event) => update('sort', event.target.value)} className="field sm:w-48"><option value="newest">Newest first</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="rating">Top rated</option></select>
    </div>
    <div className="mb-7 flex flex-wrap items-center gap-2 text-sm"><span className="mr-1 text-muted">Price range</span><input aria-label="Minimum price" className="field w-32" type="number" min="0" placeholder="Min ₹" value={params.get('min') || ''} onChange={(event) => update('min', event.target.value)} /><span className="text-muted">to</span><input aria-label="Maximum price" className="field w-32" type="number" min="0" placeholder="Max ₹" value={params.get('max') || ''} onChange={(event) => update('max', event.target.value)} /></div>
    {loading ? <div className="py-20 text-center text-sm text-muted">Finding the good stuff…</div> : <ProductGrid products={result.products} empty="No matches yet. Try another search or collection." />}
    {result.pages > 1 && <div className="mt-10 flex items-center justify-center gap-3"><button className="btn btn-ghost" disabled={Number(page) <= 1} onClick={() => update('page', String(Number(page) - 1))}>Previous</button><span className="text-sm text-muted">Page {page} of {result.pages}</span><button className="btn btn-ghost" disabled={Number(page) >= result.pages} onClick={() => update('page', String(Number(page) + 1))}>Next</button></div>}
  </main>;
}

function ProductDetail() {
  const { slug } = useParams();
  const { addToCart, user } = useStore();
  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [qty, setQty] = useState(1);
  const navigate = useNavigate();
  const load = useCallback(async () => {
    try { const { data } = await api.get(`/products/${slug}`); setProduct(data); const reviewResult = await api.get(`/products/${slug}/reviews`); setReviews(reviewResult.data); }
    catch (error) { errorToast(error); }
  }, [slug]);
  useEffect(() => { load(); }, [load]);
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) await navigator.share({ title: product.name, url }).catch(() => {});
    else { await navigator.clipboard.writeText(url); toast.success('Product link copied.'); }
  };
  const review = async (event) => {
    event.preventDefault();
    try { await api.post(`/products/${product._id}/reviews`, { rating, comment }); setComment(''); toast.success('Thanks for sharing your review.'); load(); }
    catch (error) { errorToast(error); }
  };
  if (!product) return <div className="container min-h-[55vh] py-20 text-center text-muted">Loading product…</div>;
  return <main className="container py-8 sm:py-12">
    <div className="mb-7 text-xs text-muted"><Link to="/">Home</Link> / <Link to="/shop">Shop</Link> / {product.name}</div>
    <div className="grid gap-9 md:grid-cols-2 md:gap-14">
      <div className="overflow-hidden rounded-xl bg-[#e8e6de]"><img className="max-h-[720px] min-h-[400px] w-full object-cover" src={productImage(product)} alt={product.name} onError={(event) => { event.currentTarget.src = imageFallback; }} /></div>
      <div className="self-center">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-moss">{product.category?.name}</p><h1 className="display mt-3 text-4xl font-bold sm:text-5xl">{product.name}</h1>
        <div className="mt-4 flex items-center gap-3"><span className="text-xl font-semibold">{money(product.price)}</span>{product.compareAtPrice > product.price && <span className="text-muted line-through">{money(product.compareAtPrice)}</span>}<span className="flex items-center gap-1 text-sm text-[#a46b2a]"><FiStar className="fill-current" /> {product.averageRating?.toFixed(1) || 'New'} <span className="text-muted">({product.reviewCount || 0})</span></span></div>
        <p className="mt-6 leading-7 text-muted">{product.description}</p>
        <div className="mt-7 flex items-center gap-3"><div className="flex items-center rounded-md border border-[#deddd6] bg-white"><button className="p-3" aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))}><FiMinus /></button><span className="min-w-8 text-center text-sm">{qty}</span><button className="p-3" aria-label="Increase quantity" onClick={() => setQty(Math.min(product.stock || 1, qty + 1))}><FiPlus /></button></div><button className="btn flex-1" disabled={!product.stock} onClick={() => { addToCart(product, qty); toast.success('Added to your bag.'); }}>{product.stock ? 'Add to bag' : 'Sold out'} · {money(product.price * qty)}</button></div>
        <div className="mt-4 flex items-center gap-3"><button onClick={share} className="btn btn-ghost"><FiShare2 /> Share</button><button onClick={() => { if (!user) return toast.info('Sign in to save items.'); api.post(`/users/wishlist/${product._id}`).then(() => toast.success('Wishlist updated.')).catch(errorToast); }} className="btn btn-ghost"><FiHeart /> Wishlist</button></div>
        <div className="mt-7 border-t border-[#e0dfd8] pt-5 text-sm text-muted"><p>✓ Free shipping on orders over ₹999</p><p className="mt-2">✓ {product.stock ? `${product.stock} in stock` : 'Currently unavailable'}</p></div>
        <div className="mt-5 flex flex-wrap gap-2"><a className="text-xs font-semibold text-moss underline" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${product.name} ${window.location.href}`)}`}>WhatsApp</a><a className="text-xs font-semibold text-moss underline" target="_blank" rel="noreferrer" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`}>Facebook</a><button onClick={share} className="text-xs font-semibold text-moss underline">Copy link</button></div>
      </div>
    </div>
    <section className="mt-16 border-t border-[#e0dfd8] pt-10">
      <div className="grid gap-10 md:grid-cols-[1fr_1fr]">
        <div><p className="text-xs font-bold uppercase tracking-[.17em] text-moss">The good word</p><h2 className="display mt-2 text-3xl font-bold">Customer notes <span className="text-muted">({reviews.length})</span></h2>
          <div className="mt-6 space-y-4">{reviews.length ? reviews.map((item) => <article key={item._id} className="card p-5"><p className="flex gap-1 text-[#a46b2a]">{Array.from({ length: item.rating }).map((_, i) => <FiStar key={i} className="fill-current" />)}</p><p className="mt-2 font-semibold">{item.title || 'A happy customer'}</p><p className="mt-2 text-sm leading-6 text-muted">{item.comment}</p><p className="mt-3 text-xs text-muted">By {item.user?.name || 'Shopmate customer'}</p></article>) : <p className="text-sm text-muted">No reviews just yet.</p>}</div>
        </div>
        <form className="card h-fit p-6" onSubmit={review}><h3 className="text-lg font-bold">Leave a note</h3><p className="mt-1 text-sm text-muted">Reviews are available after your order is delivered.</p><label className="label mt-5">Your rating</label><select className="field" value={rating} onChange={(event) => setRating(Number(event.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</select><label className="label mt-4">Your review</label><textarea className="field min-h-28" value={comment} onChange={(event) => setComment(event.target.value)} maxLength={2000} placeholder="What did you think?" /><button className="btn mt-4" disabled={!user}>{user ? 'Submit review' : 'Sign in to review'}</button>{!user && <button type="button" className="ml-3 text-sm font-semibold text-moss" onClick={() => navigate('/login')}>Sign in</button>}</form>
      </div>
    </section>
  </main>;
}

function Auth() {
  const { user, login } = useStore();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState(location.pathname.includes('register') ? 'register' : location.pathname.includes('forgot') ? 'forgot' : 'login');
  const [step, setStep] = useState('form');
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '', code: '' });
  useEffect(() => { setMode(location.pathname.includes('register') ? 'register' : location.pathname.includes('forgot') ? 'forgot' : 'login'); setStep('form'); }, [location.pathname]);
  useEffect(() => { if (user) navigate(user.role === 'admin' ? '/admin' : '/', { replace: true }); }, [user, navigate]);
  const change = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault(); setBusy(true);
    try {
      if (mode === 'login') { const account = await login({ email: form.email, password: form.password, rememberMe: remember }, remember); toast.success('Welcome back.'); navigate(account.role === 'admin' ? '/admin' : (location.state?.from || '/')); }
      if (mode === 'register' && step === 'form') { const { data } = await api.post('/auth/register', { name: form.name, phone: form.phone, email: form.email, password: form.password }); setEmail(data.email); setStep('otp'); toast.success(data.message); }
      else if (mode === 'register' && step === 'otp') { const { data } = await api.post('/auth/verify-otp', { email, code: form.code }); sessionStorage.setItem('shopmate_token', data.token); toast.success('Your email is verified. Welcome to Shopmate!'); window.location.assign('/'); }
      if (mode === 'forgot' && step === 'form') { await api.post('/auth/forgot-password', { email: form.email }); setEmail(form.email); setStep('reset'); toast.success('If the account exists, a reset code is on its way.'); }
      else if (mode === 'forgot' && step === 'reset') { const { data } = await api.post('/auth/reset-password', { email, code: form.code, password: form.password }); toast.success(data.message); setMode('login'); setStep('form'); }
    } catch (error) { errorToast(error); } finally { setBusy(false); }
  };
  const title = mode === 'login' ? 'Welcome back.' : mode === 'register' ? (step === 'otp' ? 'Check your inbox.' : 'Make yourself at home.') : (step === 'reset' ? 'Choose a new password.' : 'Reset your password.');
  return <main className="container grid min-h-[72vh] items-center gap-10 py-12 md:grid-cols-2">
    <div className="hidden min-h-[520px] overflow-hidden rounded-xl bg-[#dcd8cb] md:block"><img className="h-full min-h-[520px] w-full object-cover" src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=85" alt="A calm and welcoming home" /></div>
    <div className="mx-auto w-full max-w-md"><p className="text-xs font-bold uppercase tracking-[.18em] text-moss">A better everyday starts here</p><h1 className="display mt-3 text-4xl font-bold">{title}</h1><p className="mt-2 text-sm text-muted">{mode === 'login' ? 'Sign in to see your bag, saved finds, and orders.' : mode === 'register' ? 'Create your account and discover things to keep.' : 'We’ll send a one-time code to your email.'}</p>
      <form className="mt-7 space-y-4" onSubmit={submit}>
        {mode === 'register' && step === 'form' && <><div><label className="label">Full name</label><input required name="name" className="field" value={form.name} onChange={change} autoComplete="name" /></div><div><label className="label">Phone (optional)</label><input name="phone" className="field" value={form.phone} onChange={change} autoComplete="tel" /></div></>}
        {(mode !== 'register' || step === 'form') && <div><label className="label">Email address</label><input required type="email" name="email" className="field" value={form.email} onChange={change} autoComplete="email" /></div>}
        {mode === 'login' && <div><label className="label">Password</label><input required type="password" name="password" className="field" value={form.password} onChange={change} autoComplete="current-password" /><div className="mt-2 flex items-center justify-between"><label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Remember me</label><button type="button" className="text-xs font-semibold text-moss" onClick={() => { setMode('forgot'); setStep('form'); }}>Forgot password?</button></div></div>}
        {mode === 'register' && step === 'form' && <div><label className="label">Password</label><input required minLength="8" type="password" name="password" className="field" value={form.password} onChange={change} autoComplete="new-password" /><p className="mt-1 text-xs text-muted">At least 8 characters</p></div>}
        {(step === 'otp' || step === 'reset') && <><p className="rounded-md bg-[#eef1eb] p-3 text-sm text-moss">Code sent to <strong>{email}</strong> · valid for 5 minutes</p><div><label className="label">6-digit code</label><input required inputMode="numeric" pattern="[0-9]{6}" maxLength="6" name="code" className="field text-center text-xl tracking-[.35em]" value={form.code} onChange={change} /></div></>}
        {mode === 'forgot' && step === 'reset' && <div><label className="label">New password</label><input required minLength="8" type="password" name="password" className="field" value={form.password} onChange={change} autoComplete="new-password" /></div>}
        <button disabled={busy} className="btn w-full">{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'register' ? (step === 'otp' ? 'Verify email' : 'Create account') : (step === 'reset' ? 'Update password' : 'Send reset code')}</button>
      </form>
      {mode === 'register' && step === 'otp' && <button onClick={() => api.post('/auth/resend-otp', { email }).then(() => toast.success('A new code was sent.')).catch(errorToast)} className="mt-4 text-sm font-semibold text-moss">Resend code</button>}
      <p className="mt-6 text-sm text-muted">{mode === 'login' ? <>New to Shopmate? <Link to="/register" className="font-semibold text-ink underline">Create an account</Link></> : <>Already have an account? <Link to="/login" className="font-semibold text-ink underline">Sign in</Link></>}</p>
      {params.get('admin') === 'true' && <p className="mt-5 rounded bg-[#eef1eb] p-3 text-xs text-moss">Administrator sign-in uses the account configured in server/.env.</p>}
    </div>
  </main>;
}

function CartPage() {
  const { cart, updateQuantity, removeFromCart } = useStore();
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return <main className="container min-h-[60vh] py-10 sm:py-14"><p className="text-xs font-bold uppercase tracking-[.18em] text-moss">Your little collection</p><h1 className="display mt-2 text-4xl font-bold">Your bag <span className="text-muted">({cart.length})</span></h1>
    {!cart.length ? <div className="mt-10 rounded-xl bg-white py-16 text-center"><FiShoppingBag className="mx-auto text-muted" size={30} /><p className="mt-4 text-muted">Your bag is waiting for something lovely.</p><Link className="btn mt-5" to="/shop">Explore the shop</Link></div> : <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">{cart.map((item) => <article key={item._id} className="card flex gap-4 p-3 sm:gap-5 sm:p-4"><Link to={`/product/${item.slug}`} className="h-28 w-24 shrink-0 overflow-hidden rounded-md bg-paper sm:h-32 sm:w-28"><img className="h-full w-full object-cover" src={productImage(item)} alt="" /></Link><div className="flex min-w-0 flex-1 flex-col justify-between py-1 sm:flex-row sm:items-center"><div><p className="text-xs text-muted">{item.category?.name}</p><Link className="mt-1 block font-semibold" to={`/product/${item.slug}`}>{item.name}</Link><p className="mt-2 text-sm font-medium">{money(item.price)}</p></div><div className="mt-3 flex items-center justify-between gap-6 sm:mt-0"><div className="flex items-center rounded border border-[#e4e3dc]"><button className="p-2" onClick={() => updateQuantity(item._id, item.quantity - 1)} aria-label="Decrease quantity"><FiMinus size={14} /></button><span className="min-w-6 text-center text-sm">{item.quantity}</span><button className="p-2" onClick={() => updateQuantity(item._id, item.quantity + 1)} aria-label="Increase quantity"><FiPlus size={14} /></button></div><span className="min-w-20 text-right font-semibold">{money(item.price * item.quantity)}</span><button onClick={() => removeFromCart(item._id)} aria-label="Remove item" className="text-muted hover:text-clay"><FiTrash2 /></button></div></div></article>)}</div>
      <aside className="card h-fit p-6"><h2 className="text-lg font-bold">Order summary</h2><div className="mt-5 flex justify-between text-sm"><span className="text-muted">Subtotal</span><span>{money(subtotal)}</span></div><p className="mt-2 text-xs text-muted">Shipping and discounts calculated at checkout.</p><div className="my-5 border-t border-[#e8e7e1]" /><div className="flex justify-between font-semibold"><span>Estimated total</span><span>{money(subtotal)}</span></div><Link to="/checkout" className="btn mt-5 w-full">Continue to checkout <FiArrowRight /></Link><Link to="/shop" className="mt-4 block text-center text-sm text-muted underline">Keep browsing</Link></aside>
    </div>}
  </main>;
}

function WishlistPage() {
  const { user, addToCart } = useStore();
  const [products, setProducts] = useState([]);
  const load = useCallback(() => api.get('/users/wishlist').then(({ data }) => setProducts(data)).catch(errorToast), []);
  useEffect(() => { load(); }, [load]);
  if (!user) return <Navigate to="/login" replace />;
  const remove = async (id) => {
    try { await api.post(`/users/wishlist/${id}`); setProducts((current) => current.filter((product) => product._id !== id)); }
    catch (error) { errorToast(error); }
  };
  return <main className="container min-h-[60vh] py-10 sm:py-14"><p className="text-xs font-bold uppercase tracking-[.18em] text-moss">Saved for later</p><h1 className="display mt-2 text-4xl font-bold">Your wishlist</h1>{products.length ? <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{products.map((product) => <article key={product._id} className="card overflow-hidden"><Link to={`/product/${product.slug}`}><div className="product-image rounded-none"><img src={productImage(product)} alt={product.name} /></div><div className="p-4"><p className="font-semibold">{product.name}</p><p className="mt-1 text-sm">{money(product.price)}</p></div></Link><div className="flex gap-2 px-4 pb-4"><button className="btn min-h-9 flex-1 px-2 text-xs" onClick={() => { addToCart(product); toast.success('Added to your bag.'); }}>Add to bag</button><button aria-label={`Remove ${product.name}`} className="btn btn-ghost min-h-9 px-3" onClick={() => remove(product._id)}><FiTrash2 size={15} /></button></div></article>)}</div> : <div className="mt-8 rounded-xl bg-white py-16 text-center text-muted">Nothing saved just yet. <Link className="font-semibold text-ink underline" to="/shop">Explore the shop.</Link></div>}</main>;
}

function Checkout() {
  const { cart, user, setCart } = useStore();
  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState('');
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '', line1: '', line2: '', city: '', state: '', postalCode: '', country: 'India' });
  const [couponCode, setCouponCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [totals, setTotals] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => { api.get('/users/addresses').then(({ data }) => { setAddresses(data); const defaultAddress = data.find((a) => a.isDefault) || data[0]; if (defaultAddress) { setAddressId(defaultAddress._id); setForm(defaultAddress); } }).catch(() => {}); }, []);
  const items = useMemo(() => cart.map(({ _id, quantity }) => ({ product: _id, quantity })), [cart]);
  useEffect(() => { if (items.length) api.post('/orders/preview', { items, couponCode }).then(({ data }) => setTotals(data)).catch(() => setTotals(null)); else setTotals(null); }, [items, couponCode]);
  const submit = async (event) => {
    event.preventDefault();
    if (!user) return navigate('/login', { state: { from: '/checkout' } });
    setBusy(true);
    try {
      if (form.isDefault) {
        if (addressId) await api.put(`/users/addresses/${addressId}`, form);
        else await api.post('/users/addresses', form);
      }
      const { data } = await api.post('/orders', { items, address: form, couponCode: totals?.coupon?.code, paymentMethod });
      if (paymentMethod === 'razorpay') {
        const script = document.createElement('script'); script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        await new Promise((resolve, reject) => { script.onload = resolve; script.onerror = reject; document.body.appendChild(script); });
        const gateway = new window.Razorpay({
          key: data.razorpayKeyId, amount: Math.round(data.order.total * 100), currency: 'INR', name: 'Shopmate', order_id: data.order.razorpayOrderId,
          handler: async (response) => { try { await api.post(`/orders/${data.order._id}/verify-payment`, response); setCart([]); navigate('/orders'); toast.success('Payment complete — your order is confirmed.'); } catch (error) { errorToast(error); } },
          modal: { ondismiss: async () => { await api.post(`/orders/${data.order._id}/cancel`).catch(() => {}); toast.info('Payment was cancelled. Your stock has been released.'); } },
          prefill: { name: form.name, email: user.email, contact: form.phone }, theme: { color: '#526b4c' }
        });
        gateway.open();
      } else {
        setCart([]); navigate('/orders'); toast.success('Your order is on its way to us. Thank you!');
      }
    } catch (error) { errorToast(error); }
    finally { setBusy(false); }
  };
  if (!cart.length) return <main className="container py-20 text-center"><h1 className="display text-3xl font-bold">Your bag is empty.</h1><Link className="btn mt-5" to="/shop">Find something lovely</Link></main>;
  const updateForm = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  return <main className="container py-10 sm:py-14"><h1 className="display text-4xl font-bold">A few details, then it’s yours.</h1><form onSubmit={submit} className="mt-8 grid gap-8 lg:grid-cols-[1fr_370px]">
    <div className="space-y-6">
      <section className="card p-5 sm:p-7"><h2 className="text-lg font-bold">Delivery address</h2>{addresses.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{addresses.map((address) => <button key={address._id} type="button" className={`rounded-md border px-3 py-2 text-xs ${addressId === address._id ? 'border-moss bg-[#eef1eb]' : 'border-[#dfdfd8]'}`} onClick={() => { setAddressId(address._id); setForm(address); }}>{address.name} · {address.city}</button>)}<button type="button" className="rounded-md border border-dashed px-3 py-2 text-xs" onClick={() => { setAddressId(''); setForm({ name: user?.name || '', phone: user?.phone || '', line1: '', line2: '', city: '', state: '', postalCode: '', country: 'India' }); }}>+ New address</button></div>}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">{[['name', 'Full name'], ['phone', 'Phone'], ['line1', 'Address line 1'], ['line2', 'Address line 2'], ['city', 'City'], ['state', 'State'], ['postalCode', 'Postal code'], ['country', 'Country']].map(([key, label]) => <div key={key} className={key === 'line1' || key === 'line2' ? 'sm:col-span-2' : ''}><label className="label">{label}</label><input required={key !== 'line2'} name={key} className="field" value={form[key] || ''} onChange={updateForm} /></div>)}</div>
        <label className="mt-4 flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={Boolean(form.isDefault)} onChange={(event) => setForm((current) => ({ ...current, isDefault: event.target.checked }))} /> Save as my default address</label>
      </section>
      <section className="card p-5 sm:p-7"><h2 className="text-lg font-bold">How would you like to pay?</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className={`cursor-pointer rounded-lg border p-4 ${paymentMethod === 'cod' ? 'border-moss bg-[#f2f4ef]' : 'border-[#e2e1da]'}`}><input className="mr-2 accent-moss" type="radio" name="payment" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} /><strong className="text-sm">Cash on delivery</strong><p className="ml-6 mt-1 text-xs text-muted">Pay when your order arrives.</p></label><label className={`cursor-pointer rounded-lg border p-4 ${paymentMethod === 'razorpay' ? 'border-moss bg-[#f2f4ef]' : 'border-[#e2e1da]'}`}><input className="mr-2 accent-moss" type="radio" name="payment" checked={paymentMethod === 'razorpay'} onChange={() => setPaymentMethod('razorpay')} /><strong className="text-sm">Pay online</strong><p className="ml-6 mt-1 text-xs text-muted">Secure payment with Razorpay.</p></label></div></section>
    </div>
    <aside className="card h-fit p-5 sm:p-6"><h2 className="text-lg font-bold">Your order</h2><div className="mt-4 max-h-52 space-y-3 overflow-y-auto">{cart.map((item) => <div key={item._id} className="flex justify-between gap-3 text-sm"><span className="text-muted">{item.name} × {item.quantity}</span><span>{money(item.price * item.quantity)}</span></div>)}</div><div className="mt-5 flex gap-2"><input className="field" placeholder="Coupon code" value={couponCode} onChange={(event) => setCouponCode(event.target.value.toUpperCase())} /><button type="button" className="btn btn-ghost min-h-0 px-3" onClick={() => { api.post('/coupons/validate', { code: couponCode, subtotal: totals?.subtotal }).then(({ data }) => toast.success(`Coupon applied: ${money(data.discount)} off`)).catch(errorToast); }}>Apply</button></div>
      {totals && <><div className="mt-5 space-y-2 border-t border-[#e7e6df] pt-4 text-sm"><div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{money(totals.subtotal)}</span></div><div className="flex justify-between"><span className="text-muted">Shipping</span><span>{totals.shipping ? money(totals.shipping) : 'Free'}</span></div>{totals.discount > 0 && <div className="flex justify-between text-moss"><span>Discount</span><span>−{money(totals.discount)}</span></div>}<div className="flex justify-between border-t border-[#e7e6df] pt-3 text-base font-bold"><span>Total</span><span>{money(totals.total)}</span></div></div></>}
      <button disabled={busy || !totals} className="btn mt-5 w-full">{busy ? 'Placing order…' : paymentMethod === 'cod' ? 'Place my order' : 'Continue to payment'} <FiArrowRight /></button><p className="mt-3 text-center text-xs text-muted">Your order is protected and securely processed.</p>
    </aside>
  </form></main>;
}

function Orders() {
  const { user } = useStore();
  const [orders, setOrders] = useState([]);
  const load = useCallback(() => api.get('/orders/mine').then(({ data }) => setOrders(data)).catch(errorToast), []);
  useEffect(() => { load(); }, [load]);
  if (!user) return <Navigate to="/login" replace />;
  const cancel = async (id) => { try { await api.post(`/orders/${id}/cancel`); toast.success('Order cancelled.'); load(); } catch (error) { errorToast(error); } };
  return <main className="container min-h-[60vh] py-10 sm:py-14"><p className="text-xs font-bold uppercase tracking-[.18em] text-moss">Your Shopmate story</p><h1 className="display mt-2 text-4xl font-bold">Your orders</h1>
    {!orders.length ? <div className="mt-8 rounded-xl bg-white py-16 text-center text-muted">You haven’t placed an order yet. <Link className="font-semibold text-ink underline" to="/shop">Let’s fix that.</Link></div> : <div className="mt-8 space-y-4">{orders.map((order) => <article key={order._id} className="card p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-muted">Order #{order._id.slice(-8).toUpperCase()} · {new Date(order.createdAt).toLocaleDateString()}</p><div className="mt-2 flex flex-wrap items-center gap-2"><span className="pill capitalize">{order.status}</span><span className="text-xs text-muted">{order.paymentMethod === 'cod' ? 'Cash on delivery' : `Online payment · ${order.paymentStatus}`}</span></div></div><p className="text-lg font-bold">{money(order.total)}</p></div><div className="mt-5 grid gap-3 sm:grid-cols-2">{order.items.map((item, index) => <div key={`${item.product}-${index}`} className="flex items-center gap-3"><img className="h-14 w-12 rounded object-cover" src={assetUrl(item.image) || imageFallback} alt="" /><div><p className="text-sm font-semibold">{item.name}</p><p className="text-xs text-muted">Qty {item.quantity} · {money(item.price)}</p></div></div>)}</div><div className="mt-5 border-t border-[#eee] pt-4 text-xs text-muted"><p>Delivering to {order.address.name}, {order.address.line1}, {order.address.city} {order.address.postalCode}</p>{order.shippingNote && <p className="mt-2">Tracking update: {order.shippingNote}</p>}</div>{['pending', 'confirmed'].includes(order.status) && <button className="btn btn-ghost mt-4 min-h-9 px-3 text-xs" onClick={() => cancel(order._id)}>Cancel order</button>}</article>)}</div>}
  </main>;
}

function Account() {
  const { user, setUser } = useStore();
  const [addresses, setAddresses] = useState([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '', line1: '', line2: '', city: '', state: '', postalCode: '', country: 'India', isDefault: false });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '' });
  const load = useCallback(() => api.get('/users/addresses').then(({ data }) => setAddresses(data)).catch(errorToast), []);
  useEffect(() => { load(); }, [load]);
  if (!user) return <Navigate to="/login" replace />;
  const saveProfile = async (event) => { event.preventDefault(); try { const { data } = await api.put('/users/profile', { name: user.name, phone: user.phone }); setUser(data.user); toast.success('Profile saved.'); } catch (error) { errorToast(error); } };
  const saveAddress = async (event) => { event.preventDefault(); try { if (editing) await api.put(`/users/addresses/${editing}`, form); else await api.post('/users/addresses', form); setEditing(false); load(); toast.success('Address saved.'); } catch (error) { errorToast(error); } };
  const savePassword = async (event) => { event.preventDefault(); try { await api.put('/users/password', password); setPassword({ currentPassword: '', newPassword: '' }); toast.success('Password updated.'); } catch (error) { errorToast(error); } };
  return <main className="container min-h-[60vh] py-10 sm:py-14"><p className="text-xs font-bold uppercase tracking-[.18em] text-moss">Your corner</p><h1 className="display mt-2 text-4xl font-bold">Hello, {user.name.split(' ')[0]}.</h1><div className="mt-8 grid gap-6 lg:grid-cols-2">
    <form className="card p-6" onSubmit={saveProfile}><h2 className="text-lg font-bold">Your profile</h2><label className="label mt-5">Name</label><input className="field" value={user.name} onChange={(event) => setUser({ ...user, name: event.target.value })} /><label className="label mt-4">Email</label><input className="field bg-paper" disabled value={user.email} /><label className="label mt-4">Phone</label><input className="field" value={user.phone || ''} onChange={(event) => setUser({ ...user, phone: event.target.value })} /><button className="btn mt-5">Save changes</button></form>
    <div className="card p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Delivery addresses</h2><button className="text-sm font-semibold text-moss" onClick={() => { setEditing(false); setForm({ name: user.name, phone: user.phone || '', line1: '', line2: '', city: '', state: '', postalCode: '', country: 'India', isDefault: false }); }}>+ Add new</button></div>
      {editing && <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={saveAddress}>{[['name','Full name'],['phone','Phone'],['line1','Address line'],['line2','Address line 2'],['city','City'],['state','State'],['postalCode','Postal code']].map(([key,label]) => <input key={key} required={key!=='line2'} className="field" placeholder={label} value={form[key] || ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />)}<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={form.isDefault} onChange={(event) => setForm({ ...form, isDefault: event.target.checked })} /> Default address</label><button className="btn">Save address</button></form>}
      <div className="mt-4 space-y-3">{addresses.map((address) => <div key={address._id} className="rounded-md border border-[#e8e7e1] p-4 text-sm"><div className="flex justify-between"><strong>{address.name}</strong>{address.isDefault && <span className="pill">Default</span>}</div><p className="mt-2 leading-5 text-muted">{address.line1}, {address.city}, {address.state} {address.postalCode}<br />{address.phone}</p><div className="mt-3 flex gap-4 text-xs"><button className="font-semibold text-moss" onClick={() => { setEditing(address._id); setForm(address); }}>Edit</button><button className="text-clay" onClick={() => api.delete(`/users/addresses/${address._id}`).then(load).catch(errorToast)}>Remove</button></div></div>)}{!addresses.length && <p className="text-sm text-muted">Add an address to make checkout quicker.</p>}</div>
    </div>
    <form className="card p-6" onSubmit={savePassword}><h2 className="text-lg font-bold">Change password</h2><label className="label mt-4">Current password</label><input required type="password" className="field" value={password.currentPassword} onChange={(event) => setPassword({ ...password, currentPassword: event.target.value })} /><label className="label mt-4">New password</label><input required minLength="8" type="password" className="field" value={password.newPassword} onChange={(event) => setPassword({ ...password, newPassword: event.target.value })} /><button className="btn mt-5">Update password</button></form>
  </div></main>;
}

function Admin() {
  const { user } = useStore();
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState('overview');
  if (!user) return <Navigate to="/login?admin=true" replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return <main className="container min-h-[65vh] py-8 sm:py-12"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-moss">Shopmate admin</p><h1 className="display mt-2 text-4xl font-bold">Good morning, {user.name.split(' ')[0]}.</h1></div><a className="btn btn-light" href={`${import.meta.env.VITE_API_URL || '/api'}/admin/reports/sales.csv`} onClick={(event) => { event.preventDefault(); api.get('/admin/reports/sales.csv', { responseType: 'blob' }).then(({ data }) => { const url = URL.createObjectURL(data); const link = document.createElement('a'); link.href = url; link.download = 'shopmate-sales.csv'; link.click(); URL.revokeObjectURL(url); }).catch(errorToast); }}>Download sales CSV</a></div>
    <div className="mt-8 flex gap-2 overflow-auto border-b border-[#e2e1da] pb-3">{['overview','products','categories','orders','customers','coupons','reviews','settings'].map((name) => <button key={name} onClick={() => setTab(name)} className={`rounded-full px-4 py-2 text-sm capitalize ${tab === name ? 'bg-ink text-white' : 'hover:bg-[#e9e8e1]'}`}>{name}</button>)}</div>
    {tab === 'overview' ? <AdminOverview stats={stats} setStats={setStats} /> : <AdminSection tab={tab} />}
  </main>;
}

function AdminOverview({ stats, setStats }) {
  useEffect(() => { api.get('/admin/stats').then(({ data }) => setStats(data)).catch(errorToast); }, [setStats]);
  if (!stats) return <p className="py-12 text-muted">Loading your store overview…</p>;
  const cards = [['Customers', stats.users], ['Products', stats.products], ['Orders', stats.orders], ['Revenue', money(stats.revenue)]];
  const chartMonths = Array.from({ length: 12 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - 11 + index);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    return stats.monthly.find((item) => item._id.year === year && item._id.month === month) || { _id: { year, month }, revenue: 0 };
  });
  const maxRevenue = Math.max(1, ...chartMonths.map((item) => item.revenue));
  return <div className="mt-6"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{cards.map(([label, value]) => <div className="card p-5" key={label}><p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p><p className="display mt-3 text-3xl font-bold">{value}</p></div>)}</div>
    <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]"><section className="card p-6"><h2 className="text-lg font-bold">Revenue over the last 12 months</h2><div className="mt-8 flex h-48 items-end gap-2">{chartMonths.map((item) => <div key={`${item._id.year}-${item._id.month}`} className="group flex h-full flex-1 flex-col justify-end"><div title={money(item.revenue)} className="min-h-1 rounded-t bg-moss transition group-hover:bg-clay" style={{ height: `${Math.max(3, (item.revenue / maxRevenue) * 90)}%` }} /><span className="mt-2 truncate text-center text-[10px] text-muted">{new Date(item._id.year, item._id.month - 1).toLocaleDateString('en', { month: 'short' })}</span></div>)}</div></section>
      <section className="card p-6"><h2 className="text-lg font-bold">Order pulse</h2><div className="mt-4 space-y-3">{['pending','confirmed','shipped','delivered','cancelled'].map((status) => <div key={status} className="flex justify-between text-sm"><span className="capitalize text-muted">{status}</span><strong>{stats.statuses[status] || 0}</strong></div>)}</div><h3 className="mt-6 border-t border-[#eee] pt-5 text-sm font-bold">Needs a restock</h3><div className="mt-3 space-y-2">{stats.lowStock.map((item) => <p key={item._id} className="flex justify-between text-xs"><span>{item.name}</span><span className="font-bold text-clay">{item.stock} left</span></p>)}{!stats.lowStock.length && <p className="text-xs text-muted">All stocked up.</p>}</div></section></div>
    <section className="card mt-5 p-6"><h2 className="text-lg font-bold">Recent orders</h2><div className="mt-4 overflow-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="text-xs uppercase text-muted"><tr><th className="pb-3">Order</th><th className="pb-3">Customer</th><th className="pb-3">Status</th><th className="pb-3">Total</th></tr></thead><tbody>{stats.recentOrders.map((order) => <tr key={order._id} className="border-t border-[#eee]"><td className="py-3">#{order._id.slice(-8).toUpperCase()}</td><td>{order.user?.name}</td><td className="capitalize">{order.status}</td><td>{money(order.total)}</td></tr>)}</tbody></table></div></section>
  </div>;
}

function AdminSection({ tab }) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState({});
  const [uploading, setUploading] = useState(false);
  const [categories, setCategories] = useState([]);
  const endpoint = { products: '/admin/products', categories: '/admin/categories', orders: '/admin/orders', customers: '/admin/users', coupons: '/admin/coupons', reviews: '/admin/reviews' }[tab];
  const load = useCallback(async () => { if (!endpoint) return; try { const { data } = await api.get(endpoint, { params: q ? { q } : {} }); setItems(data); } catch (error) { errorToast(error); } }, [endpoint, q]);
  useEffect(() => { load(); if (tab === 'products') api.get('/categories').then(({ data }) => setCategories(data)).catch(errorToast); }, [load, tab]);
  const submit = async (event) => {
    event.preventDefault();
    try {
      if (tab === 'products') await api.post('/admin/products', { ...form, price: Number(form.price), compareAtPrice: Number(form.compareAtPrice), stock: Number(form.stock), images: String(form.images || '').split('\n').map((url) => url.trim()).filter(Boolean) });
      if (tab === 'categories') await api.post('/admin/categories', form);
      if (tab === 'coupons') await api.post('/admin/coupons', { ...form, value: Number(form.value), minOrder: Number(form.minOrder || 0), maxDiscount: Number(form.maxDiscount || 0) });
      setForm({}); toast.success('Saved successfully.'); load();
    } catch (error) { errorToast(error); }
  };
  if (tab === 'settings') return <SettingsPanel />;
  const hasCreate = ['products','categories','coupons'].includes(tab);
  const title = { products:'Products', categories:'Categories', orders:'Orders', customers:'Customers', coupons:'Coupons', reviews:'Customer reviews' }[tab];
  return <section className="mt-6">
    {hasCreate && <details className="card mb-5 p-5"><summary className="cursor-pointer font-semibold">+ Add {tab === 'products' ? 'a product' : tab === 'categories' ? 'a category' : 'a coupon'}</summary><form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
      {tab === 'products' && <><input required className="field" placeholder="Product name" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /><select required className="field" value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="">Choose category</option>{categories.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select><input required type="number" min="0" step=".01" className="field" placeholder="Price (₹)" value={form.price || ''} onChange={(e) => setForm({ ...form, price: e.target.value })} /><input type="number" min="0" className="field" placeholder="Compare-at price" value={form.compareAtPrice || ''} onChange={(e) => setForm({ ...form, compareAtPrice: e.target.value })} /><input type="number" min="0" className="field" placeholder="Stock" value={form.stock || ''} onChange={(e) => setForm({ ...form, stock: e.target.value })} /><input className="field" placeholder="Tags, comma separated" value={Array.isArray(form.tags) ? form.tags.join(', ') : form.tags || ''} onChange={(e) => setForm({ ...form, tags: e.target.value.split(',').map((tag) => tag.trim()) })} /><textarea className="field sm:col-span-2" placeholder="Description" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /><textarea className="field sm:col-span-2" placeholder="Image URLs (one per line)" value={form.images || ''} onChange={(e) => setForm({ ...form, images: e.target.value })} /><label className="text-sm sm:col-span-2">Upload product images<input className="field mt-2" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={async (event) => { const files = [...event.target.files]; if (!files.length) return; const body = new FormData(); files.forEach((file) => body.append('images', file)); setUploading(true); try { const { data } = await api.post('/admin/upload', body, { headers: { 'Content-Type': 'multipart/form-data' } }); setForm((current) => ({ ...current, images: [current.images, ...data.images].filter(Boolean).join('\n') })); toast.success('Images uploaded.'); } catch (error) { errorToast(error); } finally { setUploading(false); event.target.value = ''; } }} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(form.featured)} onChange={(e) => setForm({ ...form, featured: e.target.checked })} /> Featured</label></>}
      {tab === 'categories' && <><input required className="field" placeholder="Category name" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /><input className="field" placeholder="Image URL" value={form.image || ''} onChange={(e) => setForm({ ...form, image: e.target.value })} /><textarea className="field sm:col-span-2" placeholder="Description" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></>}
      {tab === 'coupons' && <><input required className="field" placeholder="Coupon code" value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /><select className="field" value={form.type || 'percent'} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="percent">Percent discount</option><option value="fixed">Fixed discount</option></select><input required type="number" min="0" className="field" placeholder="Value" value={form.value || ''} onChange={(e) => setForm({ ...form, value: e.target.value })} /><input type="number" min="0" className="field" placeholder="Minimum order" value={form.minOrder || ''} onChange={(e) => setForm({ ...form, minOrder: e.target.value })} /><input type="number" min="0" className="field" placeholder="Max discount (0 = unlimited)" value={form.maxDiscount || ''} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} /><input type="number" min="0" className="field" placeholder="Usage limit (0 = unlimited)" value={form.usageLimit || ''} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} /></>}
      <button disabled={uploading} className="btn w-fit">Save {tab.slice(0, -1)}</button>
    </form></details>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{title} <span className="text-sm font-normal text-muted">({items.length})</span></h2>{['orders','customers','products'].includes(tab) && <input className="field max-w-xs" placeholder={`Search ${tab}`} value={q} onChange={(e) => setQ(e.target.value)} />}</div>
    <div className="space-y-3">{items.map((item) => <AdminRow key={item._id} item={item} tab={tab} onChange={load} />)}{!items.length && <p className="card p-8 text-center text-sm text-muted">Nothing here yet.</p>}</div>
  </section>;
}

function AdminRow({ item, tab, onChange }) {
  const [note, setNote] = useState(item.shippingNote || '');
  const [status, setStatus] = useState(item.status || '');
  const [stock, setStock] = useState(item.stock);
  const [customerOrders, setCustomerOrders] = useState(null);
  const save = async (updates) => { try { await api.put(`/admin/${tab}/${item._id}`, updates); toast.success('Updated.'); onChange(); } catch (error) { errorToast(error); } };
  if (tab === 'products') return <article className="card flex flex-wrap items-center gap-4 p-4"><img className="h-16 w-14 rounded object-cover" src={productImage(item)} alt="" /><div className="min-w-40 flex-1"><p className="font-semibold">{item.name}</p><p className="mt-1 text-xs text-muted">{item.category?.name} · {money(item.price)}</p></div><label className="text-xs text-muted">Stock <input className="field mt-1 w-20 py-2" type="number" value={stock} onChange={(e) => setStock(e.target.value)} onBlur={() => Number(stock) !== item.stock && save({ stock: Number(stock) })} /></label><span className={`pill ${item.active ? '' : 'bg-[#f5e5e0] text-clay'}`}>{item.active ? 'Active' : 'Archived'}</span><button className="btn btn-light min-h-9 px-3 text-xs" onClick={() => { const name = window.prompt('Product name', item.name); if (name === null) return; const price = window.prompt('Product price', item.price); if (price === null) return; const nextStock = window.prompt('Stock quantity', stock); if (nextStock !== null) save({ name, price: Number(price), stock: Number(nextStock) }); }}>Edit</button><button className="btn btn-ghost min-h-9 px-3 text-xs" onClick={() => save({ active: !item.active })}>{item.active ? 'Archive' : 'Restore'}</button></article>;
  if (tab === 'categories') return <article className="card flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{item.name}</p><p className="text-xs text-muted">{item.slug} · {item.description}</p></div><div className="flex gap-4"><button className="text-sm text-moss" onClick={async () => { const name = window.prompt('Category name', item.name); if (name && name.trim()) { try { await api.put(`/admin/categories/${item._id}`, { name: name.trim() }); onChange(); } catch (error) { errorToast(error); } } }}>Edit</button><button className="text-sm text-clay" onClick={async () => { try { await api.delete(`/admin/categories/${item._id}`); onChange(); } catch (error) { errorToast(error); } }}>Delete</button></div></article>;
  if (tab === 'orders') return <article className="card p-5"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">#{item._id.slice(-8).toUpperCase()} · {item.user?.name}</p><p className="mt-1 text-xs text-muted">{item.user?.email} · {new Date(item.createdAt).toLocaleDateString()} · {money(item.total)}</p><p className="mt-1 text-xs text-muted">{item.address?.line1}, {item.address?.city} {item.address?.postalCode}</p></div><select className="field w-40 py-2 capitalize" value={status} onChange={(e) => setStatus(e.target.value)}>{['pending','confirmed','shipped','delivered','cancelled'].map((value) => <option key={value} value={value}>{value}</option>)}</select></div><div className="mt-4 flex flex-wrap gap-2"><input className="field flex-1" placeholder="Shipping or tracking note" value={note} onChange={(e) => setNote(e.target.value)} /><button className="btn min-h-10" onClick={() => save({ status, shippingNote: note })}>Update order</button><button className="btn btn-light min-h-10" onClick={() => { const line1 = window.prompt('Delivery address line 1', item.address?.line1 || ''); if (line1 !== null) save({ address: { ...item.address, line1 } }); }}>Edit address</button></div></article>;
  if (tab === 'customers') return <article className="card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{item.name} <span className="text-xs font-normal text-muted">{item.email}</span></p><p className="mt-1 text-xs text-muted">Joined {new Date(item.createdAt).toLocaleDateString()} · {item.blocked ? 'Blocked' : item.active ? 'Active' : 'Deactivated'}</p></div><div className="flex gap-2"><button className="btn btn-light min-h-9 px-3 text-xs" onClick={async () => { try { setCustomerOrders((await api.get(`/admin/users/${item._id}/orders`)).data); } catch (error) { errorToast(error); } }}>View orders</button><button className="btn btn-ghost min-h-9 px-3 text-xs" onClick={() => api.patch(`/admin/users/${item._id}/block`, { blocked: !item.blocked }).then(onChange).catch(errorToast)}>{item.blocked ? 'Unblock' : 'Block'}</button><button className="btn btn-ghost min-h-9 px-3 text-xs" onClick={() => api.patch(`/admin/users/${item._id}/block`, { active: !item.active }).then(onChange).catch(errorToast)}>{item.active ? 'Deactivate' : 'Activate'}</button></div></div>{customerOrders && <div className="mt-4 border-t border-[#eee] pt-3">{customerOrders.length ? customerOrders.map((order) => <p key={order._id} className="flex justify-between gap-2 py-1 text-xs"><span>#{order._id.slice(-8).toUpperCase()} · {new Date(order.createdAt).toLocaleDateString()} · <span className="capitalize">{order.status}</span></span><strong>{money(order.total)}</strong></p>) : <p className="text-xs text-muted">No orders on record.</p>}</div>}</article>;
  if (tab === 'coupons') return <article className="card flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{item.code} <span className="pill ml-2">{item.type === 'percent' ? `${item.value}%` : money(item.value)}</span></p><p className="text-xs text-muted">{item.description || `Minimum order ${money(item.minOrder)}`} · Used {item.usedCount} times · {item.active ? 'Active' : 'Inactive'}</p></div><div className="flex gap-4"><button className="text-sm text-moss" onClick={() => api.put(`/admin/coupons/${item._id}`, { active: !item.active }).then(onChange).catch(errorToast)}>{item.active ? 'Disable' : 'Enable'}</button><button className="text-sm text-clay" onClick={() => api.delete(`/admin/coupons/${item._id}`).then(onChange).catch(errorToast)}>Delete</button></div></article>;
  return <article className="card flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{item.product?.name || 'Product'} · {item.user?.name}</p><p className="mt-1 text-sm text-muted">{'★'.repeat(item.rating)} · {item.comment}</p></div><div className="flex gap-3"><button className="text-sm text-moss" onClick={() => api.put(`/admin/reviews/${item._id}`, { approved: !item.approved }).then(onChange).catch(errorToast)}>{item.approved ? 'Hide' : 'Approve'}</button><button className="text-sm text-clay" onClick={() => api.delete(`/admin/reviews/${item._id}`).then(onChange).catch(errorToast)}>Delete</button></div></article>;
}

function SettingsPanel() {
  const [settings, setSettings] = useState(null);
  const [banners, setBanners] = useState('[]');
  useEffect(() => { api.get('/settings').then(({ data }) => { setSettings(data); setBanners(JSON.stringify(data.banners || [], null, 2)); }).catch(errorToast); }, []);
  if (!settings) return <p className="mt-6 text-muted">Loading store settings…</p>;
  const save = async (event) => {
    event.preventDefault();
    try {
      const parsedBanners = JSON.parse(banners);
      if (!Array.isArray(parsedBanners)) throw new Error('Banners must be a JSON array.');
      const { data } = await api.put('/admin/settings', { ...settings, banners: parsedBanners, shippingCharge: Number(settings.shippingCharge), freeShippingThreshold: Number(settings.freeShippingThreshold) });
      setSettings(data); setBanners(JSON.stringify(data.banners || [], null, 2)); toast.success('Store settings saved.');
    } catch (error) { errorToast(error); }
  };
  return <form className="card mt-6 max-w-2xl p-6" onSubmit={save}><h2 className="text-lg font-bold">Store settings</h2><label className="label mt-5">Store name</label><input className="field" value={settings.storeName} onChange={(e) => setSettings({ ...settings, storeName: e.target.value })} /><label className="label mt-4">Promo text</label><input className="field" value={settings.promoText} onChange={(e) => setSettings({ ...settings, promoText: e.target.value })} /><div className="mt-4 grid gap-4 sm:grid-cols-2"><div><label className="label">Shipping charge</label><input type="number" min="0" className="field" value={settings.shippingCharge} onChange={(e) => setSettings({ ...settings, shippingCharge: e.target.value })} /></div><div><label className="label">Free shipping above</label><input type="number" min="0" className="field" value={settings.freeShippingThreshold} onChange={(e) => setSettings({ ...settings, freeShippingThreshold: e.target.value })} /></div></div><label className="label mt-4">Homepage banners (JSON array)</label><textarea className="field min-h-40 font-mono text-xs" value={banners} onChange={(e) => setBanners(e.target.value)} /><p className="mt-2 text-xs text-muted">Each banner can include title, subtitle, image, and link.</p><button className="btn mt-6">Save settings</button></form>;
}

function Protected({ children }) {
  const { user, ready } = useStore();
  const location = useLocation();
  if (!ready) return <main className="container py-24 text-center text-muted">Getting your Shopmate ready…</main>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return children;
}

export default function App() {
  const { ready } = useStore();
  if (!ready) return <main className="grid min-h-screen place-items-center text-sm text-muted">A little moment…</main>;
  return <><Header /><Routes>
    <Route path="/" element={<Home />} /><Route path="/shop" element={<Shop />} /><Route path="/product/:slug" element={<ProductDetail />} />
    <Route path="/login" element={<Auth />} /><Route path="/register" element={<Auth />} /><Route path="/forgot-password" element={<Auth />} />
    <Route path="/cart" element={<CartPage />} /><Route path="/wishlist" element={<WishlistPage />} /><Route path="/checkout" element={<Protected><Checkout /></Protected>} /><Route path="/orders" element={<Protected><Orders /></Protected>} /><Route path="/account" element={<Protected><Account /></Protected>} />
    <Route path="/admin/login" element={<Auth />} /><Route path="/admin/*" element={<Admin />} /><Route path="*" element={<main className="container py-24 text-center"><h1 className="display text-4xl font-bold">That page wandered off.</h1><Link to="/" className="btn mt-5">Back to home</Link></main>} />
  </Routes><Footer /></>;
}
