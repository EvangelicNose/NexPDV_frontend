import { useState } from "react";
import {
  BarChart3,
  Boxes,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  Menu,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  WalletCards,
  Zap,
} from "lucide-react";
import { Outlet } from "react-router-dom";
import { useAuth } from "../../features/auth/auth-context";
import { Sidebar } from "./Sidebar"
import { initials } from "../../lib/initials"

const navigation = [
  { to: "/", label: "Visão geral", icon: LayoutDashboard, end: true },
  { to: "/pedidos", label: "Pedidos", icon: ClipboardList },
  { to: "/venda", label: "Venda", icon: ShoppingCart },
  { to: "/venda-rapida", label: "Venda rápida", icon: Zap },
  { to: "/caixa", label: "Caixa", icon: WalletCards },
  { to: "/catalogo", label: "Catálogo", icon: PackageSearch },
  { to: "/estoque", label: "Estoque", icon: Boxes },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { to: "/equipe", label: "Equipe", icon: Users },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
];

export function AppLayout() {
  const {
    session,
    currentEstablishment,
    switchEstablishment,
    exitImpersonation,
    logout,
  } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <div className={`app-shell ${collapsed ? "is-collapsed" : ""}`}>
      <Sidebar
        className="sidebar"
        closeButtonClassName="icon-button mobile-close ml-auto"
        items={navigation}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onLogout={() => void logout()}
        helpLabel="Central de ajuda"
      />
      <div className="app-column">
        <header className="topbar">
          <div className="topbar-start">
            <button
              className="icon-button desktop-menu"
              onClick={() => setCollapsed((value) => !value)}
              aria-label="Alternar menu"
            >
              {collapsed ? (
                <PanelLeftOpen size={20} />
              ) : (
                <PanelLeftClose size={20} />
              )}
            </button>
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu size={21} />
            </button>
            <div className="flex flex-row items-center gap-3">
              <span className="store-indicator" />
              <div className="flex flex-col">
                <small className="font-bold">Unidade atual</small>
                <select
                  aria-label="Trocar estabelecimento"
                  value={currentEstablishment?.id ?? ""}
                  onChange={(event) => switchEstablishment(event.target.value)}
                  disabled={!session || session.establishments.length < 2}
                >
                  {session?.establishments.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div className="topbar-end">
            {session?.impersonation?.active && (
              <button
                className="return-admin-button"
                onClick={() => void exitImpersonation()}
              >
                <ShieldCheck size={15} />
                <span>Modo de acesso</span>
                <strong>Voltar ao console</strong>
                <RotateCcw size={14} />
              </button>
            )}
            <div className="user-avatar" title={session?.user.name}>
              {initials(session?.user.name)}
            </div>
          </div>
        </header>
        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
