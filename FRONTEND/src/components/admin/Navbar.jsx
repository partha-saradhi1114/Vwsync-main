import { useContext, useState, useRef, useEffect, useMemo } from "react";
import { AuthContext } from "../../context/AuthContext";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { NotificationContext } from "../../context/NotificationContext";
import { useTheme } from "../../context/ThemeContext";
import { io } from "socket.io-client";
import NavbarAdminNav from "./NavbarAdminNav";
import NavbarSupportAdminNav from "../../pages/support-admin/NavbarSupportAdminNav";
import {
  Bell,
  UserCircle,
  ChevronDown,
  LogOut,
  User,
  Key,
  Settings,
  Palette,
  Check,
  Moon,
  X,
  CheckCircle,
  Trash2,
  Menu,
  ChevronRight,
  Info
} from "lucide-react";

import { baseURL } from "../../api";

const socket = io(baseURL, {
  transports: ["websocket", "polling"],
});

const Navbar = ({ currentTheme, onThemeChange, setMobileOpen }) => {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();

  const [showMenu, setShowMenu] = useState(false);
  const [showThemeDropdown, setShowThemeDropdown] = useState(false);

  const menuRef = useRef(null);
  const themeRef = useRef(null);
  const bellRef = useRef(null);

  const {
    unreadCount,
    notifications,
    markAsRead,
    markAllAsRead,
    clearAll,
    bellOpen,
    setBellOpen,
  } = useContext(NotificationContext);

  const { themeColor } = useTheme();
  const [idlePopup, setIdlePopup] = useState(null);

  const breadcrumbs = useMemo(() => {
    const pathnames = location.pathname.split("/").filter((x) => x);
    return pathnames.map((value, index) => {
      const last = index === pathnames.length - 1;
      const to = `/${pathnames.slice(0, index + 1).join("/")}`;
      const label = value.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
      return { label, to, last };
    });
  }, [location.pathname]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setShowMenu(false);
      if (themeRef.current && !themeRef.current.contains(e.target)) setShowThemeDropdown(false);
      if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [setBellOpen]);

  useEffect(() => {
    if (!user) return;
    socket.on("connect", () => {
      socket.emit("authenticate", user._id);
      socket.emit("register", "admin");
    });
    socket.on("admin-notification", (data) => {
      if (data.title === "Employee Idle Alert") {
        setIdlePopup(data);
        setTimeout(() => setIdlePopup(null), 6000);
      }
    });
    return () => {
      socket.off("connect");
      socket.off("admin-notification");
    };
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const recentNotifications = notifications.slice(0, 6);

  return (
    <>
      {idlePopup && (
        <div className="fixed top-20 right-4 z-[100] bg-white border-l-4 border-red-500 p-4 rounded-r-lg shadow-2xl w-80 animate-slide-in">
          <div className="flex items-start gap-3">
            <div className="bg-red-100 p-2 rounded-full">
              <Bell size={18} className="text-red-600" />
            </div>
            <div className="flex-1">
              <h4 className="text-sm font-bold text-slate-900">{idlePopup.title}</h4>
              <p className="text-xs text-slate-500 mt-1">{idlePopup.message}</p>
              <button
                onClick={() => { navigate("/admin/notifications"); setBellOpen(false); }}
                className="mt-2 text-indigo-600 text-xs font-semibold hover:underline"
              >
                View Details →
              </button>
            </div>
            <button onClick={() => setIdlePopup(null)} className="text-slate-400 hover:text-slate-600">
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      <nav
        className="h-[60px] flex items-center justify-between px-4 shadow-md transition-all relative z-30"
        style={{ backgroundColor: themeColor }}
      >
        <div className="flex items-center gap-4">
          <button
            className="md:hidden p-2 text-white hover:bg-white/10 rounded-md transition-colors"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={20} />
          </button>

          {user?.navTemplate === "navbar" && (
            <Link to="/admin/dashboard" className="hidden md:flex items-center">
              <img
                src={user?.companyLogo || "https://image2url.com/r2/default/images/1774247571292-e7459e42-1868-4206-bd5c-bb4c59de5716.png"}
                alt="Logo"
                className="h-10 w-auto object-contain bg-white/10 rounded px-2 py-0.5"
              />
            </Link>
          )}
        </div>

        {/* <div className="hidden sm:flex items-center gap-2 text-sm text-white/80">
            <Link to="/admin/dashboard" className="hover:text-white transition-colors font-medium">Home</Link>
            {breadcrumbs.length > 0 && <ChevronRight size={14} className="text-white/40" />}
            {breadcrumbs.map((crumb, idx) => (
              <div key={idx} className="flex items-center gap-2">
                {crumb.last ? (
                  <span className="text-white font-bold">{crumb.label}</span>
                ) : (
                  <>
                    <Link to={crumb.to} className="hover:text-white transition-colors">{crumb.label}</Link>
                    <ChevronRight size={14} className="text-white/40" />
                  </>
                )}
              </div>
            ))}
          </div> */}

        {/* Navigation Links in Center on Desktop when layout is Navbar */}
        {user?.navTemplate === "navbar" && (
          <div className="hidden md:flex flex-1 items-center justify-center">
            {user?.role === "support-admin" ? (
              <NavbarSupportAdminNav theme={currentTheme} inline={true} />
            ) : (
              <NavbarAdminNav theme={currentTheme} inline={true} />
            )}
          </div>
        )}

        <div className="flex items-center gap-2 md:gap-4">
          <div className="relative" ref={themeRef}>
            <button
              onClick={() => setShowThemeDropdown(!showThemeDropdown)}
              className="p-2 text-white hover:bg-white/10 rounded-full transition-all"
            >
              <Palette size={20} />
            </button>
            {showThemeDropdown && (
              <div className="absolute top-12 right-0 bg-white border border-slate-200 rounded-lg shadow-xl w-48 z-50 py-2 animate-in fade-in slide-in-from-top-2">
                <div className="px-4 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b mb-1">Theme</div>
                {[
                  { id: 'bubbles', label: 'Bubbles' },
                  { id: 'image', label: 'Green' },
                  { id: 'white', label: 'Light' },
                  { id: 'dark', label: 'Dark' }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { onThemeChange(t.id); setShowThemeDropdown(false); }}
                    className="w-full flex items-center justify-between px-4 py-2 hover:bg-slate-50 text-sm text-slate-700 font-medium transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      {t.id === "dark" && <Moon size={14} className="text-slate-400" />}
                      {t.label}
                    </div>
                    {currentTheme === t.id && <Check size={14} className="text-indigo-600" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative" ref={bellRef}>
            <button
              onClick={() => setBellOpen(!bellOpen)}
              className="p-2 text-white hover:bg-white/10 rounded-full transition-all relative"
            >
              <Bell size={20} />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 bg-red-500 text-white text-[10px] font-bold h-4 min-w-[16px] px-1 rounded-full flex items-center justify-center border-2 border-white shadow-sm">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="absolute top-12 right-0 w-80 bg-white border border-slate-200 rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                  <span className="text-slate-900 font-bold text-sm flex items-center gap-2">
                    Notifications
                    {unreadCount > 0 && <span className="bg-indigo-100 text-indigo-600 text-[10px] px-2 py-0.5 rounded-full">{unreadCount} new</span>}
                  </span>
                  <button onClick={() => setBellOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={16} /></button>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {recentNotifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                      <Bell size={32} className="opacity-20 mb-2" />
                      <p className="text-xs">No new notifications</p>
                    </div>
                  ) : (
                    recentNotifications.map((n) => (
                      <div
                        key={n._id}
                        onClick={() => {
                          markAsRead(n._id);
                          if (n.type === "notice") navigate("/admin/notices");
                          else navigate("/admin/notifications");
                          setBellOpen(false);
                        }}
                        className={`px-4 py-3 border-b border-slate-50 cursor-pointer hover:bg-slate-50 transition-colors flex gap-3 ${!n.isRead ? "bg-indigo-50/30" : ""}`}
                      >
                        <div className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${!n.isRead ? "bg-indigo-500" : "bg-slate-200"}`} />
                        <div className="flex-1 min-w-0">
                          {n.title && <p className="text-xs font-bold text-slate-900 truncate">{n.title}</p>}
                          <p className="text-xs text-slate-600 leading-snug line-clamp-2">{n.message}</p>
                          <p className="text-[10px] text-slate-400 mt-1">{new Date(n.date || n.createdAt).toLocaleString()}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-t border-slate-100 text-[11px] font-medium">
                  <button onClick={markAllAsRead} disabled={unreadCount === 0} className="text-indigo-600 hover:text-indigo-800 disabled:opacity-50 flex items-center gap-1">
                    <CheckCircle size={12} /> Mark read
                  </button>
                  <button onClick={clearAll} className="text-red-500 hover:text-red-700 flex items-center gap-1">
                    <Trash2 size={12} /> Clear
                  </button>
                  <button onClick={() => { navigate("/admin/notifications"); setBellOpen(false); }} className="text-slate-500 hover:text-slate-700">View all →</button>
                </div>
              </div>
            )}
          </div>

          <div className="w-[1px] h-6 bg-white/20 mx-1 hidden md:block" />

          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="flex items-center gap-2 p-1 hover:bg-white/10 rounded-lg transition-all"
            >
              <div className="w-8 h-8 rounded-full bg-white text-indigo-600 flex items-center justify-center font-bold text-xs shadow-sm">
                {(user?.name?.trim()?.charAt(0) || "A").toUpperCase()}
              </div>
              <div className="hidden md:flex flex-col items-start leading-tight">
                <span className="text-xs font-bold text-white">{user?.name || "Admin"}</span>
                <span className="text-[10px] text-white/70 font-bold uppercase">{user?.planType || "Plan"}</span>
              </div>
              <ChevronDown size={14} className={`text-white transition-transform ${showMenu ? "rotate-180" : ""}`} />
            </button>
            {showMenu && (
              <div className="absolute top-12 right-0 bg-white border border-slate-200 rounded-xl shadow-2xl w-56 z-50 overflow-hidden py-1 animate-in fade-in slide-in-from-top-2">
                <div className="px-4 py-2 border-b border-slate-50 bg-slate-50/50 md:hidden">
                  <p className="text-xs font-bold text-slate-900">{user?.name}</p>
                  <p className="text-[10px] text-indigo-500 font-bold">{user?.planType}</p>
                </div>
                <button
                  onClick={() => {
                    if (user?.role === "support-admin") {
                      navigate("/support-admin/profile");
                    } else {
                      navigate("/admin/profile");
                    }
                    setShowMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  <User size={16} className="text-slate-400" /> View Profile
                </button>
                <button onClick={() => { navigate("/admin/change-password"); setShowMenu(false); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 transition-colors">
                  <Key size={16} className="text-slate-400" /> Change Password
                </button>
                <div className="h-[1px] bg-slate-100 my-1" />
                <button onClick={() => { navigate("/admin/rules"); setShowMenu(false); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 transition-colors">
                  <Settings size={16} className="text-slate-400" /> Company Rules
                </button>
                <button onClick={() => { navigate("/admin/issues"); setShowMenu(false); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 transition-colors">
                  <Info size={16} className="text-slate-400" /> Report Issue
                </button>
                <div className="h-[1px] bg-slate-100 my-1" />
                <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 transition-colors">
                  <LogOut size={16} /> Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>
    </>
  );
};

export default Navbar;