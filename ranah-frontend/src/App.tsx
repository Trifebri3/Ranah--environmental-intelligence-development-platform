/**
 * Kerangka utama antarmuka RANAH (Calm Intelligence Workspace + PWA).
 * Di sini kita atur navigasi simpel (Beranda, Percakapan, Proyek, Perpustakaan,
 * Perjalananku, Pengaturan), bottom bar buat HP biar berasa aplikasi native,
 * pusat notifikasi, aksesibilitas WCAG 2.2 AA, dan maskot hidup Tunas.
 */
import { useEffect, useState } from 'react';
import {
  Home,
  MessageCircle,
  FolderKanban,
  Compass,
  Sprout,
  BookOpen,
  SlidersHorizontal,
  ShieldCheck,
  Accessibility,
  PanelLeftClose,
  PanelLeftOpen,
  Bell,
  Download,
  LayoutGrid,
  X,
  CheckCheck,
  LogOut,
} from 'lucide-react';
import { api } from './services/api';
import { RanahLogo } from './components/shared/RanahLogo';
import { RanahMascot } from './components/shared/RanahMascot';
import { HomeView } from './features/home/HomeView';
import { ChatWorkspace } from './components/chat/ChatWorkspace';
import { AnalysisHubView } from './features/analysis/AnalysisHubView';
import { ProjectsView } from './features/projects/ProjectsView';
import { KnowledgeCenterView } from './features/knowledge/KnowledgeCenterView';
import { MyJourneyView } from './features/journey/MyJourneyView';
import { PreferencesView } from './features/preferences/PreferencesView';
import { AdminSettingsView } from './features/admin/AdminSettingsView';
import { PublicChatExperience, AuthUser } from './features/public/PublicChatExperience';
import {
  RanahNotificationItem,
  getStoredNotifications,
  saveNotifications,
  requestNativeNotificationPermission,
  pushRanahNotification,
} from './utils/notifications';

type Tab =
  | 'beranda'
  | 'ngobrol'
  | 'proyekku'
  | 'jelajahi'
  | 'perjalananku'
  | 'perpustakaan'
  | 'preferensi'
  | 'admin';

const AUTH_TOKEN_KEY = 'ranah_auth_token';

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [tab, setTab] = useState<Tab>(() => {
    const p = new URLSearchParams(window.location.search).get('tab');
    if (p && ['beranda', 'ngobrol', 'proyekku', 'jelajahi', 'perjalananku', 'perpustakaan', 'preferensi'].includes(p)) {
      return p as Tab;
    }
    return 'beranda';
  });
  const [overview, setOverview] = useState<any>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  // Mobile "Lainnya" Native Bottom Sheet
  const [showMobileMore, setShowMobileMore] = useState(false);

  // PWA Install Prompt
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  // Notifications Center
  const [notifications, setNotifications] = useState<RanahNotificationItem[]>(getStoredNotifications);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [toastNotif, setToastNotif] = useState<RanahNotificationItem | null>(null);

  // WCAG 2.2 AA Accessibility Preferences
  const [showA11y, setShowA11y] = useState(false);
  const [textScale, setTextScale] = useState<'normal' | 'large' | 'xlarge'>('normal');
  const [highContrast, setHighContrast] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-text-scale', textScale);
  }, [textScale]);
  useEffect(() => {
    document.documentElement.setAttribute('data-high-contrast', String(highContrast));
  }, [highContrast]);
  useEffect(() => {
    document.documentElement.setAttribute('data-reduced-motion', String(reducedMotion));
  }, [reducedMotion]);

  // Capture PWA beforeinstallprompt event
  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      pushRanahNotification('RANAH Terpasang!', 'Sekarang RANAH bisa dibuka langsung seperti aplikasi native di layar utama.');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Listen to live app notifications
  useEffect(() => {
    const onNotify = (e: Event) => {
      const item = (e as CustomEvent<RanahNotificationItem>).detail;
      if (!item) return;
      setNotifications((prev) => [item, ...prev].slice(0, 20));
      setToastNotif(item);
      window.setTimeout(() => setToastNotif((cur) => (cur?.id === item.id ? null : cur)), 4500);
    };
    window.addEventListener('ranah-notify', onNotify);
    return () => window.removeEventListener('ranah-notify', onNotify);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api.getAuthMe(token)
      .then((res) => {
        if (res.authenticated && res.user) {
          setAuthUser(res.user);
        } else {
          localStorage.removeItem(AUTH_TOKEN_KEY);
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, []);

  const handleAuthenticated = (token: string, user: AuthUser) => {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    setAuthUser(user);
    setTab('beranda');
    pushRanahNotification('Selamat datang di RANAH!', `Masuk sebagai ${user.name} (${user.email}). Semua fitur terbuka!`);
  };

  const handleLogout = () => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setAuthUser(null);
  };

  useEffect(() => {
    if (!authUser) return;
    api.getOverview().then(setOverview).catch(() => {});
  }, [tab, authUser]);

  const handleInstallClick = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } else {
      setShowInstallHelp(true);
    }
  };

  const handleEnableNotifications = async () => {
    const perm = await requestNativeNotificationPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      await pushRanahNotification(
        'Notifikasi RANAH Aktif!',
        'Tunas akan mengabarimu saat analisis selesai atau ada pengingat Eco Challenge.'
      );
    }
  };

  const markAllRead = () => {
    const next = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(next);
    saveNotifications(next);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleStartChat = (prompt: string) => {
    setPendingPrompt(prompt);
    setTab('ngobrol');
  };

  const handleHomeNavigate = (target: string) => {
    const map: Record<string, Tab> = {
      pengetahuan: 'perpustakaan',
      analisis: 'jelajahi',
      proyek: 'proyekku',
      percakapan: 'ngobrol',
    };
    setTab(map[target] || (target as Tab));
  };

  const navItems: { id: Tab; label: string; icon: any }[] = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'ngobrol', label: 'Percakapan', icon: MessageCircle },
    { id: 'proyekku', label: 'Proyek', icon: FolderKanban },
    { id: 'perpustakaan', label: 'Perpustakaan', icon: BookOpen },
    { id: 'perjalananku', label: 'Perjalananku', icon: Sprout },
    { id: 'preferensi', label: 'Pengaturan', icon: SlidersHorizontal },
  ];

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F2] text-[#354F3D] text-sm font-medium">
        Memuat RANAH...
      </div>
    );
  }

  if (!authUser) {
    return (
      <>
        <PublicChatExperience onAuthenticated={handleAuthenticated} />
        <RanahMascot />
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[#F8F7F2] text-[#223026]">
      {/* Desktop Calm Warm-Ivory Sidebar */}
      <aside
        aria-label="Navigasi utama RANAH"
        className={`hidden md:flex flex-col shrink-0 bg-[#F8F7F2] border-r border-[#E9E3D8] transition-all ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="p-4 flex items-center justify-between">
          <button
            onClick={() => setTab('beranda')}
            className="flex items-center gap-2.5 text-left"
            aria-label="Kembali ke Beranda RANAH"
          >
            <RanahLogo size={32} />
            {!collapsed && (
              <div>
                <div className="font-heading font-extrabold text-lg leading-none tracking-tight text-[#223026]">
                  RANAH
                </div>
                <div className="text-[10px] text-[#4E5E53] mt-0.5">Your environmental buddy</div>
              </div>
            )}
          </button>
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Perluas navigasi' : 'Ciutkan navigasi'}
            className="w-8 h-8 rounded-lg hover:bg-[#E7EDE5] text-[#4E5E53] flex items-center justify-center"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="px-2.5 py-2 space-y-1 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition text-left ${
                  active
                    ? 'bg-[#E7EDE5] text-[#354F3D] font-semibold'
                    : 'text-[#4E5E53] hover:bg-[#EFECE4] hover:text-[#223026]'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#354F3D]" />
                )}
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom: User Google Profile + Install App + Accessibility + Restricted Intelligence Console */}
        <div className="p-3 space-y-1.5 border-t border-[#E9E3D8]">
          {authUser && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white border border-[#E9E3D8]">
              <div className="flex items-center gap-2 min-w-0">
                {authUser.picture ? (
                  <img src={authUser.picture} alt={authUser.name} className="w-7 h-7 rounded-full shrink-0" />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#354F3D] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                    {(authUser.name || 'U').slice(0, 2).toUpperCase()}
                  </div>
                )}
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#223026] truncate">{authUser.name}</div>
                    <div className="text-[10px] text-[#6E7C72] truncate">{authUser.email}</div>
                  </div>
                )}
              </div>
              <button
                onClick={handleLogout}
                title="Keluar ke Mode Publik"
                aria-label="Keluar ke Mode Publik"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#7A877D] hover:bg-[#F8F7F2] hover:text-[#B96D61] shrink-0 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!isInstalled && (
            <button
              onClick={handleInstallClick}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#E7EDE5] hover:bg-[#354F3D] text-[#354F3D] hover:text-white transition"
            >
              <Download className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Install Aplikasi RANAH</span>}
            </button>
          )}

          <div className="relative">
            <button
              onClick={() => setShowA11y((s) => !s)}
              aria-expanded={showA11y}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#4E5E53] hover:bg-[#EFECE4] transition"
            >
              <Accessibility className="w-4 h-4 shrink-0 text-[#354F3D]" />
              {!collapsed && <span>Aksesibilitas (WCAG AA)</span>}
            </button>

            {showA11y && (
              <div className="absolute bottom-12 left-0 w-60 bg-white border border-[#E9E3D8] rounded-2xl shadow-lg p-3.5 z-50 space-y-3 text-xs">
                <div className="font-bold text-[#223026]">Preferensi Kenyamanan Baca</div>
                <div className="space-y-1">
                  <div className="text-[#4E5E53]">Ukuran Teks</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['normal', 'large', 'xlarge'] as const).map((sz) => (
                      <button
                        key={sz}
                        onClick={() => setTextScale(sz)}
                        className={`py-1.5 rounded-lg border font-semibold ${
                          textScale === sz
                            ? 'bg-[#354F3D] text-white border-[#354F3D]'
                            : 'bg-[#F8F7F2] text-[#223026] border-[#E9E3D8]'
                        }`}
                      >
                        {sz === 'normal' ? 'A' : sz === 'large' ? 'A+' : 'A++'}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[#223026]">Mode Kontras Tinggi</span>
                  <input
                    type="checkbox"
                    checked={highContrast}
                    onChange={(e) => setHighContrast(e.target.checked)}
                    className="accent-[#354F3D] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[#223026]">Kurangi Animasi</span>
                  <input
                    type="checkbox"
                    checked={reducedMotion}
                    onChange={(e) => setReducedMotion(e.target.checked)}
                    className="accent-[#354F3D] w-4 h-4"
                  />
                </label>
              </div>
            )}
          </div>

          <button
            onClick={() => setTab('admin')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition ${
              tab === 'admin'
                ? 'bg-[#223026] text-white font-semibold'
                : 'text-[#7A877D] hover:bg-[#EFECE4] hover:text-[#223026]'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Intelligence Console (Admin)</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-[72px] md:pb-0">
        {/* Top Native-Style Sticky Header */}
        <header className="sticky top-0 z-30 bg-[#F8F7F2]/95 backdrop-blur border-b border-[#E9E3D8] px-4 sm:px-5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 md:hidden">
            <RanahLogo size={26} />
            <span className="font-heading font-extrabold text-base text-[#223026]">RANAH</span>
          </div>
          <div className="hidden md:block">
            <span className="text-xs font-medium text-[#4E5E53]">
              Understand Systems. Shape Futures. Create Impact. · Your little buddy for a better planet.
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isInstalled && (
              <button
                onClick={handleInstallClick}
                className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#354F3D] text-white text-[11px] font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Install
              </button>
            )}

            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E7EDE5] text-[#354F3D] text-xs font-medium">
              <span className="w-2 h-2 rounded-full bg-[#5D8A66]" />
              RANAH AI Siap ({overview?.counts?.knowledge_documents ?? 4})
            </span>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotifPanel((s) => !s)}
                aria-label="Buka notifikasi RANAH"
                className="relative w-10 h-10 rounded-full bg-white border border-[#E9E3D8] hover:bg-[#E7EDE5] flex items-center justify-center text-[#354F3D] transition"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#B96D61] ring-2 ring-white" />
                )}
              </button>

              {showNotifPanel && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-24px)] bg-white border border-[#E9E3D8] rounded-2xl shadow-xl p-3.5 z-50 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-heading font-bold text-sm text-[#223026]">Notifikasi</span>
                    <button
                      onClick={markAllRead}
                      className="text-[11px] text-[#354F3D] font-semibold inline-flex items-center gap-1 hover:underline"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Tandai dibaca
                    </button>
                  </div>

                  {/* Native OS Notification Permission */}
                  <div className="p-2.5 rounded-xl bg-[#F8F7F2] border border-[#E9E3D8] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#223026]">Notifikasi Perangkat</div>
                      <div className="text-[10px] text-[#4E5E53]">
                        {notifPerm === 'granted'
                          ? 'Aktif di HP / Browser Anda'
                          : 'Terima kabar langsung di layar perangkat'}
                      </div>
                    </div>
                    {notifPerm === 'granted' ? (
                      <button
                        onClick={() =>
                          pushRanahNotification(
                            'Hai dari Tunas!',
                            'Jangan lupa lanjutkan Challenge 7 Hari Bebas Plastik ya~'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#E7EDE5] text-[#354F3D] font-semibold shrink-0"
                      >
                        Tes
                      </button>
                    ) : (
                      <button
                        onClick={handleEnableNotifications}
                        className="px-2.5 py-1.5 rounded-lg bg-[#354F3D] text-white font-semibold shrink-0"
                      >
                        Aktifkan
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-2.5 rounded-xl border ${
                          n.read
                            ? 'bg-white border-[#F1ECE2]'
                            : 'bg-[#E7EDE5]/55 border-[#DCE5D9]'
                        }`}
                      >
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold text-[#223026]">{n.title}</span>
                          <span className="text-[10px] text-[#7A877D] shrink-0">{n.time}</span>
                        </div>
                        <div className="text-[11px] text-[#4E5E53] mt-0.5 leading-snug">{n.body}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Live In-App Toast Notification */}
        {toastNotif && (
          <div
            role="status"
            className="fixed top-16 right-4 z-50 max-w-xs bg-[#223026] text-white rounded-2xl shadow-xl px-4 py-3 text-xs flex items-start gap-2.5"
          >
            <Bell className="w-4 h-4 text-[#D8B98A] shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-bold">{toastNotif.title}</div>
              <div className="text-[#E7EDE5] mt-0.5">{toastNotif.body}</div>
            </div>
            <button onClick={() => setToastNotif(null)} className="text-white/70 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 p-3 sm:p-6 overflow-y-auto">
          {tab === 'beranda' && (
            <HomeView onStartChat={handleStartChat} onNavigate={handleHomeNavigate} />
          )}
          {tab === 'ngobrol' && (
            <ChatWorkspace
              initialPrompt={pendingPrompt}
              onConsumeInitialPrompt={() => setPendingPrompt(null)}
              onOpenProjects={() => setTab('proyekku')}
            />
          )}
          {tab === 'proyekku' && <ProjectsView onStartChat={handleStartChat} />}
          {tab === 'jelajahi' && <AnalysisHubView />}
          {tab === 'perjalananku' && <MyJourneyView onStartChat={handleStartChat} />}
          {tab === 'perpustakaan' && <KnowledgeCenterView />}
          {tab === 'preferensi' && <PreferencesView />}
          {tab === 'admin' && <AdminSettingsView />}
        </main>
      </div>

      {/* Native Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi mobile"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-[#E9E3D8] px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] flex justify-around z-40 shadow-[0_-2px_10px_rgba(34,48,38,0.05)]"
      >
        {[
          { id: 'beranda' as Tab, label: 'Beranda', icon: Home },
          { id: 'ngobrol' as Tab, label: 'Ngobrol', icon: MessageCircle },
          { id: 'proyekku' as Tab, label: 'Proyek', icon: FolderKanban },
          { id: 'perjalananku' as Tab, label: 'Perjalanan', icon: Sprout },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                setShowMobileMore(false);
              }}
              className={`flex flex-col items-center justify-center min-w-[58px] min-h-[46px] rounded-xl text-[10px] font-medium transition ${
                active ? 'text-[#354F3D] bg-[#E7EDE5] font-semibold' : 'text-[#4E5E53]'
              }`}
            >
              <Icon className="w-[18px] h-[18px] mb-0.5" />
              {item.label}
            </button>
          );
        })}
        <button
          onClick={() => setShowMobileMore((s) => !s)}
          className={`flex flex-col items-center justify-center min-w-[58px] min-h-[46px] rounded-xl text-[10px] font-medium transition ${
            showMobileMore ? 'text-[#354F3D] bg-[#E7EDE5] font-semibold' : 'text-[#4E5E53]'
          }`}
        >
          <LayoutGrid className="w-[18px] h-[18px] mb-0.5" />
          Lainnya
        </button>
      </nav>

      {/* Mobile "Lainnya" Native Bottom Sheet */}
      {showMobileMore && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/30 flex items-end"
          onClick={() => setShowMobileMore(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl p-5 pb-8 space-y-3 border-t border-[#E9E3D8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-heading font-bold text-base text-[#223026]">Menu Lainnya</span>
              <button
                onClick={() => setShowMobileMore(false)}
                className="w-8 h-8 rounded-full bg-[#F8F7F2] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {[
                { id: 'perpustakaan' as Tab, label: 'Perpustakaan', icon: BookOpen },
                { id: 'preferensi' as Tab, label: 'Pengaturan & Persona', icon: SlidersHorizontal },
                { id: 'jelajahi' as Tab, label: 'Lab Data & Skenario', icon: Compass },
                { id: 'admin' as Tab, label: 'Intelligence Console', icon: ShieldCheck },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      setTab(m.id);
                      setShowMobileMore(false);
                    }}
                    className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] font-semibold text-[#223026] text-left"
                  >
                    <Icon className="w-4 h-4 text-[#354F3D] shrink-0" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Install PWA Instructions Modal (for iOS / browsers without native prompt) */}
      {showInstallHelp && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setShowInstallHelp(false)}
        >
          <div
            className="bg-white border border-[#E9E3D8] rounded-3xl p-5 max-w-sm w-full space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="font-heading font-bold text-base text-[#223026]">Install RANAH ke Perangkat</div>
              <button onClick={() => setShowInstallHelp(false)} className="p-1 rounded-full hover:bg-[#F8F7F2]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[#4E5E53] leading-relaxed">
              RANAH mendukung pemasangan langsung sebagai aplikasi native (PWA):
            </p>
            <ul className="list-disc pl-4 space-y-1.5 text-[#223026]">
              <li><b>Android (Chrome):</b> Ketuk menu titik tiga (⋮) → pilih <b>Tambahkan ke layar utama / Install App</b>.</li>
              <li><b>iPhone / iPad (Safari):</b> Ketuk tombol <b>Share (↑)</b> → pilih <b>Add to Home Screen</b>.</li>
              <li><b>Desktop (Chrome / Edge):</b> Klik ikon <b>Install (+)</b> di sisi kanan address bar.</li>
            </ul>
            <button
              onClick={() => setShowInstallHelp(false)}
              className="w-full py-2.5 rounded-xl bg-[#354F3D] text-white font-semibold"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}

      {/* Living Mascot: Tunas */}
      <RanahMascot />
    </div>
  );
}
