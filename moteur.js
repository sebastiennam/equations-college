/* Moteur exact de la visualisation « Équations ax + b = cx + d » (4e-3e).
 *
 * Tout calcul est fait en fractions exactes : aucune valeur n'est écrite à la main.
 * La rédaction produite est celle de l'enseignant (sans flèches) :
 *   3x − 7 = 5x + 2                      (équation, en bleu)
 *   [1] 3x − 7 − 5x = 5x + 2 − 5x        (terme ajouté aux deux membres, en rouge)
 *       −2x − 7 = 2                      (membres réduits)
 *   [2] x = 9 / −2                       (division par le coefficient, en rouge ;
 *                                         forme détaillée possible : −2x / −2 = 9 / −2)
 *       x = −4,5                         (résultat, en bleu)
 *   −4,5 est la solution de cette équation.
 *
 * Utilisable dans le navigateur (window.MoteurEquations) et sous Node (tests contre SymPy).
 */
(function (racine, fabrique) {
  const m = fabrique();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else racine.MoteurEquations = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------ fractions exactes
  function pgcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { const t = a % b; a = b; b = t; }
    return a || 1;
  }
  function fr(n, d = 1) {
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) throw new Error('nombre trop grand');
    if (d === 0) throw new Error('division par zéro');
    if (d < 0) { n = -n; d = -d; }
    const g = pgcd(n, d);
    return { n: n / g, d: d / g };
  }
  const plus = (a, b) => fr(a.n * b.d + b.n * a.d, a.d * b.d);
  const moins = (a, b) => fr(a.n * b.d - b.n * a.d, a.d * b.d);
  const fois = (a, b) => fr(a.n * b.n, a.d * b.d);
  const divise = (a, b) => fr(a.n * b.d, a.d * b.n);
  const oppose = (a) => fr(-a.n, a.d);
  const egal = (a, b) => a.n === b.n && a.d === b.d;
  const estNul = (a) => a.n === 0;
  const estEntier = (a) => a.d === 1;
  const ZERO = fr(0), UN = fr(1);

  /** Écriture décimale française si elle est finie (« −4,5 »), sinon null. */
  function decimalFini(f) {
    let d = f.d, k2 = 0, k5 = 0;
    while (d % 2 === 0) { d /= 2; k2++; }
    while (d % 5 === 0) { d /= 5; k5++; }
    if (d !== 1) return null;
    const k = Math.max(k2, k5);
    const entier = Math.abs(f.n) * (10 ** k / f.d);
    let s = String(entier);
    if (k > 0) {
      s = s.padStart(k + 1, '0');
      s = s.slice(0, s.length - k) + ',' + s.slice(s.length - k);
    }
    return (f.n < 0 ? '−' : '') + s;
  }

  // ------------------------------------------------------------------ jetons d'écriture
  // Une ligne est une suite de jetons ; l'interface les met en forme, les tests les lisent en texte.
  //   {t:'nb', v:'4,5'}  {t:'x'}  {t:'signe', v:'−'}  {t:'op', v:'+'|'−'}  {t:'eq'}
  //   {t:'frac', num:[jetons], den:[jetons]}  {t:'texte', v:'…'}   (+ rouge: true)
  function jetonsNombreAbs(f, rouge) {
    const dec = decimalFini(f);
    if (dec !== null) return [{ t: 'nb', v: dec.replace('−', ''), rouge }];
    return [{ t: 'frac', num: [{ t: 'nb', v: String(Math.abs(f.n)) }], den: [{ t: 'nb', v: String(f.d) }], rouge }];
  }
  /** Nombre signé seul (numérateur, dénominateur, résultat). */
  function jetonsNombre(f, rouge) {
    const j = jetonsNombreAbs(f, rouge);
    return f.n < 0 ? [{ t: 'signe', v: '−', rouge }, ...j] : j;
  }
  function jetonsMembre(termes) {
    if (!termes.length) return [{ t: 'nb', v: '0' }];
    const out = [];
    termes.forEach((tm, i) => {
      const neg = tm.c.n < 0, abs = fr(Math.abs(tm.c.n), tm.c.d), r = !!tm.rouge;
      if (i === 0) { if (neg) out.push({ t: 'signe', v: '−', rouge: r }); }
      else out.push({ t: 'op', v: neg ? '−' : '+', rouge: r });
      if (tm.x) {
        if (!egal(abs, UN)) out.push(...jetonsNombreAbs(abs, r));
        out.push({ t: 'x', rouge: r });
      } else out.push(...jetonsNombreAbs(abs, r));
    });
    return out;
  }
  function texte(jetons) {
    return jetons.map((j) => {
      switch (j.t) {
        case 'nb': return j.v;
        case 'x': return 'x';
        case 'signe': return '−';
        case 'op': return ' ' + j.v + ' ';
        case 'eq': return ' = ';
        case 'frac': return '(' + texte(j.num) + ')/(' + texte(j.den) + ')';
        default: return j.v;
      }
    }).join('');
  }

  // ------------------------------------------------------------------ membres et équations
  const terme = (c, x, rouge = false) => ({ c, x, rouge });
  function somme(termes) {
    let a = ZERO, b = ZERO;
    for (const t of termes) { if (t.x) a = plus(a, t.c); else b = plus(b, t.c); }
    return { a, b };
  }
  /** Réduit un membre en gardant l'ordre d'apparition (« 21 − 14x − 8x » → « 21 − 22x »). */
  function reduireMembre(termes) {
    const { a, b } = somme(termes);
    const ordre = [];
    for (const t of termes) if (!ordre.includes(t.x)) ordre.push(t.x);
    const out = [];
    for (const x of ordre) {
      const c = x ? a : b;
      if (!estNul(c)) out.push(terme(c, x));
    }
    return out;
  }
  const estReduit = (termes) => termes.filter((t) => t.x).length <= 1 && termes.filter((t) => !t.x).length <= 1;
  /** L − R = p·x + q */
  function difference(eq) {
    const g = somme(eq.g), d = somme(eq.d);
    return { p: moins(g.a, d.a), q: moins(g.b, d.b) };
  }
  /** Deux équations du premier degré ont-elles les mêmes solutions ? */
  function equivalentes(e1, e2) {
    const a = difference(e1), b = difference(e2);
    const nul1 = estNul(a.p) && estNul(a.q), nul2 = estNul(b.p) && estNul(b.q);
    if (nul1 || nul2) return nul1 && nul2;
    return egal(fois(a.p, b.q), fois(a.q, b.p)) && (estNul(a.p) === estNul(b.p));
  }
  /** Solution : {genre:'unique', x} | {genre:'aucune'} | {genre:'toutes'} */
  function solution(eq) {
    const { p, q } = difference(eq);
    if (estNul(p)) return { genre: estNul(q) ? 'toutes' : 'aucune' };
    return { genre: 'unique', x: divise(oppose(q), p) };
  }
  const copieTermes = (ts) => ts.map((t) => ({ c: { ...t.c }, x: t.x, rouge: !!t.rouge }));
  const copieEq = (e) => ({ g: copieTermes(e.g), d: copieTermes(e.d) });
  function depuisCoefficients(a, b, c, d, constanteDevant = [false, false]) {
    const m = (k, n, devant) => {
      const ts = [];
      if (n !== 0) ts.push(terme(fr(n), false));
      if (k !== 0) { if (devant) ts.push(terme(fr(k), true)); else ts.unshift(terme(fr(k), true)); }
      return ts;
    };
    return { g: m(a, b, constanteDevant[0]), d: m(c, d, constanteDevant[1]) };
  }

  // ------------------------------------------------------------------ lecture d'une écriture
  function normaliser(s) {
    return String(s).replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/,/g, '.')
      .replace(/\s+/g, '').replace(/X/g, 'x');
  }
  function lireNombre(s, i) {
    const m = /^(\d+(?:\.\d+)?|\.\d+)/.exec(s.slice(i));
    if (!m) return null;
    const [ent, dec = ''] = m[1].split('.');
    return { f: fr(Number((ent || '0') + dec), 10 ** dec.length), fin: i + m[1].length };
  }
  /** « 3x − 7 − 5x » → liste de termes (non réduite). Lève une erreur lisible sinon. */
  function lireMembre(source) {
    const s = normaliser(source);
    if (!s) throw new Error('membre vide');
    const termes = [];
    let i = 0;
    while (i < s.length) {
      let signe = 1;
      if (s[i] === '+' || s[i] === '-') { if (s[i] === '-') signe = -1; i++; }
      else if (termes.length) throw new Error('il manque un signe + ou − entre deux termes');
      let c = UN, aNombre = false;
      const n = lireNombre(s, i);
      if (n) {
        c = n.f; i = n.fin; aNombre = true;
        if (s[i] === '/') {
          const dd = lireNombre(s, i + 1);
          if (!dd) throw new Error('fraction incomplète');
          if (estNul(dd.f)) throw new Error('division par zéro');
          c = divise(c, dd.f); i = dd.fin;
        }
      }
      if (s[i] === '*' && s[i + 1] === 'x') i++;
      let x = false;
      if (s[i] === 'x') { x = true; i++; }
      if (!aNombre && !x) throw new Error('écriture incomplète');
      termes.push(terme(signe < 0 ? oppose(c) : c, x));
    }
    return termes;
  }
  function lireEquation(source) {
    const morceaux = normaliser(source).split('=');
    if (morceaux.length !== 2) throw new Error('une équation contient un seul signe =');
    return { g: lireMembre(morceaux[0]), d: lireMembre(morceaux[1]) };
  }
  /** Un nombre : « −4,5 », « 25/22 », « 9/−2 ». */
  function lireValeur(source) {
    const s = normaliser(source).replace(/^x=/, '');
    const m = /^([+-]?)(\d+(?:\.\d+)?|\.\d+)(?:\/([+-]?)(\d+(?:\.\d+)?))?$/.exec(s);
    if (!m) throw new Error('écris un nombre, par exemple −4,5 ou 25/22');
    let f = lireNombre(m[2], 0).f;
    if (m[1] === '-') f = oppose(f);
    if (m[4] !== undefined) {
      let d = lireNombre(m[4], 0).f;
      if (estNul(d)) throw new Error('division par zéro');
      if (m[3] === '-') d = oppose(d);
      f = divise(f, d);
      return { f, simplifie: false, brut: s };
    }
    return { f, simplifie: true, brut: s };
  }

  // ------------------------------------------------------------------ la résolution pas à pas
  /*  phases : 'reduit'      on peut choisir une opération
   *           'a_reduire'   une opération vient d'être écrite : il faut réduire
   *           'a_conclure'  x est isolé (ou une division vient d'être écrite)
   *           'resolu'      conclusion écrite
   *           'casse'       une opération n'a porté que sur un membre (exploration) : annuler
   */
  class Resolution {
    constructor(eq, { divisionDetaillee = false } = {}) {
      this.divisionDetaillee = divisionDetaillee;
      const ok = estReduit(eq.g) && estReduit(eq.d);
      if (!ok) throw new Error('écris chaque membre sous forme réduite (ax + b)');
      if (!eq.g.some((t) => t.x) && !eq.d.some((t) => t.x)) throw new Error('il n’y a pas d’inconnue x');
      this.depart = copieEq({ g: reduireMembre(eq.g), d: reduireMembre(eq.d) });
      this.etat = copieEq(this.depart);
      this.lignes = [{ genre: 'initiale', couleur: 'bleu', jetons: this._jetonsEq(this.etat) }];
      this.phase = 'reduit';
      this.derniere = { type: 'depart' };
      this.pile = [];
      this.solution = solution(this.depart);
    }
    _jetonsEq(e) { return [...jetonsMembre(e.g), { t: 'eq' }, ...jetonsMembre(e.d)]; }
    _sauver() {
      this.pile.push(JSON.stringify({ etat: this.etat, lignes: this.lignes, phase: this.phase, derniere: this.derniere }));
    }
    annuler() {
      if (!this.pile.length) return false;
      const s = JSON.parse(this.pile.pop());
      Object.assign(this, s);
      this.derniere = { type: 'annulation' };
      return true;
    }
    /** Côté où x est seul, sous la forme a·x = k : {cote, a, k} ou null. */
    formeIsolee() {
      for (const [cx, ck] of [['g', 'd'], ['d', 'g']]) {
        const X = this.etat[cx], K = this.etat[ck];
        if (X.length === 1 && X[0].x && K.every((t) => !t.x) && K.length <= 1)
          return { cote: cx, a: X[0].c, k: K.length ? K[0].c : ZERO };
      }
      return null;
    }
    /** Ajoute le terme aux deux membres (cote = 'deux'), ou à un seul (exploration). */
    ajouter(t, cote = 'deux') {
      if (this.phase !== 'reduit') throw new Error(this.phase === 'a_reduire'
        ? 'réduis d’abord les membres' : 'cette étape n’est plus possible');
      if (estNul(t.c)) throw new Error('ajouter 0 ne change rien');
      this._sauver();
      const nt = () => terme({ ...t.c }, t.x, true);
      if (cote !== 'd') this.etat.g.push(nt());
      if (cote !== 'g') this.etat.d.push(nt());
      const casse = cote !== 'deux';
      this.lignes.push({ genre: 'operation', badge: 1, casse, jetons: this._jetonsEq(this.etat) });
      this.phase = casse ? 'casse' : 'a_reduire';
      this.derniere = { type: 'ajout', terme: { c: { ...t.c }, x: t.x }, cote };
      return this;
    }
    /** Membres réduits attendus après l'opération en cours. */
    attenduReduit() { return { g: reduireMembre(this.etat.g), d: reduireMembre(this.etat.d) }; }
    reduire() {
      if (this.phase !== 'a_reduire') throw new Error('rien à réduire');
      this._sauver();
      const avant = copieEq(this.etat);
      this.etat = this.attenduReduit();
      const ligne = { genre: 'reduite', jetons: this._jetonsEq(this.etat) };
      this.lignes.push(ligne);
      this.derniere = { type: 'reduction', avant };
      this.phase = 'reduit';
      const sansX = !this.etat.g.some((t) => t.x) && !this.etat.d.some((t) => t.x);
      if (sansX) {
        const vrai = egal(somme(this.etat.g).b, somme(this.etat.d).b);
        this.lignes.push({ genre: 'conclusion', jetons: [{ t: 'texte', v: vrai
          ? 'Cette égalité est toujours vraie : tous les nombres sont solutions de cette équation.'
          : 'Cette égalité est toujours fausse : cette équation n’a pas de solution.' }] });
        this.phase = 'resolu';
        return this;
      }
      const iso = this.formeIsolee();
      if (iso && egal(iso.a, UN)) {
        if (iso.cote === 'g') ligne.couleur = 'bleu';
        this.phase = 'a_conclure';
      }
      return this;
    }
    /** Étape [2] : diviser les deux membres par le coefficient de x. */
    diviser(k) {
      if (this.phase !== 'reduit') throw new Error(this.phase === 'a_reduire'
        ? 'réduis d’abord les membres' : 'cette étape n’est plus possible');
      const iso = this.formeIsolee();
      if (!iso) throw new Error('on divise à la fin, quand x est seul d’un côté');
      if (estNul(k)) throw new Error('on ne divise jamais par 0');
      if (!egal(k, iso.a)) {
        const a = texte(jetonsNombre(iso.a));
        if (egal(k, oppose(iso.a))) throw new Error(`signe ! x est multiplié par ${a}`);
        if (egal(k, iso.k)) throw new Error(`divise par ${a} (le nombre devant x), pas par ${texte(jetonsNombre(iso.k))}`);
        throw new Error(`divise par le nombre devant x : ${a}`);
      }
      this._sauver();
      const num = iso.k, den = iso.a;
      const frac = { t: 'frac', num: jetonsNombre(num), den: jetonsNombre(den, true) };
      // forme courte « x = 9/−2 », ou détaillée « −2x/−2 = 9/−2 » (on divise les deux membres)
      const cotX = this.divisionDetaillee
        ? { t: 'frac', num: jetonsMembre([terme(den, true)]), den: jetonsNombre(den, true) } : { t: 'x' };
      const ligne = { genre: 'division', badge: 2, jetons: iso.cote === 'g'
        ? [cotX, { t: 'eq' }, frac] : [frac, { t: 'eq' }, cotX] };
      this.lignes.push(ligne);
      const v = divise(num, den);
      const dejaFinal = !this.divisionDetaillee && iso.cote === 'g' && Number.isInteger(num.n / num.d) && num.d === 1 && den.d === 1
        && den.n > 0 && pgcd(num.n, den.n) === 1 && decimalFini(v) === null;
      if (dejaFinal) ligne.couleur = 'bleu';
      this.etat = { g: [terme(UN, true)], d: estNul(v) ? [] : [terme(v, false)] };
      this.derniere = { type: 'division', k: { ...k }, cote: iso.cote, a: { ...iso.a }, b: { ...iso.k } };
      this.valeurFinale = v;
      this.resultatAEcrire = !dejaFinal;
      this.phase = 'a_conclure';
      return this;
    }
    /** La valeur à écrire en bleu (« x = −4,5 ») doit-elle encore être calculée par l'élève ? */
    attendValeur() {
      return this.phase === 'a_conclure' && this.derniere.type === 'division' && this.resultatAEcrire;
    }
    conclure() {
      if (this.phase !== 'a_conclure') throw new Error('x n’est pas encore isolé');
      this._sauver();
      let v = this.valeurFinale;
      const derniere = this.lignes[this.lignes.length - 1];
      const echange = (this.derniere.type === 'division' ? this.derniere.cote : (this.formeIsolee() || {}).cote) === 'd';
      if (this.derniere.type !== 'division') {
        const iso = this.formeIsolee();
        v = iso.k;
        if (iso.cote === 'd') this.resultatAEcrire = true;
        else this.resultatAEcrire = false;
        this.etat = { g: [terme(UN, true)], d: estNul(v) ? [] : [terme(v, false)] };
      }
      if (this.resultatAEcrire)
        this.lignes.push({ genre: 'resultat', couleur: 'bleu', jetons: [{ t: 'x' }, { t: 'eq' }, ...jetonsNombre(v)] });
      else derniere.couleur = 'bleu';
      this.lignes.push({ genre: 'phrase', jetons: [...jetonsNombre(v), { t: 'texte', v: ' est la solution de cette équation.' }] });
      this.valeurFinale = v;
      this.phase = 'resolu';
      this.derniere = { type: 'conclusion', echange };
      return this;
    }
    estEquivalente() { return equivalentes(this.etat, this.depart); }
  }

  // ------------------------------------------------------------------ stratégie guidée
  /** Côté des x conseillé : celui qui a le plus de x (le coefficient le plus grand). */
  function coteConseille(eq) {
    const a = somme(eq.g).a, c = somme(eq.d).a;
    return (a.n * c.d >= c.n * a.d) ? 'g' : 'd';
  }
  /** Prochaine action de la méthode « côté des x / côté des nombres ». */
  function etapeSuivante(res, coteX) {
    if (res.phase === 'a_reduire') return { type: 'reduire' };
    if (res.phase === 'a_conclure') return { type: 'conclure' };
    if (res.phase !== 'reduit') return null;
    const X = somme(res.etat[coteX]), O = somme(res.etat[coteX === 'g' ? 'd' : 'g']);
    if (!estNul(O.a)) return { type: 'ajout', terme: terme(oppose(O.a), true), raison: 'x_autre_cote' };
    if (!estNul(X.b)) return { type: 'ajout', terme: terme(oppose(X.b), false), raison: 'nombre_cote_x' };
    if (estNul(X.a)) return null;
    if (!egal(X.a, UN)) return { type: 'diviser', k: X.a };
    return { type: 'conclure' };
  }
  function appliquer(res, action) {
    switch (action.type) {
      case 'ajout': return res.ajouter(action.terme);
      case 'reduire': return res.reduire();
      case 'diviser': return res.diviser(action.k);
      case 'conclure': return res.conclure();
      default: throw new Error('action inconnue');
    }
  }
  /** Résout entièrement (tests, démonstration). */
  function resoudre(eq, coteX, options) {
    const res = new Resolution(eq, options);
    const cote = coteX || coteConseille(res.etat);
    for (let n = 0; n < 20 && res.phase !== 'resolu'; n++) {
      const a = etapeSuivante(res, cote);
      if (!a) break;
      appliquer(res, a);
    }
    return res;
  }

  // ------------------------------------------------------------------ vérification de ce que l'élève écrit
  function libelleMembre(termes) { return texte(jetonsMembre(termes)); }
  /** Vérifie la ligne réduite tapée par l'élève. */
  function verifierReduite(source, res) {
    let eq;
    try { eq = lireEquation(source); } catch (e) {
      return { ok: false, message: 'Écriture illisible. Exemple : −2x − 7 = 2' };
    }
    const att = res.attenduReduit();
    const sg = somme(eq.g), sd = somme(eq.d), ag = somme(att.g), ad = somme(att.d);
    const memes = (s, a) => egal(s.a, a.a) && egal(s.b, a.b);
    if (memes(sg, ad) && memes(sd, ag) && !(memes(sg, ag) && memes(sd, ad)))
      return { ok: false, juste: true, message: 'Ton égalité est juste (on peut échanger les membres), mais garde chaque membre à sa place.' };
    const conseils = [];
    for (const [cote, nom, s, a, brut] of [['g', 'gauche', sg, ag, res.etat.g], ['d', 'droite', sd, ad, res.etat.d]]) {
      const tape = eq[cote];
      if (!estReduit(tape)) { conseils.push(`Réduis le membre de ${nom}.`); continue; }
      if (memes(s, a)) continue;
      const partX = brut.filter((t) => t.x), partN = brut.filter((t) => !t.x);
      const conseil = (part, quoi) => {
        if (!part.length) return `À ${nom} : pas de ${quoi === 'x' ? 'x' : 'nombre'}.`;
        if (part.length === 1) return `À ${nom} : il reste ${libelleMembre(part)}.`;
        return `À ${nom} : recalcule ${libelleMembre(part)}.`;
      };
      if (!egal(s.a, a.a)) conseils.push(conseil(partX, 'x'));
      if (!egal(s.b, a.b)) conseils.push(conseil(partN, 'n'));
    }
    if (conseils.length) return { ok: false, message: conseils.join(' ') };
    return { ok: true, message: 'Juste !' };
  }
  /** Vérifie la valeur de x tapée après la division. */
  function verifierValeur(source, res) {
    let v;
    try { v = lireValeur(source); } catch (e) { return { ok: false, message: e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.' }; }
    const attendu = res.valeurFinale;
    const d = res.derniere, A = texte(jetonsNombre(d.a)), K = texte(jetonsNombre(d.b));
    const Ap = d.a.n < 0 ? `(${A})` : A;
    if (!egal(v.f, attendu)) {
      const approx = v.simplifie && decimalFini(attendu) === null
        && Math.abs(v.f.n / v.f.d - attendu.n / attendu.d) < 0.01 + 1e-12;
      if (approx) return { ok: false, juste: true, message: `${texte(jetonsNombre(v.f))} est approché. Valeur exacte : ${texte(jetonsNombre(attendu)).replace(/[()]/g, '')}.` };
      if (egal(v.f, oppose(attendu))) return { ok: false, message: `Signe ! ${K} ÷ ${Ap}` };
      if (!estNul(d.b) && egal(v.f, divise(d.a, d.b))) return { ok: false, message: `Tu as fait ${A} ÷ ${K}. Il faut ${K} ÷ ${Ap}.` };
      if (egal(v.f, moins(d.b, d.a)) || egal(v.f, plus(d.b, d.a))) return { ok: false, message: `${A === '−1' ? '−x' : A + 'x'} = ${A} × x : on divise par ${Ap}, on ne soustrait pas.` };
      if (egal(v.f, fois(d.b, d.a))) return { ok: false, message: `Tu as multiplié. Divise par ${Ap}.` };
      return { ok: false, message: `Calcule ${K} ÷ ${Ap}.` };
    }
    const irreductible = /^[+-]?\d+\/\d+$/.test(v.brut) && (() => {
      const [n, dd] = v.brut.replace(/^[+-]/, '').split('/').map(Number);
      return pgcd(n, dd) === 1 && dd !== 1;
    })();
    if (!v.simplifie && !irreductible)
      return { ok: false, juste: true, message: 'Juste ! Simplifie l’écriture.' };
    return { ok: true, message: 'Juste !' };
  }

  // ------------------------------------------------------------------ générateur (variables didactiques)
  function alea(graine) {   // mulberry32 : tirages reproductibles
    let s = graine >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const NIVEAUX = [
    { id: 1, nom: 'Tout est positif (balance)', detail: 'coefficients et nombres positifs, solution entière positive' },
    { id: 2, nom: 'Nombres négatifs', detail: 'des nombres négatifs, coefficients de x positifs, solution entière' },
    { id: 3, nom: 'Coefficients négatifs', detail: 'un coefficient de x négatif, solution entière' },
    { id: 4, nom: 'Solution décimale ou fractionnaire', detail: 'la division ne tombe pas juste' },
    { id: 5, nom: 'Cas particuliers : aucune solution, une infinité', detail: 'surtout a = c, avec quelques équations ordinaires de contrôle' },
    { id: 6, nom: 'Défis', detail: 'solution nulle, constante devant, coefficients négatifs des deux côtés, solution fractionnaire négative' },
  ];
  /** Tire a, b, c, d pour un niveau. Renvoie {a,b,c,d, devant:[bool,bool]} (ax + b = cx + d). */
  function tirer(niveau, rnd = Math.random) {
    const ent = (min, max) => min + Math.floor(rnd() * (max - min + 1));
    const choix = (l) => l[Math.floor(rnd() * l.length)];
    const genre6 = niveau === 6 ? choix(['zero', 'devant', 'negatifs', 'fraction']) : null;
    for (let essai = 0; essai < 10000; essai++) {
      let a, b, c, d;
      if (niveau === 1) {
        a = ent(1, 6); c = ent(1, 6); const s = ent(1, 6); b = ent(0, 10);
        if (a === c) continue;
        if (a < c) { [a, c] = [c, a]; }
        d = b + (a - c) * s;
        if (d > 15) continue;
        if (rnd() < 0.5) { [a, b, c, d] = [c, d, a, b]; }
        return { a, b, c, d, devant: [false, false] };
      }
      if (niveau === 2) {
        a = ent(1, 7); c = ent(1, 7); const s = ent(-6, 6); b = ent(-10, 10);
        if (a === c || b === 0 || s === 0) continue;
        d = b + (a - c) * s;
        if (Math.abs(d) > 15 || d === 0) continue;
        if (!(b < 0 || d < 0 || s < 0)) continue;
        if (rnd() < 0.5) { [a, b, c, d] = [c, d, a, b]; }
        return { a, b, c, d, devant: [false, false] };
      }
      if (niveau === 6) {      // défis : une difficulté de plus à chaque fois
        const genre = genre6;
        a = ent(-8, 8); c = ent(-8, 8);
        if (a === c || a === 0 || c === 0) continue;
        if (genre === 'zero') { b = ent(-12, 12); if (b === 0) continue; return { a, b, c, d: b, devant: [rnd() < 0.5, rnd() < 0.5] }; }
        if (genre === 'negatifs' && !(a < 0 && c < 0)) continue;
        b = ent(-12, 12); d = ent(-12, 12);
        if (b === 0 || d === 0 || b === d) continue;
        const entier = (d - b) % (a - c) === 0;
        if (genre === 'fraction' && (entier || (d - b) / (a - c) > 0)) continue;
        if (genre !== 'fraction' && !entier) continue;
        return { a, b, c, d, devant: genre === 'devant' ? [true, rnd() < 0.5] : [rnd() < 0.3, rnd() < 0.3] };
      }
      if (niveau === 3 || (niveau === 5 && rnd() < 0.15)) {
        a = ent(-7, 7); c = ent(-7, 7); const s = ent(-6, 6); b = ent(-10, 10);
        if (a === c || a === 0 || c === 0 || (a > 0 && c > 0) || b === 0 || s === 0) continue;
        d = b + (a - c) * s;
        if (Math.abs(d) > 15 || d === 0) continue;
        return { a, b, c, d, devant: [rnd() < 0.2, rnd() < 0.2] };
      }
      if (niveau === 5 && rnd() < 0.8) {   // cas particuliers : a = c
        a = ent(-6, 7); if (a === 0) continue;
        c = a; b = ent(-10, 10); d = rnd() < 0.35 ? b : ent(-10, 10);
        if (b === 0 && d === 0) continue;
        return { a, b, c, d, devant: [false, false] };
      }
      // niveau 4 (et la plupart des défis) : la division ne tombe pas juste
      a = ent(-6, 8); c = ent(-6, 8); b = ent(-12, 12); d = ent(-12, 12);
      if (a === 0 || c === 0 || Math.abs(a - c) < 2 || b === 0 || d === 0) continue;
      if ((d - b) % (a - c) === 0) continue;
      return { a, b, c, d, devant: [rnd() < 0.15, rnd() < 0.15] };
    }
    throw new Error('tirage impossible');
  }
  function equationAleatoire(niveau, rnd) {
    const t = tirer(niveau, rnd);
    return { coefficients: t, eq: depuisCoefficients(t.a, t.b, t.c, t.d, t.devant) };
  }

  return {
    fr, plus, moins, fois, divise, oppose, egal, estNul, estEntier, decimalFini, ZERO, UN,
    terme, somme, reduireMembre, estReduit, difference, equivalentes, solution, copieEq, depuisCoefficients,
    jetonsMembre, jetonsNombre, texte, lireMembre, lireEquation, lireValeur,
    Resolution, coteConseille, etapeSuivante, appliquer, resoudre,
    verifierReduite, verifierValeur, alea, NIVEAUX, tirer, equationAleatoire,
  };
});
