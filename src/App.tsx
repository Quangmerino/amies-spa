import { useEffect, useMemo, useState } from 'react';
import { Link, Route, Routes, useLocation, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  ChevronRight,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';

type Offer = {
  label: string;
  sessions: number;
  price: number;
  featured?: boolean;
};

type Service = {
  id: string;
  name: string;
  category: string;
  defaultPrice: number;
  defaultSessions: number;
  durationMinutes?: number;
  publicDescription?: string;
  imageUrl?: string;
  displayPriority?: number;
  publicOffers?: Offer[];
};

type Product = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  size?: string;
  imageUrl?: string;
  displayPriority?: number;
};

type ContactInfo = {
  spaName: string;
  spaPhone: string;
  spaZaloPhone: string;
  spaAddress?: string;
};

type CatalogError = 'config' | 'load' | null;

type CatalogData = {
  services: Service[];
  products: Product[];
  contact: ContactInfo;
};

const DEFAULT_CONTACT: ContactInfo = {
  spaName: 'Amies Spa & Beauty',
  spaPhone: '0986815590',
  spaZaloPhone: '0986815590',
  spaAddress: '',
};

const LABELS: Record<string, string> = {
  hair_removal: 'Triệt lông',
  skincare: 'Chăm sóc da',
  acne_treatment: 'Điều trị mụn',
  hair_wash: 'Gội đầu dưỡng sinh',
  filler_botox: 'Filler / Botox',
  nail: 'Nail',
  lash: 'Mi',
  other: 'Dịch vụ khác',
};

const BRAND_TITLE = 'Amies Spa & Beauty';
const MESSENGER_URL = 'https://www.facebook.com/amiespa.beauty';

const formatPhoneDisplay = (raw: string): string => {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return raw || '0986 815 590';
};

const money = (n: number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(n || 0);

const formatStartingPrice = (service: Service): string => {
  const candidates = [
    ...(service.publicOffers || []).map((o) => Number(o.price)),
    Number(service.defaultPrice),
  ].filter((p) => Number.isFinite(p) && p > 0);
  if (!candidates.length) return 'Liên hệ';
  return `Từ ${money(Math.min(...candidates))}`;
};

const formatPriceOrContact = (price: number): string => {
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) return 'Liên hệ';
  return money(value);
};

const zaloUrl = (text: string, zaloPhone = DEFAULT_CONTACT.spaZaloPhone) => {
  const digits = (zaloPhone || DEFAULT_CONTACT.spaZaloPhone).replace(/\D/g, '');
  return `https://zalo.me/${digits || '0986815590'}?text=${encodeURIComponent(text)}`;
};

const normalizeVi = (value: string): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

// Module-level cache so navigating between pages doesn't re-fetch Firestore
let catalogCache: CatalogData | null = null;
let catalogPromise: Promise<CatalogData> | null = null;

async function fetchCatalog(force = false): Promise<CatalogData> {
  if (!force && catalogCache) return catalogCache;
  if (!force && catalogPromise) return catalogPromise;

  const env = import.meta.env;
  if (!env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_PROJECT_ID) {
    console.warn(
      'AmiesSpaWebsite: Missing VITE_FIREBASE_API_KEY or VITE_FIREBASE_PROJECT_ID in build environment.'
    );
    const err = new Error('MISSING_CONFIG');
    err.name = 'ConfigError';
    throw err;
  }

  catalogPromise = (async () => {
    const [
      { initializeApp, getApps },
      { collection, doc, getDoc, getDocs, getFirestore },
    ] = await Promise.all([
      import('firebase/app'),
      import('firebase/firestore'),
    ]);

    const app =
      getApps()[0] ||
      initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      });

    const db = getFirestore(app);
    const [ss, ps, contactSnap] = await Promise.all([
      getDocs(collection(db, 'publicCatalog', 'services', 'items')),
      getDocs(collection(db, 'publicCatalog', 'products', 'items')),
      getDoc(doc(db, 'publicCatalog', 'contact', 'items', 'main')).catch(() => null),
    ]);

    const rawContact = contactSnap?.exists()
      ? (contactSnap.data() as Partial<ContactInfo>)
      : {};
    const contact: ContactInfo = {
      spaName: rawContact.spaName || DEFAULT_CONTACT.spaName,
      spaPhone: rawContact.spaPhone || DEFAULT_CONTACT.spaPhone,
      spaZaloPhone:
        rawContact.spaZaloPhone || rawContact.spaPhone || DEFAULT_CONTACT.spaZaloPhone,
      spaAddress: rawContact.spaAddress || '',
    };

    const data: CatalogData = {
      services: ss.docs
        .map((d) => d.data() as Service)
        .sort((a, b) => (b.displayPriority || 0) - (a.displayPriority || 0)),
      products: ps.docs
        .map((d) => d.data() as Product)
        .sort((a, b) => (b.displayPriority || 0) - (a.displayPriority || 0)),
      contact,
    };
    catalogCache = data;
    return data;
  })();

  try {
    return await catalogPromise;
  } catch (err) {
    catalogPromise = null;
    throw err;
  }
}

function useCatalog() {
  const [services, setServices] = useState<Service[]>(
    () => catalogCache?.services || []
  );
  const [products, setProducts] = useState<Product[]>(
    () => catalogCache?.products || []
  );
  const [contact, setContact] = useState<ContactInfo>(
    () => catalogCache?.contact || DEFAULT_CONTACT
  );
  const [loading, setLoading] = useState(!catalogCache);
  const [error, setError] = useState<CatalogError>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const force = reloadTick > 0;
    if (!catalogCache || force) {
      setLoading(true);
      setError(null);
    }

    fetchCatalog(force)
      .then((data) => {
        if (!alive) return;
        setServices(data.services);
        setProducts(data.products);
        setContact(data.contact);
        setError(null);
      })
      .catch((e: unknown) => {
        console.error('Catalog unavailable', e);
        if (!alive) return;
        const isConfig = e instanceof Error && e.name === 'ConfigError';
        setError(isConfig ? 'config' : 'load');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [reloadTick]);

  const retry = () => setReloadTick((t) => t + 1);

  return { services, products, contact, loading, error, retry };
}

function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function LazyArtImage({ src, alt }: { src?: string; alt: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return null;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  );
}

function CatalogErrorBox({
  error,
  onRetry,
}: {
  error: CatalogError;
  onRetry: () => void;
}) {
  if (!error) return null;
  return (
    <div className="error-box" role="alert">
      <div className="error-box-head">
        <AlertCircle size={18} />
        <b>
          {error === 'config'
            ? 'Danh mục đang được kết nối'
            : 'Chưa thể tải danh mục lúc này'}
        </b>
      </div>
      <p>
        {error === 'config'
          ? 'Bảng giá và sản phẩm đang được cập nhật. Bạn vui lòng nhắn trực tiếp để Amies tư vấn nhanh nhé.'
          : 'Kết nối mạng đang tạm gián đoạn. Bạn có thể thử tải lại hoặc nhắn trực tiếp cho Amies.'}
      </p>
      <div className="error-box-actions">
        {error === 'load' && (
          <button type="button" className="btn btn-light" onClick={onRetry}>
            <RefreshCw size={15} /> Thử lại
          </button>
        )}
        <a
          className="btn btn-rose"
          href={zaloUrl('Xin chào Amies Spa, mình muốn xem bảng giá dịch vụ và mỹ phẩm.')}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle size={15} /> Nhắn Zalo Amies
        </a>
      </div>
    </div>
  );
}

function CardSkeletons({
  count,
  variant = 'service',
}: {
  count: number;
  variant?: 'service' | 'product';
}) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={
            variant === 'service'
              ? 'service-card skeleton-card'
              : 'product-card skeleton-card'
          }
          aria-hidden="true"
        >
          <div className={variant === 'service' ? 'card-img sk-shimmer' : 'product-img sk-shimmer'} />
          <div className={variant === 'service' ? 'card-info' : 'product-copy'}>
            <div className="sk-line sk-title" />
            <div className="sk-line sk-sub" />
            <div className="sk-line sk-price" />
          </div>
        </div>
      ))}
    </>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { contact } = useCatalog();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const scrollAbout = () => {
    setOpen(false);
    document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="top">
      <Link to="/" className="brand">
        <span className="brand-mark">
          <Sparkles size={18} />
        </span>
        <span>
          AMIES<span className="brand-small"> SPA &amp; BEAUTY</span>
        </span>
      </Link>
      <button
        type="button"
        className="menu-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Đóng menu' : 'Mở menu'}
        aria-expanded={open}
        aria-controls="site-nav"
      >
        {open ? <X size={22} /> : <Menu size={22} />}
      </button>
      <nav id="site-nav" className={open ? 'nav open' : 'nav'}>
        <Link to="/dich-vu" onClick={() => setOpen(false)}>
          Dịch vụ
        </Link>
        <Link to="/my-pham" onClick={() => setOpen(false)}>
          Mỹ phẩm
        </Link>
        <button
          type="button"
          className="nav-link-btn"
          onClick={scrollAbout}
        >
          Về Amies
        </button>
        <a
          className="nav-cta"
          href={zaloUrl(
            `Xin chào ${contact.spaName}, mình muốn được tư vấn dịch vụ.`,
            contact.spaZaloPhone
          )}
          target="_blank"
          rel="noreferrer"
        >
          Tư vấn <ArrowUpRight size={15} />
        </a>
      </nav>
    </header>
  );
}

function Footer() {
  const { contact } = useCatalog();
  const telDigits = (contact.spaPhone || DEFAULT_CONTACT.spaPhone).replace(/\D/g, '');
  const mapQuery = contact.spaAddress
    ? encodeURIComponent(`${contact.spaName} ${contact.spaAddress}`)
    : encodeURIComponent(contact.spaName);

  return (
    <footer id="about">
      <div>
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Sparkles size={18} />
          </span>
          <span>
            AMIES<span className="brand-small"> SPA &amp; BEAUTY</span>
          </span>
        </Link>
        <p>Chăm sóc bạn bằng sự dịu dàng và chuyên môn.</p>
      </div>
      <div className="foot-links">
        <a href={`tel:${telDigits || '0986815590'}`}>
          <Phone size={15} /> {formatPhoneDisplay(contact.spaPhone)}
        </a>
        <a
          href={`https://maps.google.com/?q=${mapQuery}`}
          target="_blank"
          rel="noreferrer"
        >
          <MapPin size={15} /> {contact.spaAddress || `Liên hệ ${contact.spaName}`}
        </a>
        <a href={MESSENGER_URL} target="_blank" rel="noreferrer">
          <MessageCircle size={15} /> Facebook Messenger
        </a>
      </div>
      <small>© {new Date().getFullYear()} {contact.spaName}</small>
    </footer>
  );
}

function Contact({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const { contact } = useCatalog();

  const handleZaloClick = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 3000);
        })
        .catch(() => {
          // Clipboard may be unavailable on some browsers — link still opens
        });
    }
  };

  return (
    <div className="contact-wrap">
      <div className="contact-row">
        <a
          className="btn btn-rose"
          href={zaloUrl(text, contact.spaZaloPhone)}
          target="_blank"
          rel="noreferrer"
          onClick={handleZaloClick}
        >
          <MessageCircle size={16} /> Nhắn Zalo
        </a>
        <a
          className="btn btn-light"
          href={MESSENGER_URL}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle size={16} /> Messenger
        </a>
      </div>
      {copied && (
        <span className="copied-hint" role="status">
          <Check size={13} /> Đã chép sẵn lời nhắn — chỉ cần dán vào Zalo nếu cần
        </span>
      )}
    </div>
  );
}

function ServiceCard({ s, index = 0 }: { s: Service; index?: number }) {
  return (
    <Link to={`/dich-vu/${s.id}`} className={`service-card card-art art-${index % 3}`}>
      <div className={`card-img ${s.imageUrl ? 'has-photo' : ''}`}>
        <LazyArtImage src={s.imageUrl} alt={s.name} />
        <span>{LABELS[s.category] || s.category}</span>
      </div>
      <div className="card-info">
        <h3>{s.name}</h3>
        <p>
          {s.publicDescription ||
            `${s.defaultSessions} buổi · ${s.durationMinutes || 60} phút mỗi buổi`}
        </p>
        <b>{formatStartingPrice(s)}</b>
        <ArrowUpRight size={17} />
      </div>
    </Link>
  );
}

function ProductCard({ p }: { p: Product }) {
  return (
    <Link className="product-card" to={`/my-pham/${p.id}`}>
      <div className={`product-img ${p.imageUrl ? 'has-photo' : ''}`}>
        <LazyArtImage src={p.imageUrl} alt={p.name} />
        <span>{p.category}</span>
      </div>
      <div className="product-copy">
        <small>{p.size || 'AMIES SELECTED'}</small>
        <h3>{p.name}</h3>
        <b>{formatPriceOrContact(p.price)}</b>
      </div>
    </Link>
  );
}

function Home() {
  usePageTitle(`${BRAND_TITLE} — Chăm sóc da, triệt lông & mỹ phẩm`);
  const { services, products, loading, error, retry } = useCatalog();

  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">
              <Sparkles size={14} /> AMIES SPA &amp; BEAUTY
            </span>
            <h1>
              Một khoảng dịu dàng
              <br />
              <em>dành riêng cho bạn.</em>
            </h1>
            <p>
              Chăm sóc làn da, yêu chiều bản thân — với liệu trình được thiết kế
              theo nhu cầu của bạn.
            </p>
            <div className="hero-actions">
              <Link to="/dich-vu" className="btn btn-dark">
                Khám phá dịch vụ <ArrowRight size={16} />
              </Link>
              <Link to="/my-pham" className="text-link">
                Xem mỹ phẩm <ArrowDownRight size={16} />
              </Link>
            </div>
            <div className="hero-note">
              <span className="avatars">A · M</span>
              <span>Chăm sóc tận tâm, tư vấn riêng cho từng làn da</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="hero-image">
              <div className="sun-disc" />
              <div className="plant plant-one" />
              <div className="plant plant-two" />
              <div className="image-caption">
                YOUR MOMENT
                <br />
                <b>of calm</b>
              </div>
            </div>
            <div className="floating-note">
              <BadgeCheck size={17} />
              <span>
                Chăm sóc chuẩn
                <br />
                <b>chuyên môn</b>
              </span>
            </div>
          </div>
        </section>

        <section className="trust">
          <span>
            <ShieldCheck /> Liệu trình rõ ràng
          </span>
          <span>
            <Sparkles /> Tư vấn tận tâm
          </span>
          <span>
            <BadgeCheck /> Sản phẩm chọn lọc
          </span>
        </section>

        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">CHĂM SÓC THEO NHU CẦU</span>
              <h2>Dịch vụ nổi bật</h2>
            </div>
            <Link className="text-link" to="/dich-vu">
              Tất cả dịch vụ <ArrowRight size={15} />
            </Link>
          </div>
          {error ? (
            <CatalogErrorBox error={error} onRetry={retry} />
          ) : (
            <>
              <div className="feature-grid">
                {loading ? (
                  <CardSkeletons count={3} variant="service" />
                ) : (
                  services.slice(0, 3).map((s, i) => (
                    <ServiceCard key={s.id} s={s} index={i} />
                  ))
                )}
              </div>
              {!loading && !services.length && (
                <div className="empty">
                  Danh mục dịch vụ đang được cập nhật. Nhắn Amies để được tư vấn.
                </div>
              )}
            </>
          )}
        </section>

        <section className="banner">
          <div>
            <span className="eyebrow">AMIES HOMECARE</span>
            <h2>
              Chăm sóc làn da
              <br />
              tiếp nối tại nhà.
            </h2>
            <p>
              Khám phá sản phẩm được Amies chọn lọc và tư vấn theo tình trạng da.
            </p>
            <Link to="/my-pham" className="btn btn-dark">
              Khám phá mỹ phẩm <ArrowRight size={16} />
            </Link>
          </div>
          <div className="banner-orb">
            <span>
              CARE
              <br />
              WITH
              <br />
              AMIES
            </span>
          </div>
        </section>

        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">GÓC CHĂM SÓC TẠI NHÀ</span>
              <h2>Sản phẩm được yêu thích</h2>
            </div>
            <Link className="text-link" to="/my-pham">
              Xem tất cả <ArrowRight size={15} />
            </Link>
          </div>
          {error ? (
            <CatalogErrorBox error={error} onRetry={retry} />
          ) : (
            <>
              <div className="product-grid">
                {loading ? (
                  <CardSkeletons count={4} variant="product" />
                ) : (
                  products.slice(0, 4).map((p) => (
                    <ProductCard key={p.id} p={p} />
                  ))
                )}
              </div>
              {!loading && !products.length && (
                <div className="empty">Sản phẩm đang được cập nhật.</div>
              )}
            </>
          )}
        </section>

        <section className="final-cta">
          <span className="eyebrow">AMIES LUÔN Ở ĐÂY</span>
          <h2>Bắt đầu từ một cuộc trò chuyện.</h2>
          <p>
            Chia sẻ điều bạn đang quan tâm, Amies sẽ giúp bạn chọn liệu trình phù
            hợp.
          </p>
          <Contact text="Xin chào Amies Spa, mình muốn được tư vấn." />
        </section>
      </main>
      <Footer />
    </>
  );
}

function Services() {
  usePageTitle(`Dịch vụ — ${BRAND_TITLE}`);
  const { services, loading, error, retry } = useCatalog();
  const [category, setCategory] = useState('all');
  const [q, setQ] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(services.map((s) => s.category))),
    [services]
  );

  const normalizedQ = normalizeVi(q);
  const filtered = useMemo(
    () =>
      services.filter((s) => {
        if (category !== 'all' && s.category !== category) return false;
        if (!normalizedQ) return true;
        const haystack = normalizeVi(
          `${s.name} ${LABELS[s.category] || s.category} ${s.publicDescription || ''}`
        );
        return haystack.includes(normalizedQ);
      }),
    [services, category, normalizedQ]
  );

  const groups = category === 'all' ? categories : [category];

  return (
    <>
      <Header />
      <main className="catalog">
        <div className="catalog-intro">
          <span className="eyebrow">AMIES SPA &amp; BEAUTY · DỊCH VỤ</span>
          <h1>
            Chăm sóc theo cách
            <br />
            <em>làn da bạn cần.</em>
          </h1>
          <p>
            Mỗi nhu cầu đều xứng đáng có một liệu trình phù hợp. Xem các lựa chọn
            và mức giá tham khảo bên dưới.
          </p>
        </div>

        <div className="filter-bar">
          <div className="searchbox">
            <Search size={17} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm dịch vụ bạn quan tâm"
              aria-label="Tìm dịch vụ"
            />
          </div>
          <div className="chips">
            <button
              type="button"
              className={category === 'all' ? 'active' : ''}
              onClick={() => setCategory('all')}
            >
              Tất cả
            </button>
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                className={category === c ? 'active' : ''}
                onClick={() => setCategory(c)}
              >
                {LABELS[c] || c}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <CatalogErrorBox error={error} onRetry={retry} />
        ) : loading ? (
          <div className="group">
            <div className="feature-grid">
              <CardSkeletons count={6} variant="service" />
            </div>
          </div>
        ) : (
          <>
            {groups.map((g) => {
              const items = filtered.filter((s) => s.category === g);
              if (!items.length) return null;
              return (
                <section className="group" key={g}>
                  <div className="group-head">
                    <h2>{LABELS[g] || g}</h2>
                    <span>{items.length} lựa chọn</span>
                  </div>
                  <div className="feature-grid">
                    {items.map((s, i) => (
                      <ServiceCard key={s.id} s={s} index={i} />
                    ))}
                  </div>
                </section>
              );
            })}
            {!filtered.length && (
              <div className="empty">Chưa tìm thấy dịch vụ phù hợp.</div>
            )}
          </>
        )}

        <div className="help-callout">
          <div>
            <span className="eyebrow">CHƯA BIẾT CHỌN GÌ?</span>
            <h2>Amies sẵn sàng lắng nghe.</h2>
            <p>
              Nhắn Amies để được tư vấn theo tình trạng da và mong muốn của bạn.
            </p>
          </div>
          <Contact text="Xin chào Amies Spa, mình muốn được tư vấn dịch vụ." />
        </div>
      </main>
      <Footer />
    </>
  );
}

function ServiceDetail() {
  const { id } = useParams();
  const { services, loading, error, retry } = useCatalog();
  const s = services.find((x) => x.id === id);

  usePageTitle(s ? `${s.name} — ${BRAND_TITLE}` : `Chi tiết dịch vụ — ${BRAND_TITLE}`);

  if (error) {
    return (
      <>
        <Header />
        <main className="detail">
          <Link to="/dich-vu" className="back">
            ← Tất cả dịch vụ
          </Link>
          <CatalogErrorBox error={error} onRetry={retry} />
        </main>
        <Footer />
      </>
    );
  }

  if (loading) {
    return (
      <>
        <Header />
        <main className="detail">
          <div className="empty">Đang tải thông tin dịch vụ…</div>
        </main>
        <Footer />
      </>
    );
  }

  if (!s) {
    return (
      <>
        <Header />
        <main className="detail">
          <Link to="/dich-vu" className="back">
            ← Tất cả dịch vụ
          </Link>
          <div className="empty">Không tìm thấy dịch vụ này.</div>
        </main>
        <Footer />
      </>
    );
  }

  const offers: Offer[] = s.publicOffers?.length
    ? [...s.publicOffers].sort((a, b) => a.sessions - b.sessions)
    : [
        {
          label: s.defaultSessions === 1 ? 'Lẻ' : 'Liệu trình',
          sessions: s.defaultSessions,
          price: s.defaultPrice,
        },
      ];

  return (
    <>
      <Header />
      <main className="detail">
        <Link to="/dich-vu" className="back">
          ← Tất cả dịch vụ
        </Link>
        <div className="detail-grid">
          <div className={`detail-art ${s.imageUrl ? 'has-photo' : ''}`}>
            <LazyArtImage src={s.imageUrl} alt={s.name} />
            <span>{LABELS[s.category] || s.category}</span>
          </div>
          <div>
            <span className="eyebrow">{LABELS[s.category] || s.category}</span>
            <h1>{s.name}</h1>
            <p className="lead">
              {s.publicDescription ||
                'Liệu trình chăm sóc được tư vấn phù hợp với nhu cầu của bạn.'}
            </p>
            <div className="offers">
              <h2>Các lựa chọn liệu trình</h2>
              {offers.map((o, i) => (
                <div className={`offer ${o.featured ? 'featured' : ''}`} key={i}>
                  <div>
                    <b>{o.label || `${o.sessions} buổi`}</b>
                    <small>
                      {o.sessions > 1
                        ? `${o.sessions} buổi chăm sóc`
                        : 'Dịch vụ đơn lẻ'}
                    </small>
                  </div>
                  <strong>{formatPriceOrContact(o.price)}</strong>
                </div>
              ))}
            </div>
            <Contact
              text={`Xin chào Amies Spa, mình muốn hỏi về dịch vụ ${s.name}.`}
            />
            <p className="fine">
              Giá tham khảo; nhân viên sẽ xác nhận liệu trình phù hợp trước khi
              sử dụng.
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Products() {
  usePageTitle(`Mỹ phẩm — ${BRAND_TITLE}`);
  const { products, loading, error, retry } = useCatalog();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');

  const cats = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))),
    [products]
  );

  const normalizedQ = normalizeVi(q);
  const list = useMemo(
    () =>
      products.filter((p) => {
        if (cat !== 'all' && p.category !== cat) return false;
        if (!normalizedQ) return true;
        const haystack = normalizeVi(`${p.name} ${p.category} ${p.description || ''}`);
        return haystack.includes(normalizedQ);
      }),
    [products, cat, normalizedQ]
  );

  return (
    <>
      <Header />
      <main className="catalog">
        <div className="catalog-intro">
          <span className="eyebrow">AMIES HOMECARE</span>
          <h1>
            Chăm sóc tốt,
            <br />
            <em>ngay tại nhà.</em>
          </h1>
          <p>
            Mỹ phẩm chọn lọc, nguồn gốc và cách dùng được Amies tư vấn rõ ràng.
          </p>
        </div>

        <div className="filter-bar">
          <div className="searchbox">
            <Search size={17} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm sản phẩm"
              aria-label="Tìm sản phẩm"
            />
          </div>
          <div className="chips">
            <button
              type="button"
              onClick={() => setCat('all')}
              className={cat === 'all' ? 'active' : ''}
            >
              Tất cả
            </button>
            {cats.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setCat(c)}
                className={cat === c ? 'active' : ''}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <CatalogErrorBox error={error} onRetry={retry} />
        ) : loading ? (
          <div className="product-grid large">
            <CardSkeletons count={8} variant="product" />
          </div>
        ) : (
          <>
            <div className="product-grid large">
              {list.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
            {!list.length && (
              <div className="empty">
                {products.length
                  ? 'Chưa tìm thấy sản phẩm phù hợp.'
                  : 'Sản phẩm đang được cập nhật.'}
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}

function ProductDetail() {
  const { id } = useParams();
  const { products, contact, loading, error, retry } = useCatalog();
  const [copied, setCopied] = useState(false);
  const p = products.find((x) => x.id === id);

  usePageTitle(p ? `${p.name} — ${BRAND_TITLE}` : `Chi tiết sản phẩm — ${BRAND_TITLE}`);

  if (error) {
    return (
      <>
        <Header />
        <main className="detail product-detail">
          <Link to="/my-pham" className="back">
            ← Tất cả sản phẩm
          </Link>
          <CatalogErrorBox error={error} onRetry={retry} />
        </main>
        <Footer />
      </>
    );
  }

  if (loading) {
    return (
      <>
        <Header />
        <main className="detail product-detail">
          <div className="empty">Đang tải thông tin sản phẩm…</div>
        </main>
        <Footer />
      </>
    );
  }

  if (!p) {
    return (
      <>
        <Header />
        <main className="detail product-detail">
          <Link to="/my-pham" className="back">
            ← Tất cả sản phẩm
          </Link>
          <div className="empty">Không tìm thấy sản phẩm này.</div>
        </main>
        <Footer />
      </>
    );
  }

  const priceText = formatPriceOrContact(p.price);
  const message = `Xin chào Amies Spa, mình muốn mua ${p.name} — ${priceText}.`;

  const handleBuyZalo = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(message)
        .then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 3000);
        })
        .catch(() => {});
    }
  };

  return (
    <>
      <Header />
      <main className="detail product-detail">
        <Link to="/my-pham" className="back">
          ← Tất cả sản phẩm
        </Link>
        <div className="detail-grid">
          <div className={`detail-art product-detail-art ${p.imageUrl ? 'has-photo' : ''}`}>
            <LazyArtImage src={p.imageUrl} alt={p.name} />
            <span>{p.category}</span>
          </div>
          <div>
            <span className="eyebrow">
              {p.category}
              {p.size ? ` · ${p.size}` : ''}
            </span>
            <h1>{p.name}</h1>
            <p className="price-big">{priceText}</p>
            <p className="lead">{p.description}</p>
            <div className="product-promise">
              <BadgeCheck /> Amies có thể tư vấn cách dùng và lựa chọn phù hợp
              với làn da của bạn.
            </div>
            <a
              className="btn btn-rose buy"
              href={zaloUrl(message, contact.spaZaloPhone)}
              target="_blank"
              rel="noreferrer"
              onClick={handleBuyZalo}
            >
              <MessageCircle size={17} /> Mua ngay qua Zalo{' '}
              <ArrowUpRight size={16} />
            </a>
            {copied && (
              <span className="copied-hint" role="status">
                <Check size={13} /> Đã chép sẵn lời nhắn — chỉ cần dán vào Zalo nếu cần
              </span>
            )}
            <a
              className="text-link"
              href={MESSENGER_URL}
              target="_blank"
              rel="noreferrer"
            >
              Hoặc nhắn qua Messenger <ChevronRight size={15} />
            </a>
            <p className="fine">
              Nút mua hàng mở cuộc trò chuyện với Amies; xác nhận tồn kho và giao
              hàng qua tin nhắn.
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dich-vu" element={<Services />} />
        <Route path="/dich-vu/:id" element={<ServiceDetail />} />
        <Route path="/my-pham" element={<Products />} />
        <Route path="/my-pham/:id" element={<ProductDetail />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  );
}
