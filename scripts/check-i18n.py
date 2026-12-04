# Vérifie que chaque texte français de l'interface (t(), tv(), libellés) a sa traduction espagnole et anglaise.
# Usage : python3 scripts/check-i18n.py .   (code de sortie 1 s'il manque une traduction ; utilisé par la CI GitHub)
import re, sys, json, pathlib, subprocess
root = pathlib.Path(sys.argv[1])
keys = set()
def unq(s): return json.loads('"' + s + '"')
for f in list(root.glob('src/**/*.tsx')) + list(root.glob('src/**/*.ts')):
    if f.name.startswith('i18n'): continue
    src = f.read_text()
    for m in re.finditer(r'\bt\(\s*"((?:[^"\\]|\\.)*)"', src): keys.add(unq(m.group(1)))
    # props translated inside components: eyebrow/title/desc/label="..."
    for m in re.finditer(r'\b(?:eyebrow|title|desc|label)="([^"]+)"', src):
        v = m.group(1)
        if re.search(r'[A-Za-zÀ-ÿ]{3}', v) and not v.startswith(('http', 'sb_', 'vq_')): keys.add(v)
    # object literal labels / descriptions
    for m in re.finditer(r'\b(?:label|desc|name):\s*"((?:[^"\\]|\\.)*)"', src): keys.add(unq(m.group(1)))
    # label maps: STATUS_LABELS etc. values
    for mm in re.finditer(r'(?:_LABELS|APPT_STATUS|const [A-Z][A-Z_]*: Record<[^>]+>)[^=]*=\s*\{([^}]*)\}', src):
        for m in re.finditer(r':\s*"((?:[^"\\]|\\.)*)"', mm.group(1)): keys.add(unq(m.group(1)))
    # types map in Make log + lead source options
    for mm in re.finditer(r'const types: Record<string, string> = \{([^}]*)\}', src):
        for m in re.finditer(r':\s*"((?:[^"\\]|\\.)*)"', mm.group(1)): keys.add(unq(m.group(1)))
    for mm in re.finditer(r'\{\[((?:"[^"]+",?\s*)+)\]\.map\(s =>', src):
        for m in re.finditer(r'"([^"]+)"', mm.group(1)): keys.add(m.group(1))
# values stored in the database and shown through tv()
keys |= {"Nouveau","Contacté","Démo","Proposition","Négociation","Gagné","Perdu","Saisie manuelle","Email","Make",
         "Créer une tâche de premier contact","Tracer les changements d'étape","Signaler une opportunité inactive","email",
         "Action réservée aux propriétaires et administrateurs.","Clé d'intégration invalide.","Clé d'intégration manquante ou invalide.",
         "Action réservée aux propriétaires de l'entreprise.","Nom d'organisation invalide",
         # libellés des tables types_messages / categories_contacts (module emails)
         "Demande de devis","Demande de renseignements","Réclamation","Facturation","Paiement","Rendez-vous","Commande","Support",
         "Proposition commerciale","Candidature","Partenariat","Livraison","Relance","Autre",
         "Prospect","Client","Fournisseur","Partenaire","Candidat / Recrutement","Administratif / Juridique","Autre contact","À vérifier",
         "Type de fichier exécutable refusé","Fichier trop volumineux","Email introuvable ou accès refusé.","Contact introuvable dans cette entreprise.",
         "Aucun contact associé à cet email."}
# drop technical / brand names that never need translation
skip = {"Español","Français","English","VALTIQ","N°"} 
keys = {k for k in keys if k and k not in skip and not k.startswith(("http","p_type:"))}
missing = {}
for lang in ("es", "en"):
    out = subprocess.run(["node", "-e", f"""
const ts=require('fs').readFileSync('{root}/src/i18n.{lang}.ts','utf8');
const m=ts.replace(/^[\\s\\S]*?=\\s*(?=\\{{)/, '').replace(/;\\s*$/, '');
const o=eval('('+m+')'); process.stdout.write(JSON.stringify(Object.keys(o)));"""], capture_output=True, text=True)
    have = set(json.loads(out.stdout)) if out.returncode == 0 and out.stdout else set()
    missing[lang] = sorted(keys - have)
if "--list" in sys.argv:
    print(json.dumps(sorted(keys), ensure_ascii=False, indent=0))
else:
    for lang, ks in missing.items():
        print(f"{lang}: {len(keys)-len(ks)}/{len(keys)} traduites, {len(ks)} manquantes")
        for k in ks: print("   ", k)
    if any(missing.values()): sys.exit(1)
