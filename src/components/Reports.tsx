// Page « Rapports » (forfaits Business et Premium) : indicateurs d'une période, calculés par la base
// (fonction rapport_commercial, droits de l'utilisateur respectés). Export CSV et impression / PDF.
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { BarChart3, CalendarClock, Download, Euro, Mail, Printer, Receipt, Target, Users } from "lucide-react";
import { errMsg, loadReport } from "../lib/api";
import { isoDay, money } from "../lib/format";
import { loc, t, tv } from "../i18n";
import type { Report } from "../types";
import { Kpi, PageHeading } from "./Pages";

type Preset = "month" | "last-month" | "quarter" | "year" | "custom";

/** Bornes (AAAA-MM-JJ) d'une période prédéfinie, à la date `now`. */
export function presetRange(p: Exclude<Preset, "custom">, now = new Date()): [string, string] {
  const y = now.getFullYear(), m = now.getMonth();
  if (p === "month") return [isoDay(new Date(y, m, 1)), isoDay(new Date(y, m + 1, 0))];
  if (p === "last-month") return [isoDay(new Date(y, m - 1, 1)), isoDay(new Date(y, m, 0))];
  if (p === "quarter") { const q = Math.floor(m / 3) * 3; return [isoDay(new Date(y, q, 1)), isoDay(new Date(y, q + 3, 0))]; }
  return [isoDay(new Date(y, 0, 1)), isoDay(new Date(y, 11, 31))];
}

const PRESETS: { id: Preset; label: string }[] = [
  { id: "month", label: "Ce mois-ci" },
  { id: "last-month", label: "Mois dernier" },
  { id: "quarter", label: "Ce trimestre" },
  { id: "year", label: "Cette année" },
  { id: "custom", label: "Personnalisée" }
];

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)} %` : "—");

function Line({ label, value, strong = false }: { label: string; value: ReactNode; strong?: boolean }) {
  return <div className="report-line"><span>{label}</span>{strong ? <b>{value}</b> : <span>{value}</span>}</div>;
}

/** Lignes du rapport pour l'export CSV (séparateur « ; », lisible par Excel en français et en espagnol). */
export function reportCsv(r: Report): string {
  const rows: (string | number)[][] = [
    [t("Rubrique"), t("Indicateur"), t("Valeur")],
    [t("Période"), t("Du"), r.periode.debut], [t("Période"), t("Au"), r.periode.fin],
    [t("Prospects"), t("Nouveaux prospects"), r.prospects.nouveaux],
    [t("Prospects"), t("Devenus clients"), r.prospects.devenus_clients],
    ...r.prospects.par_source.map(s => [t("Source"), tv(s.source), `${s.nouveaux} / ${s.clients}`]),
    [t("Ventes"), t("Opportunités créées"), r.ventes.creees], [t("Ventes"), t("Montant créé"), r.ventes.montant_cree],
    [t("Ventes"), t("Gagnées"), r.ventes.gagnees], [t("Ventes"), t("Montant gagné"), r.ventes.montant_gagne],
    [t("Ventes"), t("Perdues"), r.ventes.perdues], [t("Ventes"), t("Montant perdu"), r.ventes.montant_perdu],
    [t("Ventes"), t("Opportunités ouvertes en fin de période"), r.ventes.ouvertes_fin],
    [t("Ventes"), t("Pipeline en fin de période"), r.ventes.pipeline_fin],
    [t("Facturation"), t("Factures émises"), r.factures.emises], [t("Facturation"), t("Montant émis"), r.factures.montant_emis],
    [t("Facturation"), t("Factures encaissées"), r.factures.encaissees], [t("Facturation"), t("Montant encaissé"), r.factures.montant_encaisse],
    [t("Facturation"), t("Factures en retard"), r.factures.en_retard], [t("Facturation"), t("Montant en retard"), r.factures.montant_en_retard],
    [t("Activité"), t("Rendez-vous"), r.rendez_vous.total], [t("Activité"), t("Rendez-vous terminés"), r.rendez_vous.termines],
    [t("Activité"), t("Rendez-vous annulés"), r.rendez_vous.annules], [t("Activité"), t("Rendez-vous urgents"), r.rendez_vous.urgents],
    [t("Activité"), t("Tâches créées"), r.taches.creees], [t("Activité"), t("Tâches terminées"), r.taches.terminees],
    [t("Activité"), t("Tâches en retard"), r.taches.en_retard],
    [t("E-mails"), t("E-mails reçus"), r.emails.recus], [t("E-mails"), t("Traités"), r.emails.traites],
    [t("E-mails"), t("À vérifier"), r.emails.a_verifier], [t("E-mails"), t("Ignorés"), r.emails.ignores],
    ...r.emails.par_type.map(x => [t("Type d'e-mail"), tv(x.type), x.n])
  ];
  const cell = (v: string | number) => {
    const s = String(v);
    // Neutralise les formules (injection CSV) et protège les séparateurs.
    const safe = /^[=+\-@\t\r]/.test(s) && typeof v === "string" ? `'${s}` : s;
    return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + rows.map(r => r.map(cell).join(";")).join("\r\n");
}

export function Reports({ orgId }: { orgId: string }) {
  const [preset, setPreset] = useState<Preset>("month");
  const [[from, to], setRange] = useState<[string, string]>(() => presetRange("month"));
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);   // seule la dernière période demandée s'affiche, même si une réponse plus ancienne arrive après

  const load = useCallback(async () => {
    const n = ++seq.current;
    if (!from || !to) return;
    if (to < from) { setError(t("La date de fin doit être postérieure à la date de début.")); setReport(null); setLoading(false); return; }
    setLoading(true); setError("");
    try { const r = await loadReport(orgId, from, to); if (n === seq.current) setReport(r); }
    catch (e) { if (n === seq.current) { setReport(null); setError(errMsg(e)); } }
    finally { if (n === seq.current) setLoading(false); }
  }, [orgId, from, to]);
  useEffect(() => { void load(); }, [load]);

  const choose = (p: Preset) => { setPreset(p); if (p !== "custom") setRange(presetRange(p)); };
  const exportCsv = () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([reportCsv(report)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `valtiq-rapport-${from}-${to}.csv`; a.click();
    URL.revokeObjectURL(url);
  };
  const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(loc(), { day: "numeric", month: "long", year: "numeric" });
  const r = report;
  const closed = r ? r.ventes.gagnees + r.ventes.perdues : 0;

  return (
    <div className="reports">
      <PageHeading eyebrow="PILOTAGE" title="Rapports" desc="Les chiffres clés de votre activité sur la période choisie."
        action={<div className="report-actions no-print">
          <button type="button" className="secondary" onClick={exportCsv} disabled={!r}><Download size={15} /> {t("Exporter en CSV")}</button>
          <button type="button" className="secondary" onClick={() => window.print()} disabled={!r}><Printer size={15} /> {t("Imprimer / PDF")}</button>
        </div>} />
      <div className="report-period no-print" role="group" aria-label={t("Période du rapport")}>
        {PRESETS.map(p => (
          <button key={p.id} type="button" className={`period-btn ${preset === p.id ? "active" : ""}`} aria-pressed={preset === p.id} onClick={() => choose(p.id)}>{t(p.label)}</button>
        ))}
        {preset === "custom" && (
          <span className="report-dates">
            <label>{t("Du")} <input type="date" className="filter-select" value={from} max={to || undefined} onChange={e => setRange([e.target.value, to])} /></label>
            <label>{t("Au")} <input type="date" className="filter-select" value={to} min={from || undefined} onChange={e => setRange([from, e.target.value])} /></label>
          </span>
        )}
      </div>
      <p className="report-caption">{from && to ? t("Période du {from} au {to}", { from: fmtDay(from), to: fmtDay(to) }) : ""}</p>
      {error && <div className="callout" role="alert"><p>{error}</p></div>}
      {loading && !r && <div className="empty">{t("Calcul du rapport…")}</div>}
      {r && (
        <div aria-busy={loading}>
          <div className="kpi-grid">
            <Kpi label="Nouveaux prospects" value={String(r.prospects.nouveaux)}
              change={t("{n} devenu(s) client(s)", { n: r.prospects.devenus_clients })} icon={<Users />} />
            <Kpi label="Ventes gagnées" value={money(r.ventes.montant_gagne, "EUR", 0)}
              change={t("{n} opportunité(s) gagnée(s)", { n: r.ventes.gagnees })} icon={<Target />} />
            <Kpi label="Taux de transformation" value={pct(r.ventes.gagnees, closed)}
              change={t("Gagnées sur opportunités clôturées ({n})", { n: closed })} icon={<BarChart3 />} />
            <Kpi label="Encaissé" value={money(r.factures.montant_encaisse, "EUR", 0)}
              change={t("{n} facture(s) payée(s)", { n: r.factures.encaissees })} icon={<Euro />} />
          </div>
          <div className="report-grid">
            <section className="panel">
              <div className="panel-head"><div><h3>{t("Prospects par source")}</h3><p>{t("Nouveaux prospects de la période et clients parmi eux")}</p></div></div>
              {r.prospects.par_source.length === 0 ? <div className="empty">{t("Aucun nouveau prospect sur la période.")}</div> : (
                <div className="stage-bars">
                  {r.prospects.par_source.map(s => (
                    <div className="stage-row report-source" key={s.source}>
                      <span>{tv(s.source)}</span>
                      <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max((s.nouveaux / r.prospects.nouveaux) * 100, 4)}%` }} /></div>
                      <b>{s.nouveaux}</b>
                      <small>{t("{n} client(s)", { n: s.clients })}</small>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section className="panel">
              <div className="panel-head"><div><h3><Target size={14} aria-hidden="true" /> {t("Ventes")}</h3><p>{t("Opportunités créées et clôturées sur la période")}</p></div></div>
              <Line label={t("Opportunités créées")} value={`${r.ventes.creees} · ${money(r.ventes.montant_cree)}`} />
              <Line label={t("Gagnées")} value={`${r.ventes.gagnees} · ${money(r.ventes.montant_gagne)}`} strong />
              <Line label={t("Perdues")} value={`${r.ventes.perdues} · ${money(r.ventes.montant_perdu)}`} />
              <Line label={t("Pipeline en fin de période")} value={`${r.ventes.ouvertes_fin} · ${money(r.ventes.pipeline_fin)}`} strong />
            </section>
            <section className="panel">
              <div className="panel-head"><div><h3><Receipt size={14} aria-hidden="true" /> {t("Facturation")}</h3><p>{t("Factures émises et encaissées sur la période")}</p></div></div>
              <Line label={t("Factures émises")} value={`${r.factures.emises} · ${money(r.factures.montant_emis)}`} />
              <Line label={t("Factures encaissées")} value={`${r.factures.encaissees} · ${money(r.factures.montant_encaisse)}`} strong />
              <Line label={t("Factures en retard en fin de période")} value={`${r.factures.en_retard} · ${money(r.factures.montant_en_retard)}`} strong={r.factures.en_retard > 0} />
            </section>
            <section className="panel">
              <div className="panel-head"><div><h3><CalendarClock size={14} aria-hidden="true" /> {t("Activité")}</h3><p>{t("Rendez-vous et tâches de la période")}</p></div></div>
              <Line label={t("Rendez-vous")} value={t("{n} dont {done} terminé(s), {cancelled} annulé(s)", { n: r.rendez_vous.total, done: r.rendez_vous.termines, cancelled: r.rendez_vous.annules })} />
              <Line label={t("Rendez-vous urgents")} value={r.rendez_vous.urgents} />
              <Line label={t("Tâches créées")} value={t("{n} dont {done} terminée(s)", { n: r.taches.creees, done: r.taches.terminees })} />
              <Line label={t("Tâches en retard")} value={r.taches.en_retard} strong={r.taches.en_retard > 0} />
            </section>
            <section className="panel report-wide">
              <div className="panel-head"><div><h3><Mail size={14} aria-hidden="true" /> {t("E-mails reçus")}</h3><p>{t("Boîtes auxquelles vous avez accès")}</p></div></div>
              <div className="report-mail">
                <div>
                  <Line label={t("Reçus")} value={r.emails.recus} strong />
                  <Line label={t("Traités")} value={`${r.emails.traites} (${pct(r.emails.traites, r.emails.recus)})`} />
                  <Line label={t("À vérifier")} value={r.emails.a_verifier} />
                  <Line label={t("Ignorés")} value={r.emails.ignores} />
                </div>
                <div>
                  {r.emails.par_type.length === 0 ? <div className="empty">{t("Aucun e-mail reçu sur la période.")}</div>
                    : r.emails.par_type.map(x => <Line key={x.type} label={tv(x.type)} value={x.n} />)}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
