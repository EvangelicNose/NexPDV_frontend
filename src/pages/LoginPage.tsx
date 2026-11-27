import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Logo } from "../components/brand/Logo";
import { useAuth } from "../features/auth/auth-context";
import { ApiError } from "../lib/api";
import { PasswordInput } from "../components/ui/PasswordInput";

export function LoginPage() {
  const { session, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  if (session) return <Navigate to="/" replace />;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const authenticated = await login({ email, password });
      const from = (location.state as { from?: { pathname?: string } } | null)
        ?.from?.pathname;
      if (authenticated.role === "PLATFORM_ADMIN")
        navigate("/admin", { replace: true });
      else if (authenticated.activeEstablishmentId)
        navigate(from ?? "/", { replace: true });
      else navigate("/selecionar-unidade", { replace: true, state: { from } });
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Não foi possível conectar ao servidor.",
      );
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="login-page">
      <section className="login-side">
        <header className="login-brand">
          <Logo />
          <p>Gestão inteligente para o seu ponto de venda</p>
        </header>

        <div className="login-card">
          <h2>Login</h2>
          <form onSubmit={submit}>
            <label className="login-input">
              <span className="login-sr">E-mail</span>
              <span className="login-input-icon" aria-hidden="true">
                <Mail size={19} />
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail"
                autoComplete="email"
                required
              />
            </label>
            <label className="login-input">
              <span className="login-sr">Senha</span>
              <span className="login-input-icon" aria-hidden="true">
                <LockKeyhole size={19} />
              </span>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha"
                autoComplete="current-password"
                required
                minLength={8}
              />
            </label>
            <div className="login-options">
              <label className="login-switch">
                <span>Lembrar e-mail</span>
                <input type="checkbox" role="switch" />
                <i aria-hidden="true" />
              </label>
              <a href="#recuperar">Esqueci minha senha</a>
            </div>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button className="login-submit" disabled={loading}>
              {loading ? (
                <LoaderCircle className="spin" size={20} />
              ) : (
                <>
                  Entrar <ArrowRight size={19} />
                </>
              )}
            </button>
          </form>
          <p className="login-register">
            Ainda não usa o NexPDV? <Link to="/cadastro">Crie sua empresa</Link>
          </p>
          <p className="login-support">
            Precisa de ajuda?{" "}
            <a href="mailto:suporte@nexpdv.com.br">Fale com o suporte</a>
          </p>
        </div>
      </section>

      <section className="login-showcase">
        <div className="login-blob blob-back" aria-hidden="true" />
        <div className="login-blob blob-front" aria-hidden="true" />
        <div className="login-showcase-copy">
          <span className="eyebrow">Operação em sintonia</span>
          <h1>
            Seu negócio inteiro,
            <br />
            no mesmo ritmo.
          </h1>
          <p>
            Do primeiro pedido ao fechamento do caixa, decisões mais rápidas e
            uma operação que flui.
          </p>
          <ul>
            <li>
              <CheckCircle2 size={17} /> Visão em tempo real
            </li>
            <li>
              <CheckCircle2 size={17} /> Controle por unidade
            </li>
            <li>
              <ShieldCheck size={17} /> Dados protegidos
            </li>
          </ul>
        </div>
        <PosIllustration />
      </section>
    </div>
  );
}

function PosIllustration() {
  return (
    <svg
      className="login-illustration"
      viewBox="0 0 520 360"
      aria-hidden="true"
      focusable="false"
    >
      {/* counter */}
      <rect x="0" y="250" width="520" height="16" rx="8" fill="#c9cfc0" />
      <rect x="14" y="266" width="492" height="94" fill="#dde1d6" />
      {/* plant */}
      <rect x="440" y="206" width="40" height="44" rx="6" fill="#20251f" />
      <path d="M460 206c-20-28-30-56-8-74 6 26 14 46 8 74Z" fill="#366b4a" />
      <path d="M460 206c4-30 22-52 46-56-6 26-22 44-46 56Z" fill="#4f8a62" />
      <path d="M460 206c-14-14-34-20-52-14 14 16 30 18 52 14Z" fill="#c7e46c" />
      {/* card machine */}
      <rect x="350" y="196" width="58" height="54" rx="9" fill="#20251f" />
      <rect x="359" y="204" width="40" height="18" rx="3" fill="#c7e46c" />
      <g fill="#737a70">
        <circle cx="366" cy="232" r="3" />
        <circle cx="379" cy="232" r="3" />
        <circle cx="392" cy="232" r="3" />
        <circle cx="366" cy="242" r="3" />
        <circle cx="379" cy="242" r="3" />
        <circle cx="392" cy="242" r="3" />
      </g>
      {/* terminal base and stand */}
      <rect x="110" y="226" width="200" height="24" rx="8" fill="#5b6258" />
      <rect x="190" y="176" width="40" height="54" rx="4" fill="#3a4038" />
      {/* screen */}
      <rect x="90" y="40" width="240" height="150" rx="14" fill="#20251f" />
      <rect x="102" y="52" width="216" height="126" rx="8" fill="#fff" />
      <rect x="116" y="66" width="80" height="10" rx="5" fill="#20251f" />
      <rect x="116" y="84" width="120" height="7" rx="3.5" fill="#c9cfc0" />
      <g fill="#e8ebe4">
        <rect x="116" y="102" width="56" height="30" rx="6" />
        <rect x="180" y="102" width="56" height="30" rx="6" />
        <rect x="244" y="102" width="56" height="30" rx="6" />
      </g>
      <rect x="116" y="144" width="80" height="20" rx="6" fill="#366b4a" />
      <rect x="244" y="148" width="56" height="12" rx="6" fill="#c7e46c" />
      {/* receipt */}
      <path
        d="M40 250V150h52v100l-6-5-7 5-7-5-6 5-7-5-6 5-7-5Z"
        fill="#fff"
        stroke="#c9cfc0"
        strokeWidth="2"
      />
      <g fill="#c9cfc0">
        <rect x="50" y="164" width="32" height="5" rx="2.5" />
        <rect x="50" y="176" width="24" height="5" rx="2.5" />
        <rect x="50" y="188" width="30" height="5" rx="2.5" />
      </g>
      <rect x="50" y="210" width="32" height="7" rx="3.5" fill="#20251f" />
    </svg>
  );
}
