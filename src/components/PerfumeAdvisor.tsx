import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Check, MessageCircle, Send, ShoppingBag, Sparkles, X } from "lucide-react";
import type { Perfume } from "../types";
import { AdvisorIntent, evaluateAdvisor, parseAdvisorMessage } from "../advisor/recommend";
import { formatPrice } from "../utils/price";
import { advisorContextKey, saveAdvisorFeedback, stableProductKey } from "../advisor/feedback";
import { logAdvisorQuery } from "../advisor/queryLog";
import { useCart } from "../context/useCart";
import { buildProductInquiryMessage, buildWhatsappUrl } from "../utils/whatsapp";

interface Props {
  perfumes: Perfume[];
  isAdmin: boolean;
  onShowDetails: (perfume: Perfume) => void;
}

type Message = { role: "user"; text: string } | { role: "advisor"; intent: AdvisorIntent };

function AdvisorReply({ intent, perfumes, isAdmin, onShowDetails }: Props & { intent: AdvisorIntent }) {
  const result = useMemo(() => evaluateAdvisor(perfumes, intent), [perfumes, intent]);
  const [limit, setLimit] = useState(3);
  const [feedbackStatus, setFeedbackStatus] = useState("");
  const [addedId, setAddedId] = useState<number>();
  const { addToCart } = useCart();
  const add = (perfume: Perfume) => {
    addToCart(perfume);
    setAddedId(perfume.id);
  };
  const rate = async (perfume: Perfume, signal: "fit" | "no_fit" | "sold") => {
    try {
      const saved = await saveAdvisorFeedback({
        productKey: stableProductKey(perfume.collection, perfume.name, perfume.size, perfume.supplierProductId),
        contextKey: advisorContextKey(intent), signal
      });
      setFeedbackStatus(saved ? "Marca guardada." : "No se pudo guardar la marca.");
    } catch { setFeedbackStatus("No se pudo guardar la marca."); }
  };
  return <div>
    <div className="mb-2 max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-3 text-sm text-[#1A2238] shadow-sm" role="status">{result.reply}</div>
    {result.matches.slice(0, limit).map(match => <article key={match.perfume.id} className="mb-2 flex gap-3 rounded-xl border border-[#E8DDBF] bg-white p-3 shadow-sm">
      <img src={match.perfume.image} alt="" className="h-20 w-16 rounded-md object-cover" loading="lazy"/>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-[#1A2238]">{match.perfume.name}</h3>
        <p className="text-sm font-bold text-[#9A7A1F]">{formatPrice(match.perfume.price)}</p>
        <p className="text-xs text-gray-600">{match.perfume.supplierAvailability === "available" ? "Proveedor disponible para pedido" : "Disponibilidad del proveedor a consultar"}</p>
        <div className="mt-1 space-y-0.5 text-xs leading-4 text-gray-600">
          {(match.reasons.length ? match.reasons : [match.reason]).map(reason => <p key={reason}>{reason}</p>)}
        </div>
        {/* Products with options (aroma, color) need a choice first, so they only link to the detail. */}
        {!match.perfume.variants?.length && <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => add(match.perfume)} aria-label={addedId === match.perfume.id ? `${match.perfume.name} agregado al carrito` : `Agregar ${match.perfume.name} al carrito`}
            className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#1A2238] px-3 text-xs font-semibold text-white hover:bg-[#25304F]">
            {addedId === match.perfume.id ? <><Check size={14}/> Agregado</> : <><ShoppingBag size={14}/> Agregar</>}
          </button>
          <a href={buildWhatsappUrl(buildProductInquiryMessage(match.perfume))} target="_blank" rel="noopener noreferrer" aria-label={`Pedir ${match.perfume.name} por WhatsApp`}
            className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#25D366] px-3 text-xs font-semibold text-white hover:bg-[#1EBE5A]">
            <MessageCircle size={14}/> WhatsApp
          </a>
        </div>}
        <button onClick={() => onShowDetails(match.perfume)} className="mt-2 text-xs font-semibold text-[#1A2238] underline">Ver detalle</button>
        {isAdmin && <div className="mt-2 flex flex-wrap gap-1">
          {([["fit", "Encaja"], ["no_fit", "No encaja"], ["sold", "Se vendió"]] as const).map(([signal, label]) =>
            <button key={signal} onClick={() => void rate(match.perfume, signal)} className="rounded bg-[#EEF0F4] px-2 py-1 text-[10px]">{label}</button>)}
        </div>}
      </div>
    </article>)}
    {feedbackStatus && <p role="status" className="text-xs">{feedbackStatus}</p>}
    <span className="sr-only" aria-live="polite">
      {addedId !== undefined && `${result.matches.find(m => m.perfume.id === addedId)?.perfume.name ?? "Perfume"} agregado al carrito`}
    </span>
    {result.matches.length > limit && <button onClick={() => setLimit(n => n + 3)} className="rounded-full border border-[#D8CAB0] bg-white px-3 py-2 text-xs font-semibold text-[#1A2238]">Ver más</button>}
  </div>;
}

export default function PerfumeAdvisor({ perfumes, isAdmin, onShowDetails }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [intent, setIntent] = useState<AdvisorIntent>();
  const [messages, setMessages] = useState<Message[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const triggerButton = trigger.current;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); triggerButton?.focus(); };
  }, [open]);
  useEffect(() => { if (open && messages.length) end.current?.scrollIntoView({ block: "end" }); }, [messages, open]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const next = parseAdvisorMessage(text, intent, perfumes);
    // Unsupported or ambiguous requests do not alter confirmed preferences.
    if (!next.unsupported && !next.ambiguous) setIntent(next);
    // The owner's own tests would skew what customers really ask.
    if (!isAdmin) logAdvisorQuery(text, next, evaluateAdvisor(perfumes, next).matches.length);
    setDraft("");
    setMessages(previous => [...previous, { role: "user", text }, { role: "advisor", intent: next }]);
  };

  const clearChat = () => {
    setMessages([]);
    setIntent(undefined);
    setDraft("");
    input.current?.focus();
  };

  return <>
    <button ref={trigger} onClick={() => setOpen(true)} className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-[#1A2238] px-5 py-3 font-semibold text-white shadow-xl hover:bg-[#25304F]" aria-label="Encontrá tu fragancia">
      <MessageCircle size={19} /> Encontrá tu fragancia
    </button>
    {open && <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#101827]/60 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
      <section className="flex h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-[680px] sm:rounded-2xl" role="dialog" aria-modal="true" aria-label="Asesor de fragancias" onClick={event => event.stopPropagation()}>
        <header className="flex items-center justify-between bg-[#1A2238] px-5 py-4 text-white">
          <div className="flex items-center gap-3"><Sparkles className="text-[#D4AF37]"/><div><h2 className="font-semibold">Asesor de fragancias</h2><p className="text-xs text-white/70">Contame qué estás buscando</p></div></div>
          <div className="flex items-center gap-2">
            {messages.length > 0 && <button type="button" onClick={clearChat} className="rounded-full border border-white/30 px-3 py-2 text-xs font-semibold hover:bg-white/10">Limpiar chat</button>}
            <button onClick={() => setOpen(false)} aria-label="Cerrar asesor" className="rounded-full p-2 hover:bg-white/10"><X size={20}/></button>
          </div>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto bg-[#FBF8F1] p-4">
          {messages.length === 0 && <div className="space-y-3">
            <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-4 text-sm text-[#1A2238] shadow-sm">¡Hola! Busco perfumes grandes y Jacques Ryon según tus gustos, ocasión y presupuesto.</div>
            <div className="flex flex-wrap gap-2">{["$40.000 verano", "$55.000 verano", "Algo suave para la oficina"].map(example =>
              <button key={example} onClick={() => { setDraft(example); input.current?.focus(); }} className="rounded-full border border-[#D8CAB0] bg-white px-3 py-2 text-xs text-[#1A2238] hover:border-[#D4AF37]">{example}</button>)}</div>
          </div>}
          {messages.map((message, index) => message.role === "user"
            ? <div key={index} className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-[#1A2238] p-3 text-sm text-white">{message.text}</div>
            : <AdvisorReply key={index} intent={message.intent} perfumes={perfumes} isAdmin={isAdmin} onShowDetails={perfume => {
                setOpen(false);
                onShowDetails(perfume);
              }}/>)}
          <div ref={end}/>
        </div>
        <form onSubmit={submit} className="flex gap-2 border-t border-[#E8DDBF] bg-white p-3">
          <input ref={input} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Escribí lo que buscás..." aria-label="Mensaje al asesor" maxLength={300} className="min-w-0 flex-1 rounded-full border border-[#DDD2B7] bg-[#FBF8F1] px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[#D4AF37] sm:text-sm"/>
          <button className="rounded-full bg-[#D4AF37] p-3 text-white" aria-label="Enviar"><Send size={17}/></button>
        </form>
        <p className="bg-white px-4 pb-3 text-[11px] leading-4 text-gray-500">Guardamos tus mensajes para mejorar las recomendaciones. No escribas datos personales (nombre, teléfono o email).</p>
      </section>
    </div>}
  </>;
}
