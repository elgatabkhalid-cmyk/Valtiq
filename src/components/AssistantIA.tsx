// Page « Assistant IA » (forfaits Business et Premium) : qualification, résumé de fiche et brouillon de relance
// pour un contact, produits par Claude (Anthropic) via la fonction Edge « assistant ». Rien n'est envoyé
// automatiquement : l'utilisateur relit, modifie et décide.
import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, Bot, Check, CircleHelp, Copy, Mail, Search, Sparkles } from "lucide-react";
import { AssistantError, askAssistant, assistantUsedToday, errMsg } from "../lib/api";
import { t } from "../i18n";
import type { AssistantAction, AssistantAnswer, LeadRow, Qualification } from "../types";
import { PageHeading } from "./Pages";

const ACTIONS: { id: AssistantAction; label: string; desc: string; icon: typeof Bot }[] = [
  { id: "qualification", label: "Qualifier le prospect", desc: "Niveau d'intérêt, signaux et informations manquantes.", icon: Sparkles },
  { id: "resume", label: "Résumer la fiche", desc: "L'essentiel de la relation et les prochaines actions.", icon: Activity },
  { id: "relance", label: "Préparer une relance", desc: "Un brouillon d'e-mail à relire, jamais envoyé seul.", icon: ArrowDownRight }
];
const LEVEL_LABEL: Record<Qualification["niveau"], string> = { chaud: "Chaud", tiede: "Tiède", froid: "Froid", indetermine: "Indéterminé" };
const LEVEL_STYLE = { chaud: "qualified", tiede: "contacted", froid: "lost", indetermine: "new" } satisfies Record<Qualification["niveau"], string>; // classes CSS

/** Message d'erreur de l'assistant dans la langue de l'utilisateur. */
function assistantMessage(e: AssistantError): string {
  if (/Limite quotidienne/.test(e.message)) return t("Limite quotidienne de l'assistant IA atteinte. Réessayez demain.");
  return t(e.message);
}

function List({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div className="ai-block">
      <h4>{title}</h4>
      {items.length ? <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="muted">{empty}</p>}
    </div>
  );
}

export function AssistantIA({ orgId, contacts, lang, aiPerDay }: { orgId: string; contacts: LeadRow[]; lang: string; aiPerDay: number }) {
  const [query, setQuery] = useState("");
  const [contactId, setContactId] = useState("");
  const [busy, setBusy] = useState<AssistantAction | null>(null);
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);
  const [error, setError] = useState<{ code: string; text: string } | null>(null);
  const [draft, setDraft] = useState({ objet: "", message: "" });
  const [copied, setCopied] = useState(false);
  const [used, setUsed] = useState<number | null>(null);

  useEffect(() => { let on = true; assistantUsedToday(orgId).then(n => { if (on) setUsed(n); }); return () => { on = false; }; }, [orgId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? contacts.filter(c => `${c.name} ${c.company}`.toLowerCase().includes(q)) : contacts;
    return list.slice(0, 100);
  }, [contacts, query]);
  const contact = contacts.find(c => c.id === contactId) ?? null;

  const run = async (action: AssistantAction) => {
    if (!contactId || busy) return;
    setBusy(action); setError(null); setAnswer(null); setCopied(false);
    try {
      const a = await askAssistant(orgId, action, contactId, lang);
      setAnswer(a);
      if (a.action === "relance") setDraft({ objet: a.result.objet, message: a.result.message });
      if (typeof a.restant === "number") setUsed(Math.max(aiPerDay - a.restant, 0));
    } catch (e) {
      if (e instanceof AssistantError) setError({ code: e.code, text: e.code === "ia_non_configuree" ? "" : assistantMessage(e) });
      else setError({ code: "erreur", text: errMsg(e) });
    } finally { setBusy(null); }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(`${draft.objet}\n\n${draft.message}`); setCopied(true); }
    catch { setCopied(false); }
  };
  const mailto = contact?.email
    ? `mailto:${encodeURIComponent(contact.email)}?subject=${encodeURIComponent(draft.objet)}&body=${encodeURIComponent(draft.message)}`
    : "";

  return (
    <>
      <PageHeading eyebrow="INTELLIGENCE COMMERCIALE" title="Assistant IA"
        desc="Qualifiez un prospect, résumez sa fiche ou préparez une relance en quelques secondes." />
      <div className="ai-layout">
        <div className="panel ai-work">
          <label className="ai-label" htmlFor="ai-search">{t("Contact")}</label>
          <div className="ai-picker">
            <div className="search ai-search"><Search size={14} aria-hidden="true" />
              <input id="ai-search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t("Rechercher un contact…")} />
            </div>
            <select className="filter-select" aria-label={t("Choisir un contact")} value={contactId}
              onChange={e => { setContactId(e.target.value); setAnswer(null); setError(null); }}>
              <option value="">{t("— Choisir un contact —")}</option>
              {filtered.map(c => <option key={c.id} value={c.id}>{c.company && c.company !== "—" ? `${c.name} · ${c.company}` : c.name}</option>)}
            </select>
          </div>
          {contacts.length === 0 && <p className="muted">{t("Ajoutez d'abord un prospect pour utiliser l'assistant.")}</p>}
          <div className="ai-actions">
            {ACTIONS.map(a => (
              <button key={a.id} type="button" className={`ai-action ${answer?.action === a.id ? "active" : ""}`}
                disabled={!contactId || busy !== null} onClick={() => void run(a.id)}>
                <a.icon size={17} aria-hidden="true" />
                <span><b>{busy === a.id ? t("Analyse en cours…") : t(a.label)}</b><small>{t(a.desc)}</small></span>
              </button>
            ))}
          </div>

          <div aria-live="polite">
            {busy && <div className="empty"><Bot size={22} aria-hidden="true" /> {t("L'assistant lit la fiche de {name}…", { name: contact?.name ?? "" })}</div>}
            {error && (error.code === "ia_non_configuree"
              ? <div className="callout" role="alert"><CircleHelp size={18} /><p>{t("L'assistant IA n'est pas encore activé pour votre espace. Contactez VALTIQ pour l'activer.")}</p></div>
              : <div className="callout" role="alert"><CircleHelp size={18} /><p>{error.text}</p></div>)}

            {answer?.action === "qualification" && (
              <div className="ai-result">
                <div className="ai-result-head">
                  <h3>{t("Qualification")}</h3>
                  <span className={`status ${LEVEL_STYLE[answer.result.niveau] ?? "new"}`}>{t(LEVEL_LABEL[answer.result.niveau] ?? "Indéterminé")}</span>
                </div>
                <p>{answer.result.justification}</p>
                <List title={t("Signaux d'intérêt")} items={answer.result.signaux_interet} empty={t("Aucun signal relevé.")} />
                <List title={t("Informations à obtenir")} items={answer.result.informations_manquantes} empty={t("Rien d'essentiel ne manque.")} />
                <div className="ai-block"><h4>{t("Prochaine action conseillée")}</h4><p>{answer.result.prochaine_action}</p></div>
              </div>
            )}
            {answer?.action === "resume" && (
              <div className="ai-result">
                <div className="ai-result-head"><h3>{t("Résumé de la fiche")}</h3></div>
                <p>{answer.result.resume}</p>
                <List title={t("Points clés")} items={answer.result.points_cles} empty={t("Aucun point particulier.")} />
                <List title={t("Prochaines actions")} items={answer.result.prochaines_actions} empty={t("Aucune action proposée.")} />
              </div>
            )}
            {answer?.action === "relance" && (
              <div className="ai-result">
                <div className="ai-result-head"><h3>{t("Brouillon de relance")}</h3><span className="status new">{t("Brouillon")}</span></div>
                <label className="ai-label" htmlFor="ai-subject">{t("Objet")}</label>
                <input id="ai-subject" className="ai-input" value={draft.objet} onChange={e => setDraft({ ...draft, objet: e.target.value })} />
                <label className="ai-label" htmlFor="ai-message">{t("Message")}</label>
                <textarea id="ai-message" className="ai-input" rows={10} value={draft.message} onChange={e => setDraft({ ...draft, message: e.target.value })} />
                <div className="ai-draft-actions">
                  <button type="button" className="secondary" onClick={() => void copy()}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? t("Copié") : t("Copier")}</button>
                  {mailto && <a className="secondary" href={mailto}><Mail size={15} /> {t("Ouvrir dans ma messagerie")}</a>}
                </div>
                <List title={t("Conseils d'envoi")} items={answer.result.conseils} empty={t("Aucun conseil particulier.")} />
              </div>
            )}
          </div>
        </div>
        <div className="panel ai-side">
          <h3>{t("Principes de l'assistant")}</h3><p>{t("La décision finale reste toujours entre vos mains.")}</p>
          <ul><li>{t("Suggestions vérifiables")}</li><li>{t("Validation humaine obligatoire")}</li><li>{t("Aucun envoi automatique")}</li><li>{t("Respect des permissions CRM")}</li></ul>
          {used !== null && aiPerDay > 0 && (
            <p className="ai-quota">{t("{n} analyse(s) aujourd'hui sur {max} incluses dans votre forfait.", { n: Math.min(used, aiPerDay), max: aiPerDay })}</p>
          )}
          <div className="callout"><CircleHelp size={18} /><p>{t("Les informations du contact (fiche, tâches, rendez-vous, factures et e-mails auxquels vous avez accès) sont envoyées à Anthropic (modèles Claude) pour produire la réponse. Vérifiez toujours le résultat : l'IA peut se tromper.")}</p></div>
        </div>
      </div>
    </>
  );
}
