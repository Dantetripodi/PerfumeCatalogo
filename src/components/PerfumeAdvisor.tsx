import { FormEvent, useEffect, useMemo, useState } from "react";
import { MessageCircle, Send, Sparkles, X } from "lucide-react";
import { Perfume } from "../types";
import { AdvisorIntent, parseAdvisorMessage, recommendPerfumes, needsAdvisorGender } from "../advisor/recommend";
import { formatPrice } from "../utils/price";
import { advisorContextKey, AdvisorFeedbackScore, getAdvisorFeedbackScores, saveAdvisorFeedback, stableProductKey } from "../advisor/feedback";

interface Props {
  perfumes: Perfume[];
  isAdmin: boolean;
  onShowDetails: (perfume: Perfume) => void;
}

type Message = { role: "user" | "advisor"; text: string; matches?: ReturnType<typeof recommendPerfumes> };

export default function PerfumeAdvisor({ perfumes, isAdmin, onShowDetails }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [intent, setIntent] = useState<AdvisorIntent>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [feedback, setFeedback] = useState<AdvisorFeedbackScore[]>([]);
  const [feedbackError, setFeedbackError] = useState(false);
  useEffect(() => { void getAdvisorFeedbackScores().then(setFeedback); }, []);
  const currentMatches = useMemo(() => intent ? recommendPerfumes(perfumes, intent, feedback) : [], [intent, perfumes, feedback]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const next = parseAdvisorMessage(text, intent);
    setIntent(next);
    setDraft("");
    const matches = recommendPerfumes(perfumes, next, feedback);
    const reply = needsAdvisorGender(next)
      ? "¿Masculino, femenino o unisex?"
      : matches.length
        ? `Encontré ${matches.length} opciones. Te cuento por qué podrían encajar:`
        : "Con esos datos no encontré coincidencias claras. Probá agregar género, presupuesto o perfil aromático.";
    setMessages(previous => [...previous, { role: "user", text }, { role: "advisor", text: reply, matches: needsAdvisorGender(next) ? undefined : matches }]);
  };

  const answerGender = (gender: Perfume["gender"]) => {
    if (!intent) return;
    const next = { ...intent, gender };
    setIntent(next);
    const matches = recommendPerfumes(perfumes, next, feedback);
    setMessages(previous => [...previous, { role: "user", text: gender }, { role: "advisor", text: matches.length ? `Estas opciones podrían servirte:` : "No encontré coincidencias claras con esos criterios.", matches }]);
  };

  const rate = async (perfume: Perfume, signal: "fit" | "no_fit" | "sold") => {
    if (!intent) return;
    const productKey = stableProductKey(perfume.collection, perfume.name, perfume.size, perfume.supplierProductId);
    const contextKey = advisorContextKey(intent);
    if (await saveAdvisorFeedback({ productKey, contextKey, signal })) {
      setFeedback(await getAdvisorFeedbackScores());
      setFeedbackError(false);
    } else setFeedbackError(true);
  };

  return <>
    <button onClick={() => setOpen(true)} className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-[#1A2238] px-5 py-3 font-semibold text-white shadow-xl hover:bg-[#25304F]" aria-label="Encontrá tu fragancia">
      <MessageCircle size={19} /> Encontrá tu fragancia
    </button>
    {open && <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#101827]/60 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
      <section className="flex h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-[680px] sm:rounded-2xl" role="dialog" aria-modal="true" aria-label="Asesor de fragancias" onClick={event => event.stopPropagation()}>
        <header className="flex items-center justify-between bg-[#1A2238] px-5 py-4 text-white">
          <div className="flex items-center gap-3"><Sparkles className="text-[#D4AF37]"/><div><h2 className="font-semibold">Asesor de fragancias</h2><p className="text-xs text-white/70">Contame qué estás buscando</p></div></div>
          <button onClick={() => setOpen(false)} aria-label="Cerrar asesor" className="rounded-full p-2 hover:bg-white/10"><X size={20}/></button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto bg-[#FBF8F1] p-4">
          {isAdmin && feedbackError && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">No se guardó la marca. Aplicá la migración del asesor en Supabase para activar el aprendizaje compartido.</p>}
          {messages.length === 0 && <div className="space-y-3"><div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-4 text-sm text-[#1A2238] shadow-sm">¡Hola! Decime para quién es, en qué ocasión lo querés usar y qué aromas te gustan. También podés sumar un presupuesto.</div><div className="flex flex-wrap gap-2">{["Masculino fresco para verano", "Para una fiesta de noche", "Algo suave para la oficina"].map(example => <button key={example} onClick={() => setDraft(example)} className="rounded-full border border-[#D8CAB0] bg-white px-3 py-2 text-xs text-[#1A2238] hover:border-[#D4AF37]">{example}</button>)}</div></div>}
          {messages.map((message, index) => <div key={index} className={message.role === "user" ? "ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-[#1A2238] p-3 text-sm text-white" : "max-w-full"}>
            {message.role === "advisor" && <div className="mb-2 max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-3 text-sm text-[#1A2238] shadow-sm">{message.text}</div>}
            {message.role === "user" ? message.text : null}
            {message.role === "advisor" && intent && needsAdvisorGender(intent) && !message.matches && <div className="flex gap-2">{(["masculino", "femenino", "unisex"] as const).map(gender => <button key={gender} onClick={() => answerGender(gender)} className="rounded-full border border-[#D4AF37] bg-white px-3 py-1.5 text-xs capitalize">{gender}</button>)}</div>}
            {message.matches?.map(match => <article key={match.perfume.id} className="mb-2 flex gap-3 rounded-xl border border-[#E8DDBF] bg-white p-3 shadow-sm">
              <img src={match.perfume.image} alt="" className="h-20 w-16 rounded-md object-cover" loading="lazy"/>
              <div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold text-[#1A2238]">{match.perfume.name}</h3><p className="text-sm font-bold text-[#9A7A1F]">{formatPrice(match.perfume.price)}</p><p className="mt-1 text-xs leading-4 text-gray-600">{match.reason}</p><button onClick={() => onShowDetails(match.perfume)} className="mt-2 text-xs font-semibold text-[#1A2238] underline">Ver detalle</button>{isAdmin && <div className="mt-2 flex gap-1"><button onClick={() => void rate(match.perfume, "fit")} className="rounded bg-[#EEF0F4] px-2 py-1 text-[10px]">Encaja</button><button onClick={() => void rate(match.perfume, "no_fit")} className="rounded bg-[#EEF0F4] px-2 py-1 text-[10px]">No encaja</button><button onClick={() => void rate(match.perfume, "sold")} className="rounded bg-[#EEF0F4] px-2 py-1 text-[10px]">Se vendió</button></div>}</div>
            </article>)}
          </div>)}
          {messages.length > 0 && currentMatches.length === 0 && <p className="text-xs text-gray-500">Podés cambiar una preferencia escribiéndola abajo.</p>}
        </div>
        <form onSubmit={submit} className="flex gap-2 border-t border-[#E8DDBF] bg-white p-3"><input value={draft} onChange={event => setDraft(event.target.value)} placeholder="Escribí lo que buscás..." className="min-w-0 flex-1 rounded-full border border-[#DDD2B7] bg-[#FBF8F1] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#D4AF37]"/><button className="rounded-full bg-[#D4AF37] p-3 text-white" aria-label="Enviar"><Send size={17}/></button></form>
      </section>
    </div>}
  </>;
}
