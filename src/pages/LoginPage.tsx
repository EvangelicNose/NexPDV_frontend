import { useState, type SubmitEvent } from "react";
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
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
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
    <div className="grid min-h-screen grid-cols-[minmax(420px,0.9fr)_minmax(460px,1.1fr)] bg-white max-[1050px]:grid-cols-2 max-[860px]:block">
      <section className="flex flex-col justify-center gap-11 px-[clamp(28px,7vw,120px)] py-12 max-[860px]:min-h-screen max-[860px]:items-center max-[860px]:gap-8 max-[860px]:px-5 max-[860px]:py-9">
        <header className="max-[860px]:w-[min(100%,440px)]">
          <Logo />
          <p className="mt-2.5 mb-0 text-[15px] text-muted">
            Gestão inteligente para o seu ponto de venda
          </p>
        </header>

        <div className="w-[min(100%,440px)] rounded-[18px] border border-[#eef0ea] bg-white px-9.5 pt-10 pb-8 shadow-[0_24px_60px_rgba(32,37,31,0.09)] max-[1050px]:px-6.5 max-[1050px]:pt-8 max-[1050px]:pb-6.5 max-[430px]:rounded-[14px] max-[430px]:px-[18px] max-[430px]:pt-[26px] max-[430px]:pb-[22px]">
          <h2 className="mt-0 mb-7 text-[34px] tracking-[-1.2px] text-ink max-[430px]:text-[28px]">
            Login
          </h2>
          <form onSubmit={submit} className="grid gap-4">
            <label className={inputBox}>
              <span className="sr-only">E-mail</span>
              <span className={inputIcon} aria-hidden="true">
                <Mail size={19} />
              </span>
              <input
                className={inputField}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail"
                autoComplete="email"
                required
              />
            </label>
            <label className={inputBox}>
              <span className="sr-only">Senha</span>
              <span className={inputIcon} aria-hidden="true">
                <LockKeyhole size={19} />
              </span>
              <PasswordInput
                wrapperClassName="min-w-0 flex-1"
                className={`${inputField} pr-12`}
                buttonClassName="top-1/2 -translate-y-1/2"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha"
                autoComplete="current-password"
                required
                minLength={8}
              />
            </label>
            <div className="mt-0.5 mb-1.5 flex items-center justify-between gap-3 text-[13px] max-[430px]:flex-col max-[430px]:items-start">
              <label className="relative flex cursor-pointer items-center gap-2.5 text-[#384039]">
                <span>Lembrar e-mail</span>
                <input
                  type="checkbox"
                  role="switch"
                  className="peer absolute size-px opacity-0"
                />
                <i
                  aria-hidden="true"
                  className="relative h-[22px] w-10 rounded-full bg-line transition-all duration-200 after:absolute after:top-[3px] after:left-[3px] after:size-4 after:rounded-full after:bg-white after:shadow-[0_1px_3px_rgba(32,37,31,0.25)] after:transition-all after:duration-200 peer-checked:bg-green peer-checked:after:translate-x-[18px] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green"
                />
              </label>
              <a href="#recuperar" className={link}>
                Esqueci minha senha
              </a>
            </div>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button
              className="flex h-[54px] items-center justify-center gap-2.5 rounded-[11px] border-[1.5px] border-[#d6dbcf] bg-[#e8ebe4] text-base font-bold text-ink shadow-[0_10px_24px_rgba(32,37,31,0.08)] transition-all duration-200 hover:-translate-y-px hover:bg-[#d6dbcf] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:translate-y-0 disabled:opacity-70"
              disabled={loading}
            >
              {loading ? (
                <LoaderCircle className="spin" size={20} />
              ) : (
                <>
                  Entrar <ArrowRight size={19} />
                </>
              )}
            </button>
          </form>
          <p className="mt-6 mb-0 text-center text-[13px] text-[#70776f]">
            Ainda não usa o NexPDV?{" "}
            <Link to="/cadastro" className={link}>
              Crie sua empresa
            </Link>
          </p>
          <p className="mt-2.5 mb-0 text-center text-[12px] text-[#8b9189]">
            Precisa de ajuda?{" "}
            <a href="mailto:suporte@nexpdv.com.br" className={link}>
              Fale com o suporte
            </a>
          </p>
        </div>
      </section>

      <section className="relative isolate flex flex-col justify-between gap-8 overflow-hidden px-[clamp(28px,5vw,80px)] pt-[72px] max-[860px]:hidden">
        <div
          className="absolute top-[8%] -right-[30%] -z-1 h-[78%] w-[120%] rounded-[48%_52%_0_0/60%_55%_0_0] bg-[#e8ebe4]"
          aria-hidden="true"
        />
        <div
          className="absolute bottom-0 left-[6%] -z-1 h-1/2 w-[66%] rounded-[55%_45%_0_0/70%_60%_0_0] bg-[#f1f3ee]"
          aria-hidden="true"
        />
        <div className="ml-auto max-w-[560px] text-ink">
          <span className="eyebrow">Operação em sintonia</span>
          <h1 className="mt-0 mb-5 text-[length:clamp(36px,4vw,58px)] leading-[1.05] tracking-[-2.5px]">
            Seu negócio inteiro,
            <br />
            no mesmo ritmo.
          </h1>
          <p className="m-0 text-[17px] leading-[1.65] text-[#4d544b]">
            Do primeiro pedido ao fechamento do caixa, decisões mais rápidas e
            uma operação que flui.
          </p>
          <ul className="mt-7 mb-0 flex list-none flex-wrap gap-x-[22px] gap-y-2.5 p-0">
            <li className={feature}>
              <CheckCircle2 size={17} className="text-green" /> Visão em tempo real
            </li>
            <li className={feature}>
              <CheckCircle2 size={17} className="text-green" /> Controle por unidade
            </li>
            <li className={feature}>
              <ShieldCheck size={17} className="text-green" /> Dados protegidos
            </li>
          </ul>
        </div>
        <PosIllustration />
      </section>
    </div>
  );
}

const inputBox =
  "flex h-[54px] items-stretch rounded-[11px] border-[1.5px] border-line bg-white transition-all duration-200 focus-within:border-[#b4bba9] focus-within:shadow-[0_0_0_4px_#e8ebe4]";
const inputIcon =
  "grid w-[54px] flex-none place-items-center border-r-[1.5px] border-line text-muted";
const inputField =
  "h-full w-full min-w-0 flex-1 border-0 bg-transparent px-4 text-ink outline-none";
const link = "font-bold text-green";
const feature = "flex items-center gap-[7px] text-[13px] font-semibold";

function PosIllustration() {
  return (
    <svg
      className="ml-auto block w-[min(100%,620px)]"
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
