import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Briefcase,
  ChevronDown,
  CheckCheck,
  ClipboardList,
  Eye,
  FileText,
  Loader2,
  Menu,
  Moon,
  BookOpen,
  Package,
  RefreshCcw,
  Server,
  ShoppingCart,
  Sun,
  X,
  Trash2,
  type LucideIcon,
} from "lucide-react";

import { useRefresh } from "../../RefreshContext";
import { useTheme } from "../../ThemeContext";
import {
  notificationService,
  type DatabaseNotification,
} from "../../services/notification.service";
import {
  defaultNotificationPreferences,
  NOTIFICATION_PREFERENCES_UPDATED_EVENT,
  type NotificationPreferences,
} from "../../services/notificationPreference.service";
import {
  getNotificationDescription,
  getNotificationTone,
  getNotificationTitle,
} from "../../utils/notificationText";
import { getAlertasOperativas } from "../../services/contabilidad.service";

interface TopbarProps {
  onNotificationClick?: (route: string) => void;
  onMenuClick?: () => void;
}

const NOTIFICATION_POLL_INTERVAL_MS = 60_000;
const NOTIFICATION_MIN_RELOAD_GAP_MS = 15_000;
const CUSTOM_NOTIFICATION_SOUND_URL =
  String(import.meta.env.VITE_NOTIFICATION_SOUND_URL || "").trim() ||
  "/sounds/notificacion.mp3";

type WebkitAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

type NotificationSectionKey =
  | "cotizaciones"
  | "oportunidades"
  | "ordenes"
  | "inventario"
  | "servicios"
  | "usuarios"
  | "general";

interface NotificationSection {
  key: NotificationSectionKey;
  label: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  items: DatabaseNotification[];
}

async function playGeneratedNotificationSound() {
  const AudioContextConstructor =
    window.AudioContext || (window as WebkitAudioWindow).webkitAudioContext;

  if (!AudioContextConstructor) return;

  const audioContext = new AudioContextConstructor();

  try {
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const oscillator = audioContext.createOscillator();
    const secondOscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const compressor = audioContext.createDynamicsCompressor();
    const now = audioContext.currentTime;

    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(1046.5, now);
    oscillator.frequency.exponentialRampToValueAtTime(1318.5, now + 0.12);

    secondOscillator.type = "sine";
    secondOscillator.frequency.setValueAtTime(1568, now + 0.16);
    secondOscillator.frequency.exponentialRampToValueAtTime(1174.7, now + 0.42);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.75, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

    compressor.threshold.setValueAtTime(-16, now);
    compressor.knee.setValueAtTime(18, now);
    compressor.ratio.setValueAtTime(8, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.18, now);

    oscillator.connect(gain);
    secondOscillator.connect(gain);
    gain.connect(compressor);
    compressor.connect(audioContext.destination);
    oscillator.start(now);
    secondOscillator.start(now + 0.16);
    oscillator.stop(now + 0.54);
    secondOscillator.stop(now + 0.54);

    oscillator.onended = () => {
      void audioContext.close();
    };
  } catch {
    void audioContext.close();
  }
}

async function playNotificationSound(customSoundUrl?: string | null) {
  const soundUrl = String(customSoundUrl || CUSTOM_NOTIFICATION_SOUND_URL || "").trim();

  if (soundUrl) {
    try {
      const audio = new Audio(soundUrl);
      audio.preload = "auto";
      audio.volume = 0.85;
      await audio.play();
      return;
    } catch (error) {
      console.warn("No se pudo reproducir el MP3 de notificacion. Se usara el tono por defecto.", error);
    }
  }

  await playGeneratedNotificationSound();
}

async function requestNativeNotificationPermission() {
  if (!("Notification" in window) || Notification.permission !== "default") {
    return;
  }

  try {
    await Notification.requestPermission();
  } catch (error) {
    console.warn("No se pudo solicitar permiso de notificaciones nativas:", error);
  }
}

function showNativeNotification(notification: DatabaseNotification) {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  const title = getNotificationTitle(notification);
  const body = getNotificationDescription(notification);
  const nativeNotification = new Notification(title, {
    body,
    icon: "/logo_willatec.png",
    badge: "/favicon.svg",
    tag: notification.id,
    requireInteraction: false,
    silent: false,
  });

  nativeNotification.onclick = () => {
    window.focus();
    window.location.assign(notification.data.action_url || "/notificaciones");
    nativeNotification.close();
  };
}

function isCotizacionNotification(notification: DatabaseNotification): boolean {
  const actionUrl = String(notification.data.action_url || "");
  const type = String(notification.type || "");

  return Boolean(
    notification.data.cotizacion_id ||
      actionUrl.includes("/cotizaciones") ||
      type.toLowerCase().includes("cotizacion")
  );
}

function getNotificationSearchText(notification: DatabaseNotification) {
  return [
    notification.type,
    notification.data.title,
    notification.data.description,
    notification.data.message,
    notification.data.action_url,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function getNotificationSectionKey(notification: DatabaseNotification): NotificationSectionKey {
  const text = getNotificationSearchText(notification);

  if (
    notification.data.cotizacion_id ||
    text.includes("/cotizaciones") ||
    text.includes("cotizacion") ||
    text.includes("cotización") ||
    text.includes("modificacion") ||
    text.includes("modificación")
  ) {
    return "cotizaciones";
  }

  if (
    text.includes("oportunidad") ||
    text.includes("licitacion") ||
    text.includes("licitación") ||
    text.includes("wherex") ||
    text.includes("/seguimiento-licitaciones")
  ) {
    return "oportunidades";
  }

  if (
    text.includes("orden") ||
    text.includes("oc ") ||
    text.includes("oc-") ||
    text.includes("/oc-recibidas") ||
    text.includes("/oc-emitidas")
  ) {
    return "ordenes";
  }

  if (
    text.includes("inventario") ||
    text.includes("kardex") ||
    text.includes("stock") ||
    text.includes("producto")
  ) {
    return "inventario";
  }

  if (
    text.includes("licencia") ||
    text.includes("hosting") ||
    text.includes("/servicios")
  ) {
    return "servicios";
  }

  if (
    text.includes("usuario") ||
    text.includes("cliente") ||
    text.includes("auditoria") ||
    text.includes("auditoría")
  ) {
    return "usuarios";
  }

  return "general";
}

const NOTIFICATION_SECTION_META: Record<NotificationSectionKey, Omit<NotificationSection, "items">> = {
  cotizaciones: {
    key: "cotizaciones",
    label: "Cotizaciones",
    description: "Aprobaciones, rechazos y modificaciones",
    icon: FileText,
    accent: "bg-blue-50 text-blue-700 border-blue-200",
  },
  oportunidades: {
    key: "oportunidades",
    label: "Oportunidades",
    description: "Licitaciones, privados y WHEREX",
    icon: Briefcase,
    accent: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  ordenes: {
    key: "ordenes",
    label: "Ordenes de compra",
    description: "OC recibidas, emitidas y documentos",
    icon: ShoppingCart,
    accent: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  inventario: {
    key: "inventario",
    label: "Inventario / Kardex",
    description: "Stock, productos y movimientos",
    icon: Package,
    accent: "bg-amber-50 text-amber-700 border-amber-200",
  },
  servicios: {
    key: "servicios",
    label: "Servicios",
    description: "Licencias, hosting y renovaciones",
    icon: Server,
    accent: "bg-cyan-50 text-cyan-700 border-cyan-200",
  },
  usuarios: {
    key: "usuarios",
    label: "Administracion",
    description: "Usuarios, clientes y auditoria",
    icon: ClipboardList,
    accent: "bg-slate-50 text-slate-700 border-slate-200",
  },
  general: {
    key: "general",
    label: "General",
    description: "Otros avisos del sistema",
    icon: Bell,
    accent: "bg-orange-50 text-orange-700 border-orange-200",
  },
};

const NOTIFICATION_SECTION_ORDER: NotificationSectionKey[] = [
  "cotizaciones",
  "oportunidades",
  "ordenes",
  "inventario",
  "servicios",
  "usuarios",
  "general",
];

export default function Topbar({
  onNotificationClick,
  onMenuClick,
}: TopbarProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<DatabaseNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(
    null
  );
  const [operationalAlertCount, setOperationalAlertCount] = useState(0);
  const [markingAllAsRead, setMarkingAllAsRead] = useState(false);
  const [deletingNotificationId, setDeletingNotificationId] = useState<string | null>(null);
  const [openNotificationSections, setOpenNotificationSections] = useState<Set<NotificationSectionKey>>(
    () => new Set(["cotizaciones"])
  );

  const dropdownRef = useRef<HTMLDivElement>(null);
  const originalTitleRef = useRef(document.title);
  const knownUnreadIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedNotificationsRef = useRef(false);
  const lastNotificationsFetchRef = useRef(0);
  const notificationPreferencesRef = useRef<NotificationPreferences>(defaultNotificationPreferences);
  const { refreshing, refresh } = useRefresh();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    let cancelled = false;
    const loadOperationalAlerts = () => {
      getAlertasOperativas()
        .then((response) => {
          if (!cancelled) setOperationalAlertCount((response.data || []).reduce((sum, item) => sum + Math.max(0, Number(item.total || 0)), 0));
        })
        .catch(() => {
          if (!cancelled) setOperationalAlertCount(0);
        });
    };

    loadOperationalAlerts();
    const intervalId = window.setInterval(loadOperationalAlerts, NOTIFICATION_POLL_INTERVAL_MS);
    const handleRefresh = () => loadOperationalAlerts();
    window.addEventListener("erp:refreshed", handleRefresh);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("erp:refreshed", handleRefresh);
    };
  }, []);

  const unreadCount = notifications.filter(
    (notification) => !notification.read_at
  ).length;
  const notificationSections = useMemo<NotificationSection[]>(() => {
    const grouped = new Map<NotificationSectionKey, DatabaseNotification[]>();
    const sorted = [...notifications].sort(
      (a, b) =>
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime()
    );

    sorted.forEach((notification) => {
      const key = getNotificationSectionKey(notification);
      grouped.set(key, [...(grouped.get(key) || []), notification]);
    });

    return NOTIFICATION_SECTION_ORDER
      .map((key) => ({
        ...NOTIFICATION_SECTION_META[key],
        items: grouped.get(key) || [],
      }))
      .filter((section) => section.items.length > 0);
  }, [notifications]);

  const applyNotifications = (
    data: DatabaseNotification[],
    notifyNewUnread = false
  ) => {
    const unreadIds = data
      .filter((notification) => !notification.read_at)
      .map((notification) => notification.id);
    const newUnreadNotifications = data.filter(
      (notification) =>
        !notification.read_at && !knownUnreadIdsRef.current.has(notification.id)
    );
    const hasNewUnread = newUnreadNotifications.length > 0;

    knownUnreadIdsRef.current = new Set(unreadIds);
    setNotifications(data);

    if (hasLoadedNotificationsRef.current && notifyNewUnread && hasNewUnread) {
      const cotizacionNotifications = newUnreadNotifications.filter(isCotizacionNotification);

      if (cotizacionNotifications.length > 0) {
        window.dispatchEvent(
          new CustomEvent("erp:cotizacion-notification", {
            detail: {
              cotizacionIds: cotizacionNotifications
                .map((notification) => notification.data.cotizacion_id)
                .filter(Boolean),
              notificationIds: cotizacionNotifications.map((notification) => notification.id),
            },
          })
        );
      }

      if (notificationPreferencesRef.current.sound_enabled) {
        void playNotificationSound(notificationPreferencesRef.current.custom_sound_url);
      }

      if (notificationPreferencesRef.current.browser_enabled) {
        showNativeNotification(newUnreadNotifications[0]);
      }
    }

    hasLoadedNotificationsRef.current = true;
  };

  const loadNotifications = async (force = false) => {
    try {
      setNotificationsLoading(true);
      setNotificationsError(null);
      lastNotificationsFetchRef.current = Date.now();
      const [data, preferences] = await Promise.all([
        notificationService.getNotifications({ force }),
        notificationService.getPreferences(),
      ]);
      notificationPreferencesRef.current = preferences;
      applyNotifications(data, true);
    } catch (error) {
      console.error("Error al cargar notificaciones:", error);
      setNotificationsError("No se pudieron cargar las notificaciones.");
    } finally {
      setNotificationsLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const fetchNotifications = (notifyNewUnread = false, force = false) => {
      const elapsed = Date.now() - lastNotificationsFetchRef.current;
      if (!force && elapsed < NOTIFICATION_MIN_RELOAD_GAP_MS) {
        return;
      }

      lastNotificationsFetchRef.current = Date.now();
      Promise.all([
        notificationService.getNotifications({ force }),
        notificationService.getPreferences(),
      ])
        .then(([data, preferences]) => {
          if (!cancelled) {
            notificationPreferencesRef.current = preferences;
            applyNotifications(data, notifyNewUnread);
          }
        })
        .catch((error) => {
          console.error("Error al cargar notificaciones:", error);
        });
    };

    fetchNotifications(false);
    const intervalId = window.setInterval(
      () => fetchNotifications(true),
      NOTIFICATION_POLL_INTERVAL_MS
    );
    const handleFocus = () => fetchNotifications(true);
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchNotifications(true);
      }
    };
    const handleRefresh = () => fetchNotifications(true, true);
    const handlePreferencesUpdated = () => fetchNotifications(false, true);

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("erp:refreshed", handleRefresh);
    window.addEventListener(NOTIFICATION_PREFERENCES_UPDATED_EVENT, handlePreferencesUpdated);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("erp:refreshed", handleRefresh);
      window.removeEventListener(NOTIFICATION_PREFERENCES_UPDATED_EVENT, handlePreferencesUpdated);
    };
  }, []);

  useEffect(() => {
    const originalTitle = originalTitleRef.current;

    document.title =
      unreadCount > 0
        ? `(${unreadCount}) ${originalTitle}`
        : originalTitle;

    return () => {
      document.title = originalTitle;
    };
  }, [unreadCount]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!notificationsOpen || notificationSections.length === 0) return;

    setOpenNotificationSections((current) => {
      const existingVisibleOpen = notificationSections.some((section) =>
        current.has(section.key)
      );

      if (existingVisibleOpen) return current;

      const firstUnreadSection =
        notificationSections.find((section) =>
          section.items.some((notification) => !notification.read_at)
        ) || notificationSections[0];

      return new Set([firstUnreadSection.key]);
    });
  }, [notificationSections, notificationsOpen]);

  const toggleNotificationSection = (key: NotificationSectionKey) => {
    setOpenNotificationSections((current) => {
      const next = new Set(current);

      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }

      return next;
    });
  };

  const handleNotificationClick = async (notification: DatabaseNotification) => {
    setNotificationsOpen(false);

    if (!notification.read_at) {
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notification.id
            ? { ...item, read_at: new Date().toISOString() }
            : item
        )
      );

      try {
        await notificationService.markAsRead(notification.id);
      } catch (error) {
        console.error("Error al marcar notificacion como leida:", error);
      }
    }

    const route = notification.data.action_url || "/notificaciones";

    if (onNotificationClick) {
      onNotificationClick(route);
      return;
    }

    window.location.assign(route);
  };

  const handleMarkNotificationRead = async (notification: DatabaseNotification) => {
    if (notification.read_at) return;

    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notification.id
          ? { ...item, read_at: new Date().toISOString() }
          : item
      )
    );

    try {
      await notificationService.markAsRead(notification.id);
    } catch (error) {
      console.error("Error al marcar notificacion como leida:", error);
    }
  };

  const handleMarkAllAsRead = async () => {
    if (markingAllAsRead || unreadCount === 0) return;

    try {
      setMarkingAllAsRead(true);
      await notificationService.markAllAsRead();
      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((notification) => ({
          ...notification,
          read_at: notification.read_at || readAt,
        }))
      );
    } catch (error) {
      console.error("Error al marcar todas las notificaciones como leidas:", error);
      setNotificationsError("No se pudieron marcar todas como leídas.");
    } finally {
      setMarkingAllAsRead(false);
    }
  };

  const handleDeleteNotification = async (notification: DatabaseNotification) => {
    if (deletingNotificationId) return;

    try {
      setDeletingNotificationId(notification.id);
      await notificationService.delete(notification.id);
      setNotifications((current) => current.filter((item) => item.id !== notification.id));
    } catch (error) {
      console.error("Error al eliminar la notificacion:", error);
      setNotificationsError("No se pudo eliminar la notificación.");
    } finally {
      setDeletingNotificationId(null);
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950 sm:px-4 lg:px-5">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="rounded-2xl border border-slate-200 bg-slate-100 p-2.5 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
          aria-label="Toggle sidebar"
          title="Ocultar / mostrar sidebar"
        >
          <Menu size={22} className="text-slate-700 dark:text-slate-200" />
        </button>
      </div>

      <div className="flex items-center gap-3 sm:gap-4">
        <Link to="/capacitacion" title="Centro de capacitación" aria-label="Centro de capacitación" className="grid size-[42px] shrink-0 place-items-center rounded-2xl border border-slate-200 bg-slate-100 text-slate-700 shadow-sm hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
          <BookOpen size={20} />
        </Link>
        <button
          onClick={toggleTheme}
          className="relative rounded-2xl border border-slate-200 bg-slate-100 p-2.5 text-slate-700 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          title={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
          aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
        >
          {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
        </button>

        <button
          onClick={refresh}
          disabled={refreshing}
          className="relative rounded-2xl border border-slate-200 bg-slate-100 p-2.5 text-slate-700 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          title="Actualizar ERP"
          aria-label="Actualizar ERP"
        >
          {refreshing ? (
            <Loader2 size={20} className="animate-spin" />
          ) : (
            <RefreshCcw size={20} />
          )}
        </button>

        <Link
          to="/operaciones/alertas"
          className="relative rounded-2xl border border-amber-200 bg-amber-50 p-2.5 text-amber-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-100"
          title="Alertas operativas"
          aria-label="Alertas operativas"
        >
          <AlertTriangle size={20} />
          {operationalAlertCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
              {operationalAlertCount > 99 ? "99+" : operationalAlertCount}
            </span>
          )}
        </Link>

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => {
              if (notificationPreferencesRef.current.browser_enabled) {
                void requestNativeNotificationPermission();
              }
              const nextOpen = !notificationsOpen;

              if (nextOpen) {
                loadNotifications(true);
              }

              setNotificationsOpen(nextOpen);
            }}
            className="relative p-3 bg-gradient-to-br from-orange-500 to-red-500 text-white rounded-2xl shadow-lg hover:shadow-xl hover:scale-[1.05] active:scale-[0.98] transition-all duration-300 border border-orange-400/50"
            aria-label="Notificaciones"
            title="Ver notificaciones"
          >
            <Bell size={22} className="pointer-events-none" />

            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 bg-red-500 border-2 border-white rounded-full flex items-center justify-center text-[11px] font-black shadow-lg animate-pulse">
                {unreadCount}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute top-16 right-0 z-50 flex max-h-[min(720px,calc(100vh-5.5rem))] w-[min(95vw,460px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="shrink-0 border-b border-slate-200 bg-slate-50/90 p-4 sm:p-5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
                      <Bell className="h-4 w-4" />
                    </span>
                    Notificaciones
                  </h3>

                  <button
                    onClick={() => setNotificationsOpen(false)}
                    className="rounded-lg p-1.5 transition-colors hover:bg-slate-200"
                    aria-label="Cerrar"
                  >
                    <X
                      size={20}
                      className="text-slate-500"
                    />
                  </button>
                </div>

                <p className="text-sm text-slate-500">
                  Haz clic en una notificacion para verla
                </p>
                <button
                  type="button"
                  onClick={() => void handleMarkAllAsRead()}
                  disabled={markingAllAsRead || unreadCount === 0}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 shadow-sm transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {markingAllAsRead ? <Loader2 size={16} className="animate-spin" /> : <CheckCheck size={16} />}
                  {markingAllAsRead ? "Marcando..." : "Marcar todo como leído"}
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {notificationsLoading ? (
                  <div className="p-8 flex items-center justify-center text-slate-500">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : notificationsError ? (
                  <div className="p-6 flex items-start gap-3 text-red-600">
                    <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                    <span className="text-sm font-semibold">
                      {notificationsError}
                    </span>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="p-8 text-center text-slate-500">
                    No hay notificaciones.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {notificationSections.map((section) => {
                      const SectionIcon = section.icon;
                      const isOpen = openNotificationSections.has(section.key);
                      const sectionUnreadCount = section.items.filter(
                        (notification) => !notification.read_at
                      ).length;

                      return (
                        <section key={section.key} className="bg-white">
                          <button
                            type="button"
                            onClick={() => toggleNotificationSection(section.key)}
                            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${section.accent}`}>
                                <SectionIcon size={17} />
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-extrabold text-slate-900">
                                  {section.label}
                                </span>
                                <span className="block truncate text-xs font-semibold text-slate-500">
                                  {section.description}
                                </span>
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {sectionUnreadCount > 0 && (
                                <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-black text-white">
                                  {sectionUnreadCount}
                                </span>
                              )}
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
                                {section.items.length}
                              </span>
                              <ChevronDown
                                size={18}
                                className={`text-slate-500 transition-transform ${isOpen ? "rotate-180" : ""}`}
                              />
                            </div>
                          </button>

                          {isOpen && (
                            <div className="border-t border-slate-100">
                              {section.items.map((notification, index) => {
                                const isRead = !!notification.read_at;
                                const title = getNotificationTitle(notification);
                                const description =
                                  getNotificationDescription(notification);
                                const tone = getNotificationTone(notification);
                                const createdAt = new Date(notification.created_at);
                                const formattedDate = Number.isNaN(createdAt.getTime())
                                  ? ""
                                  : createdAt.toLocaleString("es-PE", {
                                      day: "2-digit",
                                      month: "short",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                      timeZone: "America/Lima",
                                    });

                                return (
                                  <div
                                    key={notification.id}
                                    onClick={() => handleNotificationClick(notification)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter" || event.key === " ") {
                                        event.preventDefault();
                                        void handleNotificationClick(notification);
                                      }
                                    }}
                                    className={`w-full cursor-pointer border-b border-slate-100 bg-white p-3 text-left transition-colors last:border-b-0 hover:bg-slate-50 ${
                                      isRead ? "opacity-80" : ""
                                    }`}
                                    style={{ animationDelay: `${index * 60}ms` }}
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                        <div
                                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                                            tone === "success"
                                              ? "border-emerald-200 bg-emerald-100 text-emerald-600"
                                              : tone === "warning"
                                              ? "border-orange-200 bg-orange-100 text-orange-600"
                                              : "border-blue-200 bg-blue-100 text-blue-600"
                                          }`}
                                        >
                                          <Bell size={17} />
                                        </div>

                                        <div className="min-w-0 flex-1">
                                          <h4 className="truncate text-sm font-extrabold leading-tight text-slate-900">
                                            {title}
                                          </h4>

                                          {description && (
                                            <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">
                                              {description}
                                            </p>
                                          )}

                                          <div className="mt-2 flex items-center gap-2">
                                            {formattedDate && (
                                              <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500">
                                                {formattedDate}
                                              </span>
                                            )}

                                            {!isRead && (
                                              <div className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                                        <button
                                          type="button"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            void handleMarkNotificationRead(notification);
                                          }}
                                          disabled={isRead}
                                          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                                            isRead
                                              ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                                              : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800"
                                          }`}
                                          title={isRead ? "Esta notificacion ya esta leida" : "Marcar esta notificacion como leida"}
                                          aria-label={isRead ? "Esta notificacion ya esta leida" : "Marcar esta notificacion como leida"}
                                        >
                                          <Eye size={15} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            void handleNotificationClick(notification);
                                          }}
                                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 hover:text-emerald-800"
                                          title="Abrir esta notificacion"
                                          aria-label="Abrir esta notificacion"
                                        >
                                          <ArrowRight size={15} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            void handleDeleteNotification(notification);
                                          }}
                                          disabled={deletingNotificationId === notification.id}
                                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 transition-colors hover:bg-red-100 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                                          title="Eliminar notificación"
                                          aria-label="Eliminar notificación"
                                        >
                                          {deletingNotificationId === notification.id ? (
                                            <Loader2 size={15} className="animate-spin" />
                                          ) : (
                                            <Trash2 size={15} />
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="shrink-0 border-t border-slate-200 bg-slate-50 p-3">
                <button
                  onClick={() => {
                    setNotificationsOpen(false);
                    onNotificationClick?.("/notificaciones");
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                >
                  Ver todas las notificaciones
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
