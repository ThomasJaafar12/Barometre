/* Moteur de formatage français et de rédaction conditionnelle concise (NLG) */
(() => {
  'use strict';

  const NBSP = '\u202f';
  const MONTHS_FR = [
    '', 'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
  ];

  const MONTHS_SHORT_FR = [
    '', 'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
    'juill.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
  ];

  function finite(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  /** Balise une variation signée pour rendu bicolore vert/rouge (neutre si nulle/indisponible). */
  function tagVar(text, val, invert = false) {
    if (!finite(val) || Math.abs(val) < 0.004) return text;
    const isPos = invert ? val < 0 : val > 0;
    return `{{${isPos ? 'pos' : 'neg'}|${text}}}`;
  }

  function fmtInt(v, signed = false) {
    if (!finite(v)) return 'n. d.';
    const r = Math.round(v);
    const sign = signed && r > 0 ? '+' : r < 0 ? '-' : '';
    const digits = String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    return `${sign}${digits}`;
  }

  function fmtDec(v, decimals = 2, signed = false, suffix = '') {
    if (!finite(v)) return 'n. d.';
    const fixed = Math.abs(v).toFixed(decimals);
    const [intPart, decPart] = fixed.split('.');
    const intFmt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    const roundedZero = Number(fixed) === 0;
    const sign = !roundedZero && v < 0 ? '-' : (!roundedZero && signed && v > 0 ? '+' : '');
    const body = decimals > 0 ? `${intFmt},${decPart}` : intFmt;
    return `${sign}${body}${suffix}`;
  }

  function fmtPct(v, decimals = 2, signed = true) {
    return fmtDec(v, decimals, signed, ' %');
  }

  function fmtRate(v, decimals = 2) {
    return fmtDec(v, decimals, false, ' %');
  }

  function fmtPts(v, decimals = 2, signed = true) {
    if (!finite(v)) return 'n. d.';
    const absFixed = Math.abs(v).toFixed(decimals);
    const unit = Number(absFixed) >= 2 ? 'pts' : 'pt';
    return fmtDec(v, decimals, signed, ` ${unit}`);
  }

  function fmtEur(v) {
    if (!finite(v)) return 'n. d.';
    return `${fmtInt(v)}${NBSP}€`;
  }

  function fmtEffCompact(v) {
    if (!finite(v)) return 'n. d.';
    if (Math.abs(v) >= 1e6) return `${fmtDec(v / 1e6, 2)} M`;
    if (Math.abs(v) >= 1e3) return `${fmtDec(v / 1e3, 1)} k`;
    return fmtInt(v);
  }

  function fmtCountCompact(v) {
    return fmtEffCompact(v);
  }

  function fmtMsCompact(v) {
    if (!finite(v)) return 'n. d.';
    if (Math.abs(v) >= 1e9) return `${fmtDec(v / 1e9, 2)} Md€`;
    if (Math.abs(v) >= 1e6) return `${fmtDec(v / 1e6, 1)} M€`;
    if (Math.abs(v) >= 1e3) return `${fmtDec(v / 1e3, 1)} k€`;
    return `${fmtInt(v)}${NBSP}€`;
  }

  function fmtMonthFr(isoDate) {
    if (!isoDate) return 'n. d.';
    const [y, m] = isoDate.split('-').map(Number);
    return `${MONTHS_FR[m] || ''} ${y}`.trim();
  }

  function fmtMonthShort(isoDate) {
    if (!isoDate) return 'n. d.';
    const [y, m] = isoDate.split('-').map(Number);
    return `${MONTHS_SHORT_FR[m] || ''} ${String(y).slice(-2)}`.trim();
  }

  function fmtDeltaCompact(metric, delta) {
    if (!finite(delta)) return 'n. d.';
    if (metric === 'eff') {
      if (Math.abs(delta) >= 100000) return `${fmtDec(delta / 1e3, 0, true)}k postes`;
      return `${fmtInt(delta, true)} ${Math.abs(Math.round(delta)) <= 1 ? 'poste' : 'postes'}`;
    }
    if (metric === 'pay') {
      if (Math.abs(delta) >= 1e9) return `${fmtDec(delta / 1e9, 2, true)} Md€`;
      if (Math.abs(delta) >= 1e6) return `${fmtDec(delta / 1e6, 1, true)} M€`;
      return `${fmtInt(delta, true)}${NBSP}€`;
    }
    return `${fmtInt(delta, true)}${NBSP}€`;
  }

  function quarterLabel(isoDate) {
    if (!isoDate) return 'n. d.';
    const [y, m] = isoDate.split('-').map(Number);
    return `T${Math.ceil(m / 3)} ${y}`;
  }

  function dateFr(isoDate) {
    if (!isoDate) return 'n. d.';
    const [y, m, d] = isoDate.split('-').map(Number);
    return `${d} ${MONTHS_FR[m]} ${y}`;
  }

  function trendWord(pct, verbType = 'progress') {
    if (!finite(pct)) return null;
    if (Math.abs(pct) < 0.05) return verbType === 'adj' ? 'stable' : 'est stable';
    if (pct > 0) return verbType === 'adj' ? 'en hausse' : 'progresse';
    return verbType === 'adj' ? 'en repli' : 'recule';
  }

  function coverTitle(scope) {
    const themes = scope.activeThemes || [];
    if (themes.length >= 2) return ['Le Baromètre Urssaf', 'du', 'secteur privé.'];
    if (themes[0] === 'chiffres') return ['Les chiffres du mois', 'de vos', 'territoires.'];
    if (themes[0] === 'entreprises') return ['La santé économique', 'des', 'entreprises.'];
    const hasEff = scope.indicators.includes('eff');
    const hasPay = scope.indicators.includes('pay');
    const hasAuto = scope.indicators.includes('auto');
    if (hasEff && hasPay) return ['L’emploi et les salaires', 'du', 'secteur privé.'];
    if (hasEff) return ['Les effectifs salariés', 'du', 'secteur privé.'];
    if (hasPay) return ['La masse salariale', 'du', 'secteur privé.'];
    if (hasAuto) return ['Auto-entrepreneurs et', 'dynamique', 'indépendante.'];
    return ['Le Baromètre Urssaf', 'du', 'secteur privé.'];
  }

  function headlineSentence(scope) {
    const k = scope.kpis;
    const sum = scope.baro || {};
    const themes = scope.activeThemes || [];
    const hasEff = scope.indicators.includes('eff');
    const hasPay = scope.indicators.includes('pay');

    if (themes.length >= 2) {
      const clauses = [];
      if (scope.indicators.includes('ms_mens') && sum.ms_mens && finite(sum.ms_mens.val)) {
        clauses.push(`masse salariale mensuelle ${trendWord(sum.ms_mens.yoyPct)} (${tagVar(fmtPct(sum.ms_mens.yoyPct), sum.ms_mens.yoyPct)} en ${fmtMonthFr(sum.ms_mens.date)})`);
      } else if (scope.indicators.includes('trar90') && sum.trar90 && finite(sum.trar90.val)) {
        clauses.push(`taux d’impayés 90j à ${fmtRate(sum.trar90.val)} (${tagVar(fmtPts(sum.trar90.yoyPt), sum.trar90.yoyPt, true)})`);
      } else if (scope.indicators.includes('dpae_mens') && sum.dpae_mens && finite(sum.dpae_mens.tot)) {
        clauses.push(`DPAE longues à ${fmtCountCompact(sum.dpae_mens.tot)} (${tagVar(fmtPct(sum.dpae_mens.yoyPct), sum.dpae_mens.yoyPct)})`);
      }
      if (scope.indicators.includes('pcol') && sum.pcol && finite(sum.pcol.nb)) {
        clauses.push(`${fmtInt(sum.pcol.nb)} procédures collectives (${tagVar(fmtPct(sum.pcol.nbYoy, 1), sum.pcol.nbYoy, true)} sur 1 an)`);
      } else if (scope.indicators.includes('delai') && sum.delai && finite(sum.delai.nb)) {
        clauses.push(`${fmtInt(sum.delai.nb)} délais accordés (${fmtMsCompact(sum.delai.mt)})`);
      } else if (scope.indicators.includes('dpae_all') && sum.dpae_all && finite(sum.dpae_all.tot)) {
        clauses.push(`${fmtCountCompact(sum.dpae_all.tot)} DPAE totales (${tagVar(fmtPct(sum.dpae_all.yoyPct), sum.dpae_all.yoyPct)})`);
      }
      if (hasEff && finite(k.eff.cur)) {
        clauses.push(`effectifs salariés à ${fmtEffCompact(k.eff.cur)} (${tagVar(fmtPct(k.eff.gaPct), k.eff.gaPct)} au ${scope.period})`);
      } else if (hasPay && finite(k.pay.cur)) {
        clauses.push(`masse salariale CVS à ${fmtMsCompact(k.pay.cur)} (${tagVar(fmtPct(k.pay.gaPct), k.pay.gaPct)})`);
      } else if (scope.indicators.includes('auto') && sum.auto && finite(sum.auto.eco)) {
        clauses.push(`${fmtCountCompact(sum.auto.eco)} auto-entrepreneurs actifs (${tagVar(fmtPct(sum.auto.ecoYoy, 1), sum.auto.ecoYoy)})`);
      }
      if (clauses.length) {
        const joined = clauses.slice(0, 3).join(' · ');
        return `Sur ${scope.regionShortLabel} : ${joined}.`;
      }
    }

    if (themes.length === 1 && themes[0] === 'chiffres') {
      const bits = [];
      if (scope.indicators.includes('ms_mens') && sum.ms_mens && finite(sum.ms_mens.val)) {
        bits.push(`la masse salariale mensuelle brute atteint ${fmtMsCompact(sum.ms_mens.val)} en ${fmtMonthFr(sum.ms_mens.date)} (${tagVar(fmtPct(sum.ms_mens.yoyPct), sum.ms_mens.yoyPct)} sur 1 an)`);
      }
      if (scope.indicators.includes('trar90') && sum.trar90 && finite(sum.trar90.val)) {
        bits.push(`le taux d’impayés à 90 jours s’établit à ${fmtRate(sum.trar90.val)} (${tagVar(fmtPts(sum.trar90.yoyPt), sum.trar90.yoyPt, true)})`);
      }
      if (scope.indicators.includes('dpae_mens') && sum.dpae_mens && finite(sum.dpae_mens.tot)) {
        bits.push(`les DPAE CDI et CDD > 1 mois totalisent ${fmtInt(sum.dpae_mens.tot)} (${tagVar(fmtPct(sum.dpae_mens.yoyPct), sum.dpae_mens.yoyPct)})`);
      }
      if (bits.length) return `Sur ${scope.regionShortLabel}, ${bits.join(' ; ')}.`;
    }

    if (themes.length === 1 && themes[0] === 'entreprises') {
      const bits = [];
      if (scope.indicators.includes('pcol') && sum.pcol && finite(sum.pcol.nb)) {
        bits.push(`${fmtInt(sum.pcol.nb)} proc. coll. (${fmtInt(sum.pcol.emp)} emplois, ${tagVar(fmtPct(sum.pcol.nbYoy, 1), sum.pcol.nbYoy, true)})`);
      }
      if (scope.indicators.includes('delai') && sum.delai && finite(sum.delai.nb)) {
        bits.push(`${fmtInt(sum.delai.nb)} délais (${fmtMsCompact(sum.delai.mt)})`);
      }
      if (scope.indicators.includes('dpae_all') && sum.dpae_all && finite(sum.dpae_all.tot)) {
        bits.push(`${fmtCountCompact(sum.dpae_all.tot)} DPAE (${tagVar(fmtPct(sum.dpae_all.yoyPct), sum.dpae_all.yoyPct)})`);
      }
      if (scope.indicators.includes('trar_3h') && sum.trar_3h) {
        bits.push(`impayés ${fmtRate(sum.trar_3h.j90)} à 90j`);
      }
      if (bits.length) return `Sur ${scope.regionShortLabel} : ${bits.join(' · ')}.`;
    }

    const qLbl = scope.period;
    if (hasEff && hasPay) {
      const eGa = k.eff.gaPct;
      const mGa = k.pay.gaPct;
      if (finite(eGa) && finite(mGa)) {
        if (eGa < -0.05 && mGa > 0.05) {
          return `Au ${qLbl}, l’emploi ${trendWord(eGa)} (${tagVar(fmtPct(eGa), eGa)} sur un an) tandis que la masse salariale ${trendWord(mGa)} (${tagVar(fmtPct(mGa), mGa)}).`;
        }
        if (eGa > 0.05 && mGa > 0.05) {
          return `Au ${qLbl}, l’emploi (${tagVar(fmtPct(eGa), eGa)}) et la masse salariale (${tagVar(fmtPct(mGa), mGa)}) progressent conjointement sur un an.`;
        }
        if (eGa < -0.05 && mGa < -0.05) {
          return `Au ${qLbl}, les effectifs (${tagVar(fmtPct(eGa), eGa)}) et la masse salariale (${tagVar(fmtPct(mGa), mGa)}) se replient simultanément sur un an.`;
        }
        return `Au ${qLbl}, l’emploi reste ${trendWord(eGa, 'adj')} (${tagVar(fmtPct(eGa), eGa)}) et la masse salariale affiche ${tagVar(fmtPct(mGa), mGa)} sur un an.`;
      }
    }
    if (hasEff) {
      return `Au ${qLbl}, le périmètre compte ${fmtInt(k.eff.cur)} salariés CVS, soit ${tagVar(fmtPct(k.eff.gaPct), k.eff.gaPct)} sur un an (${tagVar(fmtDeltaCompact('eff', k.eff.gaDiff), k.eff.gaDiff)}).`;
    }
    if (hasPay) {
      return `Au ${qLbl}, la masse salariale atteint ${fmtMsCompact(k.pay.cur)} (${tagVar(fmtPct(k.pay.gaPct), k.pay.gaPct)} sur un an ; cumul ${scope.latestYear} : ${fmtMsCompact(k.pay.annCur)}).`;
    }
    if (scope.indicators.includes('auto') && sum.auto && finite(sum.auto.eco)) {
      return `Au ${quarterLabel(sum.auto.date)}, ${fmtCountCompact(sum.auto.eco)} auto-entrepreneurs économiquement actifs génèrent ${fmtMsCompact(sum.auto.ca)} de CA (${tagVar(fmtPct(sum.auto.caYoy), sum.auto.caYoy)}).`;
    }
    return `Synthèse arrêtée au ${qLbl}.`;
  }

  function coverBullets(scope) {
    const k = scope.kpis;
    const sum = scope.baro || {};
    const bullets = [];
    const primary = scope.primaryEmploiMetric || 'eff';
    const themes = scope.activeThemes || [];

    if (themes.includes('chiffres')) {
      if (scope.indicators.includes('ms_mens') && sum.ms_mens && finite(sum.ms_mens.val)) {
        bullets.push({
          tag: `Masse salariale mensuelle · ${fmtMonthShort(sum.ms_mens.date)}`,
          tone: (sum.ms_mens.yoyPct ?? 0) >= 0 ? 'pos' : 'neg',
          text: `${fmtMsCompact(sum.ms_mens.val)} bruts, soit ${tagVar(fmtPct(sum.ms_mens.yoyPct), sum.ms_mens.yoyPct)} sur un an (série non CVS).`,
        });
      }
      if (scope.indicators.includes('trar90') && sum.trar90 && finite(sum.trar90.val)) {
        bullets.push({
          tag: `Impayés 90j · ${fmtMonthShort(sum.trar90.date)}`,
          tone: (sum.trar90.yoyPt ?? 0) <= 0 ? 'pos' : 'neg',
          text: `Taux CVS à ${fmtRate(sum.trar90.val)}, soit ${tagVar(fmtPts(sum.trar90.yoyPt), sum.trar90.yoyPt, true)} sur un an.`,
        });
      }
      if (scope.indicators.includes('dpae_mens') && sum.dpae_mens && finite(sum.dpae_mens.tot) && bullets.length < 4) {
        bullets.push({
          tag: `Embauches durables · ${fmtMonthShort(sum.dpae_mens.date)}`,
          tone: (sum.dpae_mens.yoyPct ?? 0) >= 0 ? 'pos' : 'neg',
          text: `${fmtInt(sum.dpae_mens.tot)} DPAE > 1 mois (${tagVar(fmtPct(sum.dpae_mens.yoyPct), sum.dpae_mens.yoyPct)} sur un an · CDI ${fmtCountCompact(sum.dpae_mens.cdi)}).`,
        });
      }
    }

    if (themes.includes('entreprises')) {
      if (scope.indicators.includes('pcol') && sum.pcol && finite(sum.pcol.nb)) {
        bullets.push({
          tag: `Sinistralité · ${quarterLabel(sum.pcol.date)}`,
          tone: (sum.pcol.nbYoy ?? 0) <= 0 ? 'pos' : 'neg',
          text: `${fmtInt(sum.pcol.nb)} procédures collectives (${fmtInt(sum.pcol.emp)} emplois menacés · ${tagVar(fmtPct(sum.pcol.nbYoy, 1), sum.pcol.nbYoy, true)} / 1 an).`,
        });
      }
      if (scope.indicators.includes('delai') && sum.delai && finite(sum.delai.nb)) {
        bullets.push({
          tag: `Délais indépendants · ${quarterLabel(sum.delai.date)}`,
          tone: (sum.delai.nbYoy ?? 0) <= 0 ? 'pos' : 'neg',
          text: `${fmtInt(sum.delai.nb)} accords pour ${fmtMsCompact(sum.delai.mt)} (durée moyenne ${fmtDec(sum.delai.durAvg, 1)} mois, ${tagVar(fmtPct(sum.delai.nbYoy, 1), sum.delai.nbYoy, true)} / 1 an).`,
        });
      }
      if (scope.indicators.includes('dpae_all') && sum.dpae_all && finite(sum.dpae_all.tot) && bullets.length < 4) {
        bullets.push({
          tag: `DPAE tous contrats · ${fmtMonthShort(sum.dpae_all.date)}`,
          tone: (sum.dpae_all.yoyPct ?? 0) >= 0 ? 'pos' : 'neg',
          text: `${fmtCountCompact(sum.dpae_all.tot)} déclarations (${tagVar(fmtPct(sum.dpae_all.yoyPct, 1), sum.dpae_all.yoyPct)} / 1 an · ${fmtCountCompact(sum.dpae_all.cddcourt)} CDD courts).`,
        });
      }
      if (scope.indicators.includes('trar_3h') && sum.trar_3h && finite(sum.trar_3h.j90) && bullets.length < 4) {
        bullets.push({
          tag: `Recouvrement CVS · ${fmtMonthShort(sum.trar_3h.d90)}`,
          tone: (sum.trar_3h.y90 ?? 0) <= 0 ? 'pos' : 'neg',
          text: `Impayés à ${fmtRate(sum.trar_3h.j0)} en fin de mois → ${fmtRate(sum.trar_3h.j90)} à +90j (${tagVar(fmtPts(sum.trar_3h.y90), sum.trar_3h.y90, true)} / 1 an).`,
        });
      }
    }

    if (themes.includes('emploi')) {
      const pStats = k[primary];
      if (scope.indicators.includes('eff') && scope.indicators.includes('pay') && finite(k.eff.gaPct) && finite(k.pay.gaPct)) {
        const spread = k.pay.gaPct - k.eff.gaPct;
        bullets.push({
          tag: `Emploi & masse salariale · ${scope.period}`,
          tone: k.eff.gaPct >= 0 ? 'pos' : 'neg',
          text: `Effectifs ${tagVar(fmtPct(k.eff.gaPct), k.eff.gaPct)} (${fmtEffCompact(k.eff.cur)}) vs MS ${tagVar(fmtPct(k.pay.gaPct), k.pay.gaPct)} (${fmtMsCompact(k.pay.cur)}, ${tagVar(`${fmtDec(spread, 2, true)} pt`, spread)} d’écart).`,
        });
      } else if (pStats && finite(pStats.gaPct)) {
        bullets.push({
          tag: `Emploi salarié · ${scope.period}`,
          tone: pStats.gaPct >= 0 ? 'pos' : 'neg',
          text: `Sur un an, variation de ${tagVar(fmtPct(pStats.gaPct), pStats.gaPct)} (${tagVar(fmtPct(pStats.vs19Pct), pStats.vs19Pct)} vs T4 2019).`,
        });
      }
      if (scope.indicators.includes('auto') && sum.auto && finite(sum.auto.eco)) {
        bullets.push({
          tag: `Auto-entrepreneurs · ${quarterLabel(sum.auto.date)}`,
          tone: (sum.auto.ecoYoy ?? 0) >= 0 ? 'pos' : 'neg',
          text: `${fmtCountCompact(sum.auto.eco)} actifs éco. (${tagVar(fmtPct(sum.auto.ecoYoy, 1), sum.auto.ecoYoy)}) pour ${fmtMsCompact(sum.auto.ca)} de CA.`,
        });
      }
    }

    if (bullets.length < 4 && themes.includes('emploi') && scope.regionLeader && scope.regionTrailer) {
      const regPos = scope.regionRows.filter(r => !r.isTotal && finite(r[primary].gaPct) && r[primary].gaPct > 0).length;
      const regTot = scope.regionRows.filter(r => !r.isTotal && finite(r[primary].gaPct)).length;
      bullets.push({
        tag: 'Diffusion territoriale',
        tone: regPos >= regTot / 2 ? 'pos' : 'warn',
        text: `${regPos}/${regTot} régions en hausse (emploi) : ${scope.regionLeader.sigle} (${tagVar(fmtPct(scope.regionLeader[primary].gaPct), scope.regionLeader[primary].gaPct)}) vs ${scope.regionTrailer.sigle} (${tagVar(fmtPct(scope.regionTrailer[primary].gaPct), scope.regionTrailer[primary].gaPct)}).`,
      });
    }

    return bullets.slice(0, 4);
  }

  function historicalTakeaway(scope) {
    const k = scope.kpis;
    const p = scope.primaryEmploiMetric || 'eff';
    const parts = [];
    if (finite(k[p].vs98Pct)) {
      parts.push(`Depuis ${scope.firstPeriod} : ${tagVar(fmtPct(k[p].vs98Pct), k[p].vs98Pct)}.`);
    }
    if (finite(k[p].vs19Pct)) {
      parts.push(`Écart vs T4 2019 : ${tagVar(fmtPct(k[p].vs19Pct), k[p].vs19Pct)}.`);
    }
    if (scope.showSeasonal && scope.indicators.includes('eff') && finite(k.eff.seasonalT2)) {
      parts.push(`Amplitude saisonnière brute au T2 : ${tagVar(fmtDeltaCompact('eff', k.eff.seasonalT2), k.eff.seasonalT2)}.`);
    }
    return parts.join(' ');
  }

  function territorialTakeaway(scope) {
    const p = scope.primaryEmploiMetric || 'eff';
    const pos = scope.regionRows.filter(r => !r.isTotal && finite(r[p].gaPct) && r[p].gaPct > 0).length;
    const tot = scope.regionRows.filter(r => !r.isTotal && finite(r[p].gaPct)).length;
    if (!scope.regionLeader || !scope.regionTrailer) return '';
    return `${pos} régions sur ${tot} progressent sur un an : tête ${scope.regionLeader.name} (${tagVar(fmtPct(scope.regionLeader[p].gaPct), scope.regionLeader[p].gaPct)}), repli maximal en ${scope.regionTrailer.name} (${tagVar(fmtPct(scope.regionTrailer[p].gaPct), scope.regionTrailer[p].gaPct)}).`;
  }

  function sectoralTakeaway(scope) {
    const p = scope.primaryEmploiMetric || 'eff';
    if (!scope.gsLeader || !scope.gsTrailer) return '';
    return `Moteur sectoriel : ${scope.gsLeader.short} (${tagVar(fmtPct(scope.gsLeader[p].gaPct), scope.gsLeader[p].gaPct)}, ${tagVar(fmtDeltaCompact(p, scope.gsLeader[p].gaDiff), scope.gsLeader[p].gaDiff)}) ; principal frein : ${scope.gsTrailer.short} (${tagVar(fmtPct(scope.gsTrailer[p].gaPct), scope.gsTrailer[p].gaPct)}, ${tagVar(fmtDeltaCompact(p, scope.gsTrailer[p].gaDiff), scope.gsTrailer[p].gaDiff)}).`;
  }

  function matrixTakeaway(scope) {
    const exp = scope.matrixExposed || [];
    if (!exp.length) {
      return 'Aucune sur-spécialisation régionale (LQ ≥ 1,25) en contraction marquée sur ce périmètre.';
    }
    const top = exp[0];
    return `Plus forte exposition structurelle : ${top.sigle} × ${top.gsShort} (LQ ${fmtDec(top.lq, 2)}, ${tagVar(fmtPct(top.gaPct), top.gaPct)} sur un an).`;
  }

  function chiffresTakeaway(scope) {
    const cm = scope.chiffres;
    if (!cm) return '';
    const bits = [];
    if (cm.msMens && finite(cm.msMens.cur)) {
      bits.push(`Masse salariale ${fmtMonthShort(cm.msMens.date)} : ${fmtMsCompact(cm.msMens.cur)} (${tagVar(fmtPct(cm.msMens.yoyPct), cm.msMens.yoyPct)})`);
    }
    if (cm.trar90 && finite(cm.trar90.cur)) {
      bits.push(`Impayés 90j ${fmtMonthShort(cm.trar90.date)} : ${fmtRate(cm.trar90.cur)} (${tagVar(fmtPts(cm.trar90.yoyPt), cm.trar90.yoyPt, true)})`);
    }
    if (cm.dpaeMens && finite(cm.dpaeMens.cur)) {
      bits.push(`DPAE longues ${fmtMonthShort(cm.dpaeMens.date)} : ${fmtCountCompact(cm.dpaeMens.cur)} (${tagVar(fmtPct(cm.dpaeMens.yoyPct), cm.dpaeMens.yoyPct)})`);
    }
    return bits.join(' · ') + (bits.length ? '.' : '');
  }

  function chiffresTerritTakeaway(scope) {
    const cm = scope.chiffres;
    if (!cm) return '';
    const bits = [];
    if (cm.trarRiskTop) {
      bits.push(`Secteur le plus tendu à 90j : ${cm.trarRiskTop.label} (${fmtRate(cm.trarRiskTop.j90)})`);
    }
    if (cm.msLeader) {
      bits.push(`Plus forte dynamique MS mensuelle : ${cm.msLeader.sigle} (${tagVar(fmtPct(cm.msLeader.msYoy), cm.msLeader.msYoy)})`);
    }
    return bits.join(' · ') + (bits.length ? '.' : '');
  }

  function pcolDelaiTakeaway(scope) {
    const ent = scope.entreprises;
    if (!ent) return '';
    const bits = [];
    if (ent.pcol && finite(ent.pcol.nbCur)) {
      bits.push(`${fmtInt(ent.pcol.nbCur)} procédures collectives (${fmtInt(ent.pcol.empCur)} emplois menacés, ${tagVar(fmtPct(ent.pcol.nbYoy, 1), ent.pcol.nbYoy, true)} / 1 an)`);
    }
    if (ent.delai && finite(ent.delai.nbCur)) {
      bits.push(`${fmtInt(ent.delai.nbCur)} délais accordés (${fmtMsCompact(ent.delai.mtCur)}, ${fmtDec(ent.delai.durCur, 1)} mois moy.)`);
    }
    return bits.join(' · ') + (bits.length ? '.' : '');
  }

  function dpaeTrarTakeaway(scope) {
    const ent = scope.entreprises;
    const tr = scope.trar3h;
    const bits = [];
    if (ent?.dpaeAll && finite(ent.dpaeAll.totCur)) {
      const shareCdi = finite(ent.dpaeAll.cdiCur) && ent.dpaeAll.totCur > 0 ? (ent.dpaeAll.cdiCur / ent.dpaeAll.totCur) * 100 : null;
      bits.push(`${fmtCountCompact(ent.dpaeAll.totCur)} DPAE (${fmtDec(shareCdi, 1)} % de CDI)`);
    }
    if (tr && finite(tr.j0Cur) && finite(tr.j90Cur)) {
      bits.push(`Recouvrement CVS : ${fmtRate(tr.j0Cur)} fin de mois → ${fmtRate(tr.j90Cur)} à +90j`);
    }
    return bits.join(' · ') + (bits.length ? '.' : '');
  }

  function autoTakeaway(scope) {
    const au = scope.autoExt;
    if (!au || !au.available) return 'Répartition départementale des effectifs salariés et de la masse salariale CVS.';
    const rate = au.admCur > 0 ? (au.ecoCur / au.admCur) * 100 : null;
    return `${fmtCountCompact(au.ecoCur)} auto-entrepreneurs économiquement actifs (${fmtDec(rate, 1)} % des inscrits) pour ${fmtMsCompact(au.caCur)} de CA déclaré au ${quarterLabel(au.latestDate)}.`;
  }

  globalThis.BarometreNLG = {
    finite,
    tagVar,
    fmtInt,
    fmtDec,
    fmtPct,
    fmtRate,
    fmtPts,
    fmtEur,
    fmtEffCompact,
    fmtCountCompact,
    fmtMsCompact,
    fmtDeltaCompact,
    quarterLabel,
    dateFr,
    fmtMonthFr,
    fmtMonthShort,
    coverTitle,
    headlineSentence,
    coverBullets,
    historicalTakeaway,
    territorialTakeaway,
    sectoralTakeaway,
    matrixTakeaway,
    chiffresTakeaway,
    chiffresTerritTakeaway,
    pcolDelaiTakeaway,
    dpaeTrarTakeaway,
    autoTakeaway,
  };
})();
